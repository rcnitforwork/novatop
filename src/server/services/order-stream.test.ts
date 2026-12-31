import { describe, expect, it, vi } from "vitest";
import { GET as setChaos } from "@/app/api/%5F%5Fdev/chaos/route";
import { POST as bump } from "@/app/api/%5F%5Fdev/bump-prices/route";
import { POST as reset } from "@/app/api/%5F%5Fdev/reset/route";
import { POST as setStatus } from "@/app/api/%5F%5Fdev/set-status/route";
import { GET as stream } from "@/app/api/orders/stream/route";
import { applyOrderEvent, type OrderEvent, type OrderSyncState } from "@/lib/state-machine";
import { createRandom } from "../seed/random";
import { findSeedOrder } from "../seed/orders";
import type { Session } from "../session";
import { getStore } from "../store";
import type { StreamEvent } from "../store/types";
import { apiRequest, errorCode, setupApiTest } from "../testing";
import { getPackageOffer } from "./catalog";
import { readOrder } from "./order-lifecycle";
import { simulateActivity, simulationPool } from "./order-simulation";
import { streamOrderEvents, toByteStream, withDeliveryFaults } from "./order-stream";
import { createOrder, createOrderSchema } from "./orders";
import { createQuote } from "./quote";

setupApiTest();

const KEY = "test-review-key";
// ไม่ใช้ createSession ตรงนี้ เพราะ SESSION_SECRET ถูกตั้งหลังโหลดไฟล์
const mint: Session = { userId: "mint-user", email: "mint@example.com" };
const other: Session = { userId: "other-user", email: "other@example.com" };
const PENDING_SEED = "ORD-2587965430871-204";
const COMPLETED_SEED = "ORD-2587965432159-458";
/** ไม่ทำให้เกิดการส่งซ้ำ สลับ หรือ event ผิดกฎ */
const noFaults = () => 0.99;

interface Frame {
  id?: string;
  event?: string;
  data?: string;
  retry?: string;
}

function parseFrames(text: string): Frame[] {
  return text
    .split("\n\n")
    .filter((block) => block !== "" && !block.startsWith(":"))
    .map((block) =>
      Object.fromEntries(
        block.split("\n").map((line) => {
          const separator = line.indexOf(": ");
          return [line.slice(0, separator), line.slice(separator + 2)];
        }),
      ),
    );
}

const orderEvents = (frames: Frame[]): OrderEvent[] =>
  frames.filter((frame) => frame.data && !frame.event).map((frame) => JSON.parse(frame.data ?? ""));

const lastId = (frames: Frame[]) => frames.findLast((frame) => frame.id)?.id ?? null;

/** ไม่ให้ระบบจำลองขยับออเดอร์ระหว่างทดสอบเรื่องอื่น */
async function pauseSimulation() {
  await getStore().readEvents("0-0", Date.now(), 3_600_000);
}

async function listen(
  lastEventId: string | null = null,
  { session = mint, random = noFaults, lifetimeMs = 60 } = {},
): Promise<Frame[]> {
  let text = "";
  const messages = streamOrderEvents({
    session,
    lastEventId,
    random,
    lifetimeMs,
    pollMs: 10,
    signal: new AbortController().signal,
  });
  for await (const message of messages) text += message;
  return parseFrames(text);
}

const dev = (route: typeof bump, method: "GET" | "POST", query: string) =>
  route(apiRequest(method, `/api/__dev/x?${query}`), undefined);

const force = (id: string, status: string) =>
  dev(setStatus, "POST", `id=${id}&status=${status}&key=${KEY}`);

async function newOrder(session = mint) {
  const request = {
    gameSlug: "starfall-legends",
    packageId: "1200-crystals",
    paymentMethod: "CARD",
    couponCode: null,
  } as const;
  const { quoteId } = await createQuote(request, session);
  const body = createOrderSchema.parse({ ...request, quoteId, playerId: "12345689" });
  return (await createOrder(session, "key", body)).order;
}

