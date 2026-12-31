import { expect, it } from "vitest";
import type { OrderDetail } from "./order";
import { reconcileOrder } from "./order-sync";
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
