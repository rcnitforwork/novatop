import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CancelResult } from "./cancel-order";
import type { OrderDetail } from "./order";
import { wasCharged } from "./order";
import { createOrderTracker, displayedOrder } from "./order-tracker";
import { RequestError } from "./request-error";
import type { OrderEvent, OrderStatus, OrderWarning } from "./state-machine";

const at = "2026-11-06T08:42:00.000Z";
const ID = "ORD-2587965430871-204";
const CODE = "7KQ4-M2XD-91TB";

function order(...statuses: OrderStatus[]): OrderDetail {
  const status = statuses[statuses.length - 1];
  return {
    id: ID,
    gameSlug: "g",
    gameName: { th: "g", en: "g" },
    packageId: "p",
    packageName: "p",
    playerIdMasked: "12****89",
    nickname: "MintStar",
    total: 100,
    status,
    seq: statuses.length,
    createdAt: at,
    paymentMethod: "PROMPTPAY",
    couponCode: null,
    price: { subtotal: 100, discount: 0, afterDiscount: 100, fee: 0, total: 100, vatIncluded: 7 },
    history: statuses.map((to, index) => ({ from: statuses[index - 1] ?? null, to, seq: index + 1, at })),
    paymentExpiresAt: null,
    topupCode: status === "COMPLETED" ? CODE : null,
  };
}
const event = (status: OrderStatus, seq: number, orderId = ID): OrderEvent => ({ orderId, status, seq, at });

function setup() {
  const loads: { resolve: (order: OrderDetail) => void; reject: (error: unknown) => void }[] = [];
  const warnings: OrderWarning[] = [];
  const finishCancel: { current: (result: CancelResult) => void } = { current: () => {} };
  const tracker = createOrderTracker({
    orderId: ID,
    load: () => new Promise((resolve, reject) => loads.push({ resolve, reject })),
    cancel: () => new Promise((resolve) => (finishCancel.current = resolve)),
    onWarning: (warning) => warnings.push(warning),
  });
  const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms);
  return {
    tracker,
    loads,
    warnings,
    finishCancel,
    tick,
    status: () => displayedOrder(tracker.getView())?.status,
    async start(initial: OrderDetail) {
      tracker.refresh();
      await tick();
      loads[0].resolve(initial);
      await tick();
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("เติมสำเร็จผ่าน SSE แล้วโหลดรหัสเติมเกมมาเพิ่ม", async () => {
  const { tracker, loads, start, tick } = setup();
  await start(order("PENDING_PAYMENT", "PAID", "PROCESSING"));
  tracker.receive(event("COMPLETED", 4));
  expect(tracker.getView().order).toMatchObject({ status: "COMPLETED", topupCode: null });
  expect(tracker.getView().order?.history).toHaveLength(4);
  await tick(300);
  loads[1].resolve(order("PENDING_PAYMENT", "PAID", "PROCESSING", "COMPLETED"));
  await tick();
  expect(tracker.getView().order?.topupCode).toBe(CODE);
  await tick(5_000);
  expect(loads).toHaveLength(2);
});

it("ขั้นกลางหายไป ยังไม่สรุปเรื่องตัดเงินจนกว่าจะโหลดประวัติครบ", async () => {
  const { tracker, loads, start, tick } = setup();
  await start(order("PENDING_PAYMENT"));
  tracker.receive(event("FAILED", 4));
  expect(tracker.getView()).toMatchObject({ complete: false, order: { status: "FAILED" } });
  await tick(300);
  loads[1].resolve(order("PENDING_PAYMENT", "PAID", "PROCESSING", "FAILED"));
  await tick();
  const { complete, order: result } = tracker.getView();
  expect(complete).toBe(true);
  expect(result && wasCharged(result)).toBe(true);
});

it("event ซ้ำ เก่า ผิดกฎ หรือของออเดอร์อื่น ไม่เพิ่ม timeline", async () => {
  const { tracker, warnings, start } = setup();
  await start(order("PENDING_PAYMENT", "PAID"));
  tracker.receive(event("PAID", 2));
  tracker.receive(event("PENDING_PAYMENT", 1));
  tracker.receive(event("PROCESSING", 3, "ORD-0000000000000-000"));
  tracker.receive(event("CANCELLED", 3));
  expect(tracker.getView().order?.history).toHaveLength(2);
  expect(warnings).toMatchObject([{ code: "ILLEGAL_TRANSITION", to: "CANCELLED" }]);
});

it("event ที่มาก่อนโหลดเสร็จไม่หาย", async () => {
  const { tracker, loads, tick, status } = setup();
  tracker.refresh();
  await tick();
  tracker.receive(event("PAID", 2));
  loads[0].resolve(order("PENDING_PAYMENT"));
  await tick();
  expect(status()).toBe("PAID");
});

it("ขอโหลดระหว่างที่โหลดอยู่ จะโหลดอีกครั้งหลังเสร็จ", async () => {
  const { tracker, loads, tick } = setup();
  tracker.refresh();
  await tick();
  tracker.refresh();
  await tick();
  expect(loads).toHaveLength(1);
  loads[0].resolve(order("PENDING_PAYMENT"));
  await tick();
  expect(loads).toHaveLength(2);
});

it("ยกเลิกแสดงผลทันที แล้วย้อนกลับเมื่อถูกปฏิเสธ", async () => {
  const { tracker, finishCancel, start, status } = setup();
  await start(order("PENDING_PAYMENT"));
  const cancelling = tracker.cancel();
  expect(status()).toBe("CANCELLED");
  expect(await tracker.cancel()).toBeNull();
  finishCancel.current({ type: "changed", order: order("PENDING_PAYMENT", "PAID") });
  await cancelling;
  expect(status()).toBe("PAID");
});

it("ยกเลิกไม่สำเร็จเพราะเน็ต กลับเป็นรอชำระเงิน", async () => {
  const { tracker, finishCancel, start, status } = setup();
  await start(order("PENDING_PAYMENT"));
  const cancelling = tracker.cancel();
  finishCancel.current({ type: "failed", error: new RequestError("network"), order: null });
  await cancelling;
  expect(status()).toBe("PENDING_PAYMENT");
});

it.each([
  ["401 UNAUTHENTICATED", "loginRequired"],
  ["404 ORDER_NOT_FOUND", "notFound"],
] as const)("%s", async (code, stopped) => {
  const { tracker, loads, tick } = setup();
  tracker.refresh();
  await tick();
  loads[0].reject(new RequestError("validation", code));
  await tick();
  expect(tracker.getView().stopped).toBe(stopped);
});

it("ผิดพลาดแล้วข้อมูลเดิมยังอยู่ และไม่โหลดก่อน Retry-After", async () => {
  const { tracker, loads, start, tick, status } = setup();
  await start(order("PENDING_PAYMENT"));
  tracker.refresh();
  await tick();
  loads[1].reject(new RequestError("rateLimit", "429 RATE_LIMITED", 5));
  await tick();
  expect(status()).toBe("PENDING_PAYMENT");
  tracker.refresh();
  await tick(4_900);
  expect(loads).toHaveLength(2);
  await tick(200);
  expect(loads).toHaveLength(3);
});

it("ออกจากหน้าแล้วคำตอบที่มาช้าไม่มีผล", async () => {
  const { tracker, loads, tick } = setup();
  tracker.refresh();
  await tick();
  tracker.stop();
  loads[0].resolve(order("PENDING_PAYMENT"));
  await tick(5_000);
  expect(tracker.getView().order).toBeNull();
  expect(loads).toHaveLength(1);
});
