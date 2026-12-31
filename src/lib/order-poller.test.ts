import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrderDetail } from "./order";
import { createOrderPoller, type OrderView } from "./order-poller";
import { RequestError } from "./request-error";
import type { OrderStatus } from "./state-machine";

const START = Date.parse("2026-11-06T08:42:00.000Z");
const MINUTE = 60_000;

function order(statuses: OrderStatus[], paymentMethod: "PROMPTPAY" | "CARD" = "CARD"): OrderDetail {
  const at = new Date(START).toISOString();
  return {
    id: "ORD-2587965432159-458",
    gameSlug: "g",
    gameName: { th: "g", en: "g" },
    packageId: "p",
    packageName: "p",
    playerIdMasked: "12****89",
    nickname: "MintStar",
    total: 100,
    status: statuses[statuses.length - 1],
    seq: statuses.length,
    createdAt: at,
    paymentMethod,
    couponCode: null,
    price: { subtotal: 100, discount: 0, afterDiscount: 100, fee: 0, total: 100, vatIncluded: 7 },
    history: statuses.map((to, index) => ({ from: statuses[index - 1] ?? null, to, seq: index + 1, at })),
    paymentExpiresAt: paymentMethod === "PROMPTPAY" ? new Date(START + 15 * MINUTE).toISOString() : null,
    topupCode: null,
  };
}

const pending = order(["PENDING_PAYMENT"]);
const waitingScan = order(["PENDING_PAYMENT"], "PROMPTPAY");
const completed = order(["PENDING_PAYMENT", "PAID", "PROCESSING", "COMPLETED"]);

function setup(initial: OrderDetail | null, reply: () => OrderDetail | RequestError) {
  let hidden = false;
  let view: OrderView = { order: null, error: null, stopped: null };
  const load = vi.fn(async () => {
    const result = reply();
    if (result instanceof RequestError) throw result;
    return result;
  });
  const onWarning = vi.fn();
  const poller = createOrderPoller({
    initial,
    load,
    onChange: (next) => (view = next),
    onWarning,
    isHidden: () => hidden,
    now: Date.now,
  });
  return {
    poller,
    load,
    onWarning,
    view: () => view,
    setHidden: (value: boolean) => {
      hidden = value;
      poller.visibilityChanged();
    },
  };
}

beforeEach(() => vi.useFakeTimers({ now: START }));
afterEach(() => vi.useRealTimers());
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("จังหวะการถาม", () => {
  it("ไม่มีข้อมูลตั้งต้นถามทันที ถ้ามีแล้วรอรอบถัดไป", async () => {
    const fresh = setup(null, () => pending);
    fresh.poller.start();
    await wait(0);
    expect(fresh.load).toHaveBeenCalledTimes(1);

    const created = setup(pending, () => pending);
    created.poller.start();
    expect(created.view().order).toBe(pending);
    await wait(1_999);
    expect(created.load).not.toHaveBeenCalled();
    await wait(1);
    expect(created.load).toHaveBeenCalledTimes(1);
  });

  it("รอสแกน QR ถามทุก 10 วินาที", async () => {
    const { poller, load } = setup(waitingScan, () => waitingScan);
    poller.start();
    await wait(MINUTE);
    expect(load).toHaveBeenCalledTimes(6);
  });

  it("ถามทันทีเมื่อครบเวลาของ server ไม่ต้องรอรอบ 10 วินาที", async () => {
    const { poller, load } = setup(waitingScan, () => waitingScan);
    vi.setSystemTime(START + 15 * MINUTE - 3_000);
    poller.start();
    await wait(3_300);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("สถานะไม่ขยับนานแล้วถามห่างลง", async () => {
    const { poller, load } = setup(pending, () => pending);
    poller.start();
    await wait(20_000);
    expect(load).toHaveBeenCalledTimes(10);
    await wait(MINUTE);
    expect(load).toHaveBeenCalledTimes(16);
  });
});

describe("หยุดถาม", () => {
  it.each([
    ["finished", () => completed],
    ["loginRequired", () => new RequestError("validation", "401 UNAUTHENTICATED")],
    ["notFound", () => new RequestError("validation", "404 ORDER_NOT_FOUND")],
  ] as const)("%s", async (stopped, reply) => {
    const { poller, load, view, setHidden } = setup(pending, reply);
    poller.start();
    await wait(2_000);
    expect(view().stopped).toBe(stopped);
    // สลับแท็บกลับมาก็ไม่ถามอีก
    setHidden(true);
    setHidden(false);
    await wait(MINUTE);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("stop() ยกเลิกทั้ง timer และ request ที่ค้างอยู่", async () => {
    const { poller, load } = setup(pending, () => pending);
    poller.start();
    poller.stop();
    await wait(MINUTE);
    expect(load).not.toHaveBeenCalled();
  });
});

describe("แท็บถูกซ่อน", () => {
  it("ซ่อนแล้วหยุด กลับมาถามทันที 1 รอบแล้วเข้าจังหวะเดิม", async () => {
    const { poller, load, setHidden } = setup(waitingScan, () => waitingScan);
    poller.start();
    setHidden(true);
    await wait(5 * MINUTE);
    expect(load).not.toHaveBeenCalled();
    setHidden(false);
    await wait(0);
    expect(load).toHaveBeenCalledTimes(1);
    await wait(9_999);
    expect(load).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("กลับมาระหว่าง Retry-After ต้องรอให้ครบก่อน", async () => {
    const { poller, load, setHidden } = setup(
      pending,
      () => new RequestError("rateLimit", "429 RATE_LIMITED", 20),
    );
    poller.start();
    await wait(2_000);
    setHidden(true);
    setHidden(false);
    poller.refresh();
    await wait(19_999);
    expect(load).toHaveBeenCalledTimes(1);
    await wait(1);
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("เมื่อถามไม่สำเร็จ", () => {
  it("500 เว้นนานขึ้นเรื่อยๆ และยังแสดงออเดอร์เดิม", async () => {
    const { poller, load, view } = setup(pending, () => new RequestError("server", "500 X"));
    poller.start();
    await wait(2_000);
    expect(view()).toMatchObject({ order: pending, error: { kind: "server" }, stopped: null });
    await wait(2_000 + 4_000 + 8_000);
    expect(load).toHaveBeenCalledTimes(4);
  });

  it("กลับมาสำเร็จแล้วล้าง error", async () => {
    const replies = [new RequestError("network"), completed];
    const { poller, view } = setup(pending, () => replies.shift() ?? completed);
    poller.start();
    await wait(4_000);
    expect(view()).toMatchObject({ order: { status: "COMPLETED" }, error: null });
  });
});

it("ผลการชำระที่ได้มาก่อนไม่ถูกคำตอบเก่าทับ", async () => {
  const { poller, view } = setup(waitingScan, () => waitingScan);
  poller.start();
  poller.accept(order(["PENDING_PAYMENT", "PAID"], "PROMPTPAY"));
  await wait(2_000);
  expect(view().order?.status).toBe("PAID");
});

it("สถานะที่ผิดกฎไม่ถูกแสดง และเตือนครั้งเดียว", async () => {
  const { poller, view, onWarning } = setup(pending, () => order(["PENDING_PAYMENT", "REFUNDED"]));
  poller.start();
  await wait(10_000);
  expect(view().order?.status).toBe("PENDING_PAYMENT");
  expect(onWarning).toHaveBeenCalledOnce();
});
