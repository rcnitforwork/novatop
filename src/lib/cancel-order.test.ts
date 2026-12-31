import { afterEach, expect, it, vi } from "vitest";
import { cancelOrder } from "./cancel-order";
import type { OrderDetail } from "./order";
import type { OrderStatus } from "./state-machine";

const at = "2026-11-06T08:42:00.000Z";
const ID = "ORD-2587965430871-204";

function order(status: OrderStatus): OrderDetail {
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
    seq: 2,
    createdAt: at,
    paymentMethod: "PROMPTPAY",
    couponCode: null,
    price: { subtotal: 100, discount: 0, afterDiscount: 100, fee: 0, total: 100, vatIncluded: 7 },
    history: [{ from: null, to: "PENDING_PAYMENT", seq: 1, at }],
    paymentExpiresAt: null,
    topupCode: null,
  };
}
const conflict = (status: OrderStatus) =>
  Response.json({ error: { code: "ORDER_STATUS_CHANGED", details: { order: order(status) } } }, { status: 409 });
const failure = (status: number, code: string, headers?: HeadersInit) =>
  Response.json({ error: { code } }, { status, headers });

function respond(...responses: (Response | Error)[]) {
  const fetchMock = vi.fn(async () => {
    const next = responses.shift();
    if (!next) throw new Error("unexpected request");
    if (next instanceof Error) throw next;
    return next;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}
const cancel = () => cancelOrder(ID, { wait: async () => {} });

afterEach(() => vi.unstubAllGlobals());

it("ยกเลิกสำเร็จ", async () => {
  respond(Response.json(order("CANCELLED")));
  expect(await cancel()).toMatchObject({ type: "cancelled" });
});

it("สถานะเปลี่ยนไปก่อน คืนสถานะจริงเพื่อ rollback", async () => {
  respond(conflict("PAID"));
  expect(await cancel()).toMatchObject({ type: "changed", order: { status: "PAID" } });
});

it("ครั้งแรกสำเร็จแต่คำตอบเป็น 500 ลองซ้ำแล้วได้ 409 ที่ยกเลิกแล้ว ถือว่าสำเร็จ", async () => {
  respond(failure(500, "INTERNAL_SERVER_ERROR"), conflict("CANCELLED"));
  expect(await cancel()).toMatchObject({ type: "cancelled" });
});

it("เน็ตหลุดหลัง server ยกเลิกไปแล้ว อ่านสถานะจริงแล้วถือว่าสำเร็จ", async () => {
  respond(new TypeError("network"), Response.json(order("CANCELLED")));
  expect(await cancel()).toMatchObject({ type: "cancelled" });
});

it("ล้มเหลวจริงและออเดอร์ยังรอชำระ", async () => {
  respond(new TypeError("network"), Response.json(order("PENDING_PAYMENT")));
  expect(await cancel()).toMatchObject({ type: "failed", error: { kind: "network" }, order: { status: "PENDING_PAYMENT" } });
});

it("ไม่รู้ผลเลย", async () => {
  respond(new TypeError("network"), new TypeError("network"));
  expect(await cancel()).toMatchObject({ type: "failed", order: null });
});

it("429 ที่ให้รอนานไม่ถามซ้ำ", async () => {
  const fetchMock = respond(failure(429, "RATE_LIMITED", { "Retry-After": "30" }));
  expect(await cancel()).toMatchObject({ type: "failed", error: { retryAfterSeconds: 30 } });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("session หมดอายุ", async () => {
  respond(failure(401, "UNAUTHENTICATED"));
  expect(await cancel()).toEqual({ type: "loginRequired" });
});
