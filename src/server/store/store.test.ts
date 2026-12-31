import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { OrderEvent, OrderStatus } from "@/lib/state-machine";
import { ConfigError, getRedisConfig } from "../env";
import type { StoredOrder } from "../order-record";
import { findSeedOrder } from "../seed/orders";
import { createStore, getStorePrefix } from "./index";
import { createMemoryStore } from "./memory";
import { createRedisStore } from "./redis";
import {
  EMPTY_CURSOR,
  isEventCursor,
  type CreateOrderInput,
  type MockStore,
  type UpdateOrderInput,
} from "./types";

const PENDING_SEED_ID = "ORD-2587965430871-204";
const HOUR_MS = 3_600_000;

function seedOrder(): StoredOrder {
  const order = findSeedOrder(PENDING_SEED_ID);
  if (!order) throw new Error("Missing seed order");
  return order;
}

let nextId = 0;
function newOrder(ownerId = "user-a", nextStatusAt: number | null = null): CreateOrderInput["order"] {
  nextId += 1;
  const id = `ORD-1798700000000-${String(nextId % 1000).padStart(3, "0")}`;
  return { ...seedOrder(), id, ownerId, nickname: "=น้องส้ม", nextStatusAt };
}

function createInput(overrides: Partial<CreateOrderInput> = {}): CreateOrderInput {
  return {
    order: newOrder(),
    idempotencyKey: randomUUID(),
    expectedPriceBumps: 0,
    singleUseCoupon: null,
    ...overrides,
  };
}

function changeTo(order: StoredOrder, status: OrderStatus): UpdateOrderInput {
  const seq = order.seq + 1;
  const event: OrderEvent = { orderId: order.id, status, seq, at: "2026-12-31T00:00:00.000Z" };
  return { order: { ...order, status, seq, nextStatusAt: null }, expectedSeq: order.seq, events: [event] };
}

