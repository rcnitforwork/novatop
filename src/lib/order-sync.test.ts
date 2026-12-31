import { describe, expect, it } from "vitest";
import type { OrderDetail } from "./order";
import { applyEvents, extendHistory, isReachable, reconcileOrder } from "./order-sync";
import type { OrderStatus } from "./state-machine";

const at = "2026-11-06T08:42:00.000Z";

function order(...statuses: OrderStatus[]): OrderDetail {
  const status = statuses[statuses.length - 1];
  return {
    id: "ORD-2587965432159-458",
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
    paymentExpiresAt: at,
    topupCode: status === "COMPLETED" ? "7KQ4-M2XD-91TB" : null,
  };
}

it("ข้ามหลายขั้นระหว่างรอบได้ ถ้าทุกขั้นถูกกฎ", () => {
  const latest = order("PENDING_PAYMENT", "PAID", "PROCESSING", "COMPLETED");
  expect(reconcileOrder(order("PENDING_PAYMENT"), latest)).toEqual({ order: latest, warnings: [] });
});

it("คำตอบที่มาช้าไม่ทำให้สถานะถอยหลัง", () => {
  const current = order("PENDING_PAYMENT", "PAID");
  expect(reconcileOrder(current, order("PENDING_PAYMENT")).order).toBe(current);
  expect(reconcileOrder(current, order("PENDING_PAYMENT", "PAID")).order).toBe(current);
});

it("ปฏิเสธการเปลี่ยนสถานะที่ผิดกฎ และไม่แสดงรหัสเติมเกม", () => {
  const { order: result, warnings } = reconcileOrder(
    order("PENDING_PAYMENT"),
    order("PENDING_PAYMENT", "COMPLETED"),
  );
  expect(result).toMatchObject({ status: "PENDING_PAYMENT", seq: 2, topupCode: null });
  expect(result.history).toHaveLength(1);
  expect(warnings).toMatchObject([{ code: "ILLEGAL_TRANSITION", from: "PENDING_PAYMENT", to: "COMPLETED" }]);
});

it("หลังปฏิเสธแล้วยังรับขั้นถัดไปที่ถูกกฎ และไม่เตือนซ้ำ", () => {
  const rejected = reconcileOrder(order("PENDING_PAYMENT"), order("PENDING_PAYMENT", "COMPLETED")).order;
  expect(reconcileOrder(rejected, order("PENDING_PAYMENT", "COMPLETED")).warnings).toEqual([]);
  const next = reconcileOrder(rejected, order("PENDING_PAYMENT", "COMPLETED", "PAID"));
  expect(next.order.status).toBe("PAID");
  expect(next.warnings).toEqual([]);
});

describe("ข้อมูลที่ seq และสถานะเท่ากัน", () => {
  const completed = order("PENDING_PAYMENT", "PAID", "PROCESSING", "COMPLETED");

  it("เติมรหัสเติมเกมที่ SSE ไม่ได้ส่งมา", () => {
    const current = { ...completed, topupCode: null };
    expect(reconcileOrder(current, completed).order.topupCode).toBe("7KQ4-M2XD-91TB");
  });

  it("ไม่เขียนทับค่าที่มีอยู่ด้วยค่าว่าง", () => {
    const latest = { ...completed, topupCode: null, paymentExpiresAt: null, history: [] };
    expect(reconcileOrder(completed, latest).order).toBe(completed);
  });

  it("สถานะไม่ตรงกันไม่เติมอะไรเลย", () => {
    const current = { ...order("PENDING_PAYMENT"), seq: 4 };
    expect(reconcileOrder(current, completed).order).toBe(current);
  });

  it("เติมประวัติที่ขาด จึงรู้ว่าล้มเหลวหลังตัดเงินแล้ว", () => {
    const full = order("PENDING_PAYMENT", "PAID", "PROCESSING", "FAILED");
    const { live, needsResync } = applyEvents(
      { order: order("PENDING_PAYMENT"), deferred: [] },
      [{ orderId: full.id, status: "FAILED", seq: 4, at }],
      extendHistory,
    );
    expect(needsResync).toBe(true);
    expect(live.order.history).toHaveLength(2);
    expect(reconcileOrder(live.order, full).order.history).toEqual(full.history);
  });

  it("ขั้นที่ปฏิเสธไปแล้วไม่กลับเข้ามาในประวัติ", () => {
    const server = order("PENDING_PAYMENT", "COMPLETED", "PAID");
    const current = reconcileOrder(order("PENDING_PAYMENT"), server).order;
    expect(current.history.map(({ to }) => to)).toEqual(["PENDING_PAYMENT", "PAID"]);
    expect(reconcileOrder(current, server).order).toBe(current);
  });
});

it("isReachable ข้ามหลายขั้นได้ แต่ย้อนกลับไม่ได้", () => {
  expect(isReachable("PENDING_PAYMENT", "REFUNDED")).toBe(true);
  expect(isReachable("PAID", "PENDING_PAYMENT")).toBe(false);
  expect(isReachable("CANCELLED", "PAID")).toBe(false);
});