describe("dev endpoints", () => {
  it.each([
    ["ไม่มีคีย์", ""],
    ["คีย์ผิด", "key=wrong"],
  ])("%s ได้ 403 ทุกตัว และไม่เปลี่ยนข้อมูล", async (_, key) => {
    const responses = await Promise.all([
      dev(setChaos, "GET", `on=1&${key}`),
      dev(bump, "POST", key),
      dev(reset, "POST", key),
      dev(setStatus, "POST", `id=${PENDING_SEED}&status=PAID&${key}`),
    ]);
    expect(responses.map((response) => response.status)).toEqual([403, 403, 403, 403]);
    expect(await getStore().getSettings()).toEqual({ chaos: false, priceBumps: 0 });
    expect(await getStore().getOrder(PENDING_SEED)).toBeNull();
  });

  it("ถ้าไม่ได้ตั้ง DEV_REVIEW_KEY ไว้ คีย์ว่างก็ใช้ไม่ได้", async () => {
    vi.stubEnv("DEV_REVIEW_KEY", "");
    expect((await dev(bump, "POST", "key=")).status).toBe(403);
  });

  it("เปิดและปิด Chaos Mode ได้ แม้กำลังเปิดอยู่", async () => {
    // Math.random ในเทสต์เป็น 0 เสมอ endpoint ที่โดน chaos จึงต้องได้ 500
    expect(await (await dev(setChaos, "GET", `on=1&key=${KEY}`)).json()).toEqual({ chaos: true });
    expect((await getStore().getSettings()).chaos).toBe(true);
    expect((await dev(setChaos, "GET", `on=0&key=${KEY}`)).status).toBe(200);
    expect((await getStore().getSettings()).chaos).toBe(false);
    expect((await dev(setChaos, "GET", `on=yes&key=${KEY}`)).status).toBe(422);
  });

  it("ขึ้นราคาทีละ 5% และ reset กลับได้", async () => {
    const price = async () =>
      (await getPackageOffer("starfall-legends", "1200-crystals")).gamePackage.price;
    expect(await (await dev(bump, "POST", `key=${KEY}`)).json()).toEqual({ priceBumps: 1 });
    expect(await price()).toBe(104_895);
    expect((await dev(reset, "POST", `key=${KEY}`)).status).toBe(200);
    expect(await price()).toBe(99_900);
  });

  it("ขึ้นราคาได้ไม่เกิน 100 ครั้ง", async () => {
    for (let round = 0; round < 100; round += 1) await getStore().bumpPrices();
    expect(await errorCode(await dev(bump, "POST", `key=${KEY}`))).toBe("PRICE_BUMP_LIMIT");
    const { gamePackage } = await getPackageOffer("starfall-legends", "1200-crystals");
    expect(Number.isSafeInteger(gamePackage.price)).toBe(true);
  });

  it("set-status ข้าม State Machine ได้ และ SSE ได้ event เดียวกับที่ตอบกลับ", async () => {
    await pauseSimulation();
    const start = lastId(await listen());
    const response = await force(COMPLETED_SEED, "PENDING_PAYMENT");
    const event = await response.json();
    expect(event).toEqual({
      orderId: COMPLETED_SEED,
      status: "PENDING_PAYMENT",
      seq: 5,
      at: expect.stringMatching(/Z$/),
    });
    // random เป็น 0 คือสั่งให้เกิดปัญหาการส่งทุกครั้ง แต่ event จาก set-status ต้องไม่โดน
    expect(orderEvents(await listen(start, { random: () => 0 }))).toEqual([event]);
    expect((await readOrder(COMPLETED_SEED))?.status).toBe("PENDING_PAYMENT");
  });

  it("set-status หยุดการเดินสถานะเอง", async () => {
    const { id } = await newOrder();
    await force(id, "PROCESSING");
    expect(await readOrder(id)).toMatchObject({ nextStatusAt: null, manualControl: true });
  });

  it("set-status กับข้อมูลที่ไม่ถูกต้อง", async () => {
    expect((await force("ORD-0000000000000-000", "PAID")).status).toBe(404);
    expect((await force(PENDING_SEED, "NOPE")).status).toBe(422);
  });
});