/** พฤติกรรมที่ store ทุกแบบต้องเหมือนกัน */
function storeContract(createSubject: () => MockStore) {
  const store = createSubject();
  beforeEach(() => store.reset());
  afterAll(() => store.reset());

  it("ค่าเริ่มต้น, chaos และการขึ้นราคา", async () => {
    expect(await store.getSettings()).toEqual({ chaos: false, priceBumps: 0 });
    await store.setChaos(true);
    expect([await store.bumpPrices(), await store.bumpPrices()]).toEqual([1, 2]);
    expect(await store.getSettings()).toEqual({ chaos: true, priceBumps: 2 });
    await store.setChaos(false);
    expect((await store.getSettings()).chaos).toBe(false);
  });

  it("สร้างแล้วอ่านกลับได้ข้อมูลเดิมทุก field", async () => {
    const input = createInput();
    expect(await store.createOrder(input)).toEqual({ outcome: "created" });
    expect(await store.getOrder(input.order.id)).toEqual(input.order);
    expect(await store.findOrderIdByKey("user-a", input.idempotencyKey)).toBe(input.order.id);
    expect(await store.getOrder("ORD-0000000000000-000")).toBeNull();
  });

  it("กดซ้ำพร้อมกัน 50 ครั้งด้วย key เดียวได้ออเดอร์เดียว", async () => {
    const idempotencyKey = randomUUID();
    const results = await Promise.all(
      Array.from({ length: 50 }, () => store.createOrder(createInput({ idempotencyKey }))),
    );
    expect(results.filter((result) => result.outcome === "created")).toHaveLength(1);

    const orders = await store.listOrders("user-a");
    expect(orders).toHaveLength(1);
    const replayed = results.filter((result) => result.outcome === "replayed");
    expect(replayed).toHaveLength(49);
    expect(new Set(replayed.map((result) => result.orderId))).toEqual(new Set([orders[0].id]));
  });

  it("key เดียวกันของคนละผู้ใช้เป็นคนละออเดอร์", async () => {
    const idempotencyKey = randomUUID();
    for (const owner of ["user-a", "user-b"]) {
      const input = createInput({ order: newOrder(owner), idempotencyKey });
      expect(await store.createOrder(input)).toEqual({ outcome: "created" });
    }
  });

  it("คูปองใช้ครั้งเดียว: ยิงพร้อมกันคนละ key ผ่านแค่ 1 และไม่กระทบผู้ใช้อื่น", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, () =>
        store.createOrder(createInput({ singleUseCoupon: "ONEUSE" })),
      ),
    );
    expect(results.filter((result) => result.outcome === "created")).toHaveLength(1);
    expect(results.filter((result) => result.outcome === "couponUsed")).toHaveLength(9);
    expect(await store.isCouponUsed("user-a", "ONEUSE")).toBe(true);
    expect(await store.isCouponUsed("user-b", "ONEUSE")).toBe(false);
  });

  it("ราคาขยับก่อนบันทึก: ไม่สร้างออเดอร์ ไม่ใช้คูปอง และใช้ key เดิมยืนยันใหม่ได้", async () => {
    await store.bumpPrices();
    const input = createInput({ singleUseCoupon: "ONEUSE" });
    expect(await store.createOrder(input)).toEqual({ outcome: "priceChanged" });
    expect(await store.getOrder(input.order.id)).toBeNull();
    expect(await store.isCouponUsed("user-a", "ONEUSE")).toBe(false);
    expect(await store.createOrder({ ...input, expectedPriceBumps: 1 })).toEqual({
      outcome: "created",
    });
  });

  it("เลขออเดอร์ซ้ำไม่ทับของเดิม", async () => {
    const input = createInput();
    await store.createOrder(input);
    const clash = createInput({ order: { ...input.order, ownerId: "user-b" } });
    expect(await store.createOrder(clash)).toEqual({ outcome: "idTaken" });
    expect((await store.getOrder(input.order.id))?.ownerId).toBe("user-a");
  });

  it("แก้ออเดอร์เดียวกันพร้อมกัน สำเร็จแค่คำสั่งเดียว", async () => {
    const { order, ...rest } = createInput();
    await store.createOrder({ order, ...rest });
    const results = await Promise.all([
      store.updateOrder(changeTo(order, "PAID")),
      store.updateOrder(changeTo(order, "CANCELLED")),
    ]);
    expect(results.filter((result) => result === "updated")).toHaveLength(1);
    expect((await store.getOrder(order.id))?.seq).toBe(order.seq + 1);
  });

  it("แก้ seed ครั้งแรกได้ ครั้งที่สองด้วย seq เก่าไม่ได้", async () => {
    const order = seedOrder();
    expect(await store.updateOrder(changeTo(order, "PAID"))).toBe("updated");
    expect(await store.updateOrder(changeTo(order, "CANCELLED"))).toBe("conflict");
    expect((await store.getOrder(order.id))?.status).toBe("PAID");
  });

  it("คำสั่งจากผู้ใช้แก้ออเดอร์ที่เลยกำหนดแล้วไม่ได้ แต่ระบบยังเดินสถานะได้", async () => {
    const overdue = createInput({ order: newOrder("user-a", Date.now() - 5000) });
    const active = createInput({ order: newOrder("user-a", Date.now() + HOUR_MS) });
    await store.createOrder(overdue);
    await store.createOrder(active);

    const pay = (order: StoredOrder) =>
      store.updateOrder({ ...changeTo(order, "PAID"), rejectIfDue: true });
    expect(await pay(overdue.order)).toBe("due");
    expect((await store.getOrder(overdue.order.id))?.status).toBe("PENDING_PAYMENT");
    expect(await pay(active.order)).toBe("updated");
    expect(await store.updateOrder(changeTo(overdue.order, "EXPIRED"))).toBe("updated");
  });

  it("แก้ออเดอร์ของผู้ใช้ที่ไม่มีอยู่ไม่ได้", async () => {
    expect(await store.updateOrder(changeTo(newOrder(), "PAID"))).toBe("conflict");
  });

  it("รายการของผู้ใช้มีของตัวเองกับ seed ที่ถูกแก้ ไม่มีของคนอื่น", async () => {
    const mine = createInput();
    await store.createOrder(mine);
    await store.createOrder(createInput({ order: newOrder("user-b") }));
    await store.updateOrder(changeTo(seedOrder(), "PAID"));
    const ids = (await store.listOrders("user-a")).map((order) => order.id);
    expect(ids.sort()).toEqual([mine.order.id, PENDING_SEED_ID].sort());
    expect(await store.listOrders("user-c")).toHaveLength(1);
  });

  it("event: เริ่มจากปัจจุบัน, อ่านต่อจาก cursor และไม่ซ้ำ", async () => {
    await store.createOrder(createInput());
    const { cursor } = await store.openEvents(null);
    expect((await store.readEvents(cursor, 0, HOUR_MS)).events).toEqual([]);

    const paid = changeTo(seedOrder(), "PAID");
    await store.updateOrder({ ...paid, fromDev: true });
    const second = changeTo(paid.order, "PROCESSING");
    await store.updateOrder(second);

    const batch = await store.readEvents(cursor, 0, HOUR_MS);
    expect(batch.events).toEqual([
      { event: paid.events[0], ownerId: null, fromDev: true },
      { event: second.events[0], ownerId: null, fromDev: false },
    ]);
    expect(isEventCursor(batch.cursor)).toBe(true);
    expect((await store.readEvents(batch.cursor, 0, HOUR_MS)).events).toEqual([]);

    // reconnect ด้วย Last-Event-ID ที่ยังอยู่ใน stream
    expect(await store.openEvents(batch.cursor)).toEqual({
      cursor: batch.cursor,
      missedEvents: false,
    });
  });

  it("event: โหมดอ่านอย่างเดียวได้ event แต่ไม่แตะออเดอร์ที่ครบกำหนดและไม่จองรอบจำลอง", async () => {
    await store.createOrder(createInput({ order: newOrder("user-a", 1) }));
    const light = await store.readEvents(EMPTY_CURSOR, 10, null);
    expect(light).toMatchObject({ dueOrderIds: [], shouldSimulate: false });
    expect(light.events).toHaveLength(1);
    const full = await store.readEvents(EMPTY_CURSOR, 10, HOUR_MS);
    expect([full.dueOrderIds.length, full.shouldSimulate]).toEqual([1, true]);
  });

  it("event: คำสั่งที่ไม่สำเร็จไม่ทิ้ง event ไว้", async () => {
    const paid = changeTo(seedOrder(), "PAID");
    await store.updateOrder(paid);
    await store.updateOrder(paid);
    const { events } = await store.readEvents(EMPTY_CURSOR, 0, HOUR_MS);
    expect(events).toHaveLength(1);
  });

  it("event: เริ่มฟังหลัง reset แล้วหลุด ต้องอ่านต่อได้โดยไม่พลาด event", async () => {
    await store.createOrder(createInput());
    await store.reset();
    const { cursor } = await store.openEvents(null);
    await store.updateOrder(changeTo(seedOrder(), "PAID"));
    expect((await store.openEvents(cursor)).missedEvents).toBe(false);
    expect((await store.readEvents(cursor, 0, HOUR_MS)).events).toHaveLength(1);
  });

  it("event: Last-Event-ID ที่ถูกลบไปแล้วต้องบอกให้โหลดใหม่", async () => {
    await store.createOrder(createInput());
    expect((await store.openEvents("1000-0")).missedEvents).toBe(true);
  });

  it("ออเดอร์ที่ถึงเวลา: เรียงตามเวลา และหายไปเมื่อไม่มีกำหนดแล้ว", async () => {
    const late = createInput({ order: newOrder("user-a", 2000) });
    const early = createInput({ order: newOrder("user-a", 1000) });
    await store.createOrder(late);
    await store.createOrder(early);
    const dueAt = async (now: number) =>
      (await store.readEvents(EMPTY_CURSOR, now, HOUR_MS)).dueOrderIds;

    expect(await dueAt(999)).toEqual([]);
    expect(await dueAt(2000)).toEqual([early.order.id, late.order.id]);
    await store.updateOrder(changeTo(early.order, "CANCELLED"));
    expect(await dueAt(2000)).toEqual([late.order.id]);
    await store.clearDue(late.order.id);
    expect(await dueAt(2000)).toEqual([]);
  });

  it("ให้ผู้อ่านคนเดียวขยับออเดอร์จำลองในแต่ละช่วงเวลา", async () => {
    const batches = await Promise.all(
      Array.from({ length: 5 }, () => store.readEvents(EMPTY_CURSOR, 0, HOUR_MS)),
    );
    expect(batches.filter((batch) => batch.shouldSimulate)).toHaveLength(1);
  });

  it("OTP: ขอถี่เกินไปต้องรอ และรหัสที่ถูกใช้ได้ครั้งเดียว", async () => {
    expect(await store.attemptOtp("mail", true, 5)).toEqual({ outcome: "missing" });
    expect(await store.startOtp("mail", 300, 30)).toEqual({ ok: true });
    const again = await store.startOtp("mail", 300, 30);
    expect(again).toMatchObject({ ok: false });
    if (!again.ok) {
      expect(again.retryAfterSeconds).toBeGreaterThan(0);
      expect(again.retryAfterSeconds).toBeLessThanOrEqual(30);
    }
    expect(await store.attemptOtp("mail", true, 5)).toEqual({ outcome: "accepted" });
    expect(await store.attemptOtp("mail", true, 5)).toEqual({ outcome: "missing" });
    // Login สำเร็จแล้วขอรหัสใหม่ได้ทันที
    expect(await store.startOtp("mail", 300, 30)).toEqual({ ok: true });
  });

  it("OTP: ผิดครบจำนวนแล้วล็อก แม้ใส่รหัสถูก", async () => {
    await store.startOtp("mail", 300, 30);
    expect(await store.attemptOtp("mail", false, 2)).toEqual({ outcome: "wrong", attemptsLeft: 1 });
    expect(await store.attemptOtp("mail", false, 2)).toEqual({ outcome: "wrong", attemptsLeft: 0 });
    expect(await store.attemptOtp("mail", true, 2)).toEqual({ outcome: "locked" });
  });

  it("OTP: หมดอายุแล้วใช้ไม่ได้", async () => {
    await store.startOtp("mail", 1, 1);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(await store.attemptOtp("mail", true, 5)).toEqual({ outcome: "missing" });
    expect(await store.startOtp("mail", 1, 1)).toEqual({ ok: true });
  });

  it("reset ล้างทุกอย่าง", async () => {
    const input = createInput({ order: newOrder("user-a", 1), singleUseCoupon: "ONEUSE" });
    await store.createOrder(input);
    await store.bumpPrices();
    await store.setChaos(true);
    await store.reset();
    expect(await store.getSettings()).toEqual({ chaos: false, priceBumps: 0 });
    expect(await store.listOrders("user-a")).toEqual([]);
    expect(await store.findOrderIdByKey("user-a", input.idempotencyKey)).toBeNull();
    expect(await store.isCouponUsed("user-a", "ONEUSE")).toBe(false);
    expect(await store.readEvents(EMPTY_CURSOR, 10, HOUR_MS)).toMatchObject({
      events: [],
      dueOrderIds: [],
    });
  });
}

