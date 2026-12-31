import { describe, expect, it } from "vitest";
import { POST as createRoute } from "@/app/api/orders/route";
import { GET as summary } from "@/app/api/orders/summary/route";
import { orderStatsSchema } from "@/lib/api-schemas";
import type { OrderStatus } from "@/lib/state-machine";
import { getSeedOrders } from "../seed/orders";
import { createSession } from "../session";
import { getStore } from "../store";
import { apiRequest, errorCode, setupApiTest } from "../testing";
import { summarizeOrders } from "./order-summary";
import { createQuote } from "./quote";

const price = (total: number) => ({ subtotal: total, discount: 0, afterDiscount: total, fee: 0, total, vatIncluded: 0 });
const order = (createdAt: string, total = 100, status: OrderStatus = "COMPLETED") => ({ createdAt, status, price: price(total) });

describe("summarizeOrders", () => {
  it("แบ่งวันที่เที่ยงคืนเวลาไทย (17:00 UTC)", () => {
    const { days, from, to } = summarizeOrders(
      [order("2026-12-30T16:59:59.999Z", 1), order("2026-12-30T17:00:00.000Z", 2)],
      0,
    );
    expect([days.length, from, to]).toEqual([30, "2026-12-02", "2026-12-31"]);
    expect(days.slice(-2)).toEqual([
      { date: "2026-12-30", total: 1, count: 1 },
      { date: "2026-12-31", total: 2, count: 1 },
    ]);
  });

  it("ยอดเงินนับเฉพาะ COMPLETED แต่สัดส่วนนับทุกสถานะ", () => {
    const at = "2026-12-30T05:00:00.000Z";
    const stats = summarizeOrders([order(at, 97273), order(at, 500, "REFUNDED"), order(at, 700, "PENDING_PAYMENT")], 0);
    expect([stats.completedTotal, stats.orderCount, stats.days[29].count]).toEqual([97273, 3, 1]);
    expect(stats.statuses).toHaveLength(8);
    expect(stats.statuses.filter(({ count }) => count > 0).map(({ status }) => status)).toEqual([
      "PENDING_PAYMENT",
      "COMPLETED",
      "REFUNDED",
    ]);
  });

  it("ออเดอร์ล่าสุดกำหนดวันสุดท้ายแม้ยังไม่จ่าย และวันที่ 31 ย้อนหลังไม่นับ", () => {
    const stats = summarizeOrders(
      [order("2026-12-01T05:00:00.000Z"), order("2026-12-02T05:00:00.000Z"), order("2026-12-31T05:00:00.000Z", 9, "EXPIRED")],
      0,
    );
    expect([stats.to, stats.orderCount, stats.completedTotal, stats.days[0].count]).toEqual(["2026-12-31", 2, 100, 1]);
  });

  it("ยังไม่มีออเดอร์: ช่วงจบวันนี้และทุกค่าเป็น 0", () => {
    const stats = summarizeOrders([], Date.parse("2026-12-31T18:00:00Z"));
    expect([stats.to, stats.orderCount, stats.completedTotal]).toEqual(["2027-01-01", 0, 0]);
  });

  it("ผลรวมที่ number เก็บไม่แม่นยำต้องไม่ถูกส่งออกไป", () => {
    const at = "2026-12-30T05:00:00.000Z";
    expect(() => summarizeOrders([order(at, Number.MAX_SAFE_INTEGER), order(at, 2)], 0)).toThrow(RangeError);
  });
});

describe("GET /api/orders/summary", () => {
  setupApiTest();
  const get = (as?: string) => summary(apiRequest("GET", "/api/orders/summary", { as }), undefined);

  it("ไม่ Login ได้ 401", async () => {
    const response = await get();
    expect([response.status, await errorCode(response)]).toEqual([401, "UNAUTHENTICATED"]);
  });

  it("ยอดตรงกับการรวมออเดอร์ seed เอง และผ่าน schema ของ client", async () => {
    const stats = orderStatsSchema.parse(await (await get("mint@example.com")).json());
    const start = Date.parse(`${stats.from}T00:00:00+07:00`);
    const inRange = getSeedOrders().filter(({ createdAt }) => Date.parse(createdAt) >= start);
    const completed = inRange.filter(({ status }) => status === "COMPLETED");
    expect(stats.orderCount).toBe(inRange.length);
    expect(stats.completedTotal).toBe(completed.reduce((sum, item) => sum + item.price.total, 0));
    expect(stats.days.reduce((sum, { total }) => sum + total, 0)).toBe(stats.completedTotal);
    expect(stats.statuses.reduce((sum, { count }) => sum + count, 0)).toBe(stats.orderCount);
  });

  it("ไม่นับออเดอร์ที่บัญชีอื่นสร้าง", async () => {
    const request = { gameSlug: "starfall-legends", packageId: "1200-crystals", paymentMethod: "PROMPTPAY", couponCode: null } as const;
    const quote = await createQuote(request, createSession("other@example.com"));
    const created = await createRoute(
      apiRequest("POST", "/api/orders", {
        as: "other@example.com",
        headers: { "Idempotency-Key": "summary-test" },
        body: { ...request, quoteId: quote.quoteId, playerId: "12345689" },
      }),
      undefined,
    );
    expect(created.status).toBe(201);
    const before = getSeedOrders().map(({ createdAt }) => createdAt).sort().at(-1) ?? "";
    const [mine, theirs] = await Promise.all(
      ["mint@example.com", "other@example.com"].map(async (as) => orderStatsSchema.parse(await (await get(as)).json())),
    );
    expect(Date.parse(`${mine.to}T23:59:59+07:00`)).toBeGreaterThanOrEqual(Date.parse(before));
    expect(theirs.to >= mine.to && theirs.statuses[0].count !== mine.statuses[0].count).toBe(true);
    expect(await getStore().listOrders(createSession("mint@example.com").userId)).toEqual([]);
  });
});