describe("GET /api/orders/stream", () => {
  it("ไม่ได้ Login ได้ 401", async () => {
    expect((await stream(apiRequest("GET", "/api/orders/stream"), undefined)).status).toBe(401);
  });

  it("เปิดได้แม้ Chaos Mode เปิดอยู่ และหยุดเมื่อผู้ใช้ปิดหน้า", async () => {
    await getStore().setChaos(true);
    const request = apiRequest("GET", "/api/orders/stream", { as: "mint@example.com" });
    const response = await stream(request, undefined);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/event-stream; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toContain("no-transform");
    const reader = response.body?.getReader();
    expect(new TextDecoder().decode((await reader?.read())?.value)).toBe("retry: 2000\n\n");
    await reader?.cancel();
  });

  it("ปิดการเชื่อมต่อแล้ว generator จบ ไม่อ่าน store ต่อ", async () => {
    const read = vi.spyOn(getStore(), "readEvents");
    let finished = false;
    const body = toByteStream(async function* (signal) {
      yield* streamOrderEvents({ session: mint, lastEventId: null, signal, pollMs: 5 });
      finished = true;
    }, new AbortController().signal);
    const reader = body.getReader();
    await reader.read();
    await reader.read();
    // เริ่มอ่านครั้งที่สามซึ่งจะรอ event แล้วปิดกลางทาง
    void reader.read();
    await new Promise((resolve) => setTimeout(resolve, 30));
    await reader.cancel();
    await vi.waitFor(() => expect(finished).toBe(true));
    const calls = read.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(read.mock.calls.length).toBe(calls);
  });

  it("เริ่มใหม่ได้ ready พร้อม id โดยไม่ได้ event เก่า", async () => {
    await pauseSimulation();
    await force(PENDING_SEED, "PAID");
    const frames = await listen();
    expect(frames).toEqual([
      { retry: "2000" },
      { id: expect.stringMatching(/^\d+-\d+$/), event: "ready", data: "{}" },
    ]);
  });

  it("ต่อด้วย Last-Event-ID ได้ทุก event ที่พลาดไป", async () => {
    await pauseSimulation();
    const id = lastId(await listen());
    await force(PENDING_SEED, "PAID");
    await force(PENDING_SEED, "PROCESSING");
    const frames = await listen(id);
    expect(orderEvents(frames).map((event) => [event.status, event.seq])).toEqual([
      ["PAID", 2],
      ["PROCESSING", 3],
    ]);
    // ต่ออีกครั้งด้วย id ล่าสุดต้องไม่ได้ของเดิม
    expect(orderEvents(await listen(lastId(frames)))).toEqual([]);
  });

  it.each(["ไม่ใช่ id", "1-1", "9999999999999999-0"])(
    "Last-Event-ID %s ใช้ต่อไม่ได้: สั่งให้โหลดใหม่ แล้วยังได้ event ถัดไป",
    async (badId) => {
      await pauseSimulation();
      await force(PENDING_SEED, "PAID");
      const frames = await listen(badId);
      expect(frames[1].event).toBe("resync");
      await force(PENDING_SEED, "PROCESSING");
      expect(orderEvents(await listen(lastId(frames)))).toHaveLength(1);
    },
  );

  it("ไม่ส่ง event ของคนอื่น แต่ยังเลื่อน id ให้", async () => {
    await pauseSimulation();
    const start = lastId(await listen());
    const { id } = await newOrder();
    const theirs = await listen(start, { session: other });
    expect(orderEvents(theirs)).toEqual([]);
    expect(lastId(theirs)).not.toBe(start);
    const mine = await listen(start);
    expect(orderEvents(mine).map((event) => event.orderId)).toEqual([id]);
    expect(JSON.stringify(mine)).not.toContain(mint.userId);
  });

  it("เดินสถานะออเดอร์ที่ครบกำหนดให้ แม้ไม่มีใครเปิดหน้าออเดอร์", async () => {
    await pauseSimulation();
    const start = lastId(await listen());
    await newOrder();
    vi.useFakeTimers({ now: Date.now() + 10_000, toFake: ["Date"] });
    const statuses = orderEvents(await listen(start)).map((event) => event.status);
    expect(statuses).toEqual(["PENDING_PAYMENT", "PAID", "PROCESSING", "COMPLETED"]);
  });

  it("store มีปัญหา: จบ stream แบบปกติเพื่อให้ client ต่อใหม่", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(getStore(), "readEvents").mockRejectedValue(new Error("Redis is down"));
    expect((await listen()).map((frame) => frame.event)).toEqual([undefined, "ready"]);
    expect(log).toHaveBeenCalledOnce();
  });
});