describe("memory store", () => storeContract(createMemoryStore));

// รันเมื่อมี env ของ Upstash เท่านั้น และใช้ prefix แยกเพื่อไม่ให้แตะข้อมูลของ demo
const redisConfig = getRedisConfig();
describe.skipIf(!redisConfig)("redis store", { timeout: 60_000 }, () => {
  if (redisConfig) {
    storeContract(() => createRedisStore(redisConfig, `novatop-test-${randomUUID()}`));
  }
});

describe("เลือก store จาก env", () => {
  const env = (values: Record<string, string>): NodeJS.ProcessEnv => ({
    NODE_ENV: "test",
    ...values,
  });

  it("ในเครื่องที่ไม่ได้ตั้ง Redis ใช้ memory", () => {
    expect(() => createStore(env({}))).not.toThrow();
  });

  it.each(["VERCEL", "AWS_LAMBDA_FUNCTION_NAME"])(
    "บน Serverless (%s) ที่ไม่มี Redis ต้อง throw",
    (name) => {
      expect(() => createStore(env({ [name]: "1" }))).toThrow(ConfigError);
    },
  );

  it("ตั้งค่าไม่ครบต้อง throw แทนการใช้ memory", () => {
    expect(() => createStore(env({ UPSTASH_REDIS_REST_URL: "https://x.upstash.io" }))).toThrow(
      ConfigError,
    );
  });

  it.each([
    [{ VERCEL_ENV: "production" }, "novatop:production"],
    [{ VERCEL_ENV: "preview" }, "novatop:preview"],
    [{ VERCEL_ENV: "development" }, "novatop:local"],
    // next start ในเครื่อง ต้องไม่แตะข้อมูลของ Live Demo
    [{ NODE_ENV: "production" }, "novatop:local"],
    [{}, "novatop:local"],
  ])("prefix ของ %o คือ %s", (values, expected) => {
    expect(getStorePrefix(env(values as Record<string, string>))).toBe(expected);
  });

  it("ค่าว่างคือไม่ได้ตั้ง Redis และใช้ memory ซึ่ง E2E ใช้กันไม่ให้แตะ Redis จริง", () => {
    const empty = {
      UPSTASH_REDIS_REST_URL: "",
      UPSTASH_REDIS_REST_TOKEN: "",
      KV_REST_API_URL: "",
      KV_REST_API_TOKEN: "",
    };
    expect(getRedisConfig(env(empty))).toBeNull();
    // บน Serverless ที่ไม่มี Redis ต้อง error จึงยืนยันได้ว่าไม่ได้สร้าง Redis client
    expect(() => createStore(env({ ...empty, VERCEL: "1" }))).toThrow(ConfigError);
    expect(() => createStore(env(empty))).not.toThrow();
  });

  it("รองรับชื่อ env ของทั้ง Upstash และ Vercel", () => {
    const expected = { url: "https://x.upstash.io", token: "t" };
    expect(
      getRedisConfig(
        env({ UPSTASH_REDIS_REST_URL: expected.url, UPSTASH_REDIS_REST_TOKEN: "t" }),
      ),
    ).toEqual(expected);
    expect(
      getRedisConfig(env({ KV_REST_API_URL: expected.url, KV_REST_API_TOKEN: "t" })),
    ).toEqual(expected);
  });
});

describe("isEventCursor", () => {
  it.each([
    ["1798700000000-0", true],
    [EMPTY_CURSOR, true],
    ["", false],
    ["abc", false],
    ["1-0 +", false],
    ["(1-0", false],
  ])("%s -> %s", (value, expected) => {
    expect(isEventCursor(value)).toBe(expected);
  });
});