describe("ปัญหาที่จำลอง", () => {
  const item = (seq: number, status: OrderEvent["status"], fromDev = false): StreamEvent => ({
    event: { orderId: "A", status, seq, at: "2026-12-31T00:00:00.000Z" },
    ownerId: null,
    fromDev,
  });
  const seqs = (items: StreamEvent[]) => items.map(({ event }) => event.seq);

  it("สลับลำดับและส่งซ้ำ แต่ไม่ทำ event หาย", () => {
    const items = [item(2, "PAID"), item(3, "PROCESSING"), item(4, "COMPLETED")];
    expect(seqs(withDeliveryFaults(items, () => 0))).toEqual([3, 2, 4, 4]);
    expect(seqs(withDeliveryFaults(items, noFaults))).toEqual([2, 3, 4]);
  });

  it("ไม่แตะ event จาก set-status", () => {
    const items = [item(2, "PAID"), item(3, "PROCESSING", true), item(4, "COMPLETED", true)];
    expect(seqs(withDeliveryFaults(items, () => 0))).toEqual([2, 2, 3, 4]);
  });

  it("กลุ่มที่ขยับเองมี 200 ตัวและไม่มีออเดอร์ในดีไซน์", () => {
    expect(simulationPool()).toHaveLength(200);
    expect(simulationPool().some((id) => findSeedOrder(id)?.topupCode !== null)).toBe(false);
    for (const id of [PENDING_SEED, "ORD-2587965429406-731", "ORD-2587965427753-082"]) {
      expect(simulationPool()).not.toContain(id);
    }
  });

  it("ไม่ขยับออเดอร์ที่ผู้ตรวจคุมอยู่", async () => {
    const [first] = simulationPool();
    await force(first, "PAID");
    // random เป็น 0 คือเลือกตัวแรกทุกครั้ง
    await simulateActivity(() => 0);
    expect((await readOrder(first))?.status).toBe("PAID");
  });

  it("client ที่ใช้ applyOrderEvent ได้สถานะตรงกับ server เสมอ แม้เจอทุกปัญหา", async () => {
    const seeded = createRandom(7);
    const random = () => seeded.int(0, 999_999) / 1_000_000;
    const states = new Map<string, OrderSyncState>();
    const seen = { duplicate: 0, illegal: 0, deferred: 0, applied: 0 };
    let { cursor } = await getStore().openEvents(null);

    for (let round = 0; round < 600; round += 1) {
      await simulateActivity(random);
      const batch = await getStore().readEvents(cursor, Date.now(), 0);
      cursor = batch.cursor;
      for (const { event } of withDeliveryFaults(batch.events, random)) {
        const seed = findSeedOrder(event.orderId);
        if (!seed) throw new Error("Unknown order");
        const state = states.get(event.orderId) ?? {
          orderId: seed.id,
          status: seed.status,
          lastSeq: seed.seq,
          deferred: [],
        };
        const result = applyOrderEvent(state, event);
        states.set(event.orderId, result.state);
        if (result.outcome === "ignored" && result.ignoredReason === "DUPLICATE") seen.duplicate += 1;
        if (result.outcome === "rejected") seen.illegal += 1;
        if (result.outcome === "deferred") seen.deferred += 1;
        seen.applied += result.applied.length;
      }
    }

    for (const count of Object.values(seen)) expect(count).toBeGreaterThan(5);
    for (const [id, state] of states) {
      const order = await readOrder(id);
      expect([id, state.status, state.lastSeq, state.deferred.length]).toEqual([
        id,
        order?.status,
        order?.seq,
        0,
      ]);
    }
  });
});
