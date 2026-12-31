import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { POST as cancel } from "@/app/api/orders/[id]/cancel/route";
import { GET as detail } from "@/app/api/orders/[id]/route";
import { POST as simulatePayment } from "@/app/api/orders/[id]/simulate-payment/route";
import { GET as list, POST as create } from "@/app/api/orders/route";
import type { OrderDetail, OrderList } from "@/lib/order";
import type { Quote } from "@/lib/quote";
import { orderStatuses } from "@/lib/state-machine";
import { createSession } from "../session";
import { getStore } from "../store";
import { apiRequest, errorCode, setupApiTest } from "../testing";
import { createQuote, type QuoteRequest } from "./quote";

setupApiTest();

const MINT = "mint@example.com";
const OTHER = "other@example.com";
const PENDING_SEED = "ORD-2587965430871-204";
const PAID_SEED = "ORD-2587965427753-082";

const promptPay: QuoteRequest = {
  gameSlug: "starfall-legends",
  packageId: "1200-crystals",
  paymentMethod: "PROMPTPAY",
  couponCode: "SAVE10",
};
const card: QuoteRequest = { ...promptPay, paymentMethod: "CARD" };

async function orderBody(request: QuoteRequest = promptPay, as = MINT) {
  const quote = await createQuote(request, createSession(as));
  return { ...request, quoteId: quote.quoteId, playerId: "12345689" };
}

function submit(body: unknown, key: string | null = randomUUID(), as: string | undefined = MINT) {
  const headers: Record<string, string> = key === null ? {} : { "Idempotency-Key": key };
  return create(apiRequest("POST", "/api/orders", { body, headers, as }), undefined);
}

async function createdOrder(request?: QuoteRequest): Promise<OrderDetail> {
  const response = await submit(await orderBody(request));
  expect(response.status).toBe(201);
  return response.json();
}

type IdRoute = typeof detail;
const call = (route: IdRoute, method: "GET" | "POST", id: string, as: string | undefined = MINT) =>
  route(apiRequest(method, `/api/orders/${id}`, { as }), { params: Promise.resolve({ id }) });

async function read(id: string): Promise<OrderDetail> {
  return (await call(detail, "GET", id)).json();
}

/** ข้ามเวลาโดยไม่หยุด setTimeout ของตัวหน่วง */
function travel(ms: number) {
  vi.useFakeTimers({ now: Date.now() + ms, toFake: ["Date"] });
}

async function listOrders(query = "", as = MINT): Promise<OrderList> {
  const response = await list(apiRequest("GET", `/api/orders?${query}`, { as }), undefined);
  expect(response.status).toBe(200);
  return response.json();
}

describe("POST /api/orders", () => {
  it("สร้างออเดอร์ด้วยราคาจาก quote และไม่ส่ง Player ID เต็มกลับ", async () => {
    const response = await submit(await orderBody(card));
    expect(response.status).toBe(201);
    const text = await response.text();
    expect(text).not.toContain("12345689");
    expect(JSON.parse(text)).toMatchObject({
      id: expect.stringMatching(/^ORD-\d{13}-\d{3}$/),
      status: "PENDING_PAYMENT",
      seq: 1,
      playerIdMasked: "12****89",
      nickname: "MintStar",
      total: 97273,
      price: { subtotal: 99900, discount: 5000, fee: 2373, vatIncluded: 6364 },
      paymentExpiresAt: null,
      topupCode: null,
    });
  });

  it("กดซ้ำพร้อมกัน 20 ครั้งได้ออเดอร์เดียว", async () => {
    const body = await orderBody();
    const key = randomUUID();
    const responses = await Promise.all(Array.from({ length: 20 }, () => submit(body, key)));
    const ids = await Promise.all(responses.map(async (item) => (await item.json()).id));
    expect(new Set(ids).size).toBe(1);
    expect(responses.filter((item) => item.status === 201)).toHaveLength(1);
    expect(responses.filter((item) => item.status === 200)).toHaveLength(19);
    expect((await listOrders()).total).toBe(10_001);
  });

  it("ลองใหม่หลัง quote หมดอายุและราคาเปลี่ยนแล้ว ยังได้ออเดอร์เดิม", async () => {
    const body = await orderBody();
    const key = randomUUID();
    const first: OrderDetail = await (await submit(body, key)).json();
    await getStore().bumpPrices();
    travel(6 * 60_000);
    const retry = await submit(body, key);
    expect([retry.status, (await retry.json()).id]).toEqual([200, first.id]);
  });

  it("ราคาเปลี่ยน: ได้ 409 พร้อมราคาเก่า ราคาใหม่ และยืนยันด้วย key เดิมได้", async () => {
    const body = await orderBody(card);
    const key = randomUUID();
    await getStore().bumpPrices();
    const changed = await submit(body, key);
    expect(changed.status).toBe(409);
    const { error } = await changed.json();
    expect(error).toMatchObject({
      code: "PRICE_CHANGED",
      details: {
        oldPrice: { subtotal: 99900, total: 97273 },
        newPrice: { subtotal: 104895, discount: 5000, fee: 2497, total: 102392, vatIncluded: 6699 },
      },
    });
    expect((await listOrders()).total).toBe(10_000);

    const quote: Quote = error.details.quote;
    const confirmed = await submit({ ...body, quoteId: quote.quoteId }, key);
    expect([confirmed.status, (await confirmed.json()).total]).toEqual([201, 102392]);
  });

  it("ราคาขยับระหว่างบันทึกพอดี ต้องได้ PRICE_CHANGED ไม่ใช่ออเดอร์ราคาเก่า", async () => {
    const body = await orderBody();
    const store = getStore();
    const original = store.createOrder.bind(store);
    vi.spyOn(store, "createOrder").mockImplementationOnce(async (input) => {
      await store.bumpPrices();
      return original(input);
    });
    const response = await submit(body);
    expect([response.status, await errorCode(response)]).toEqual([409, "PRICE_CHANGED"]);
  });

  it("quote หมดอายุแต่ราคาเดิม ได้ quote ใหม่กลับไป", async () => {
    const body = await orderBody();
    travel(301_000);
    const response = await submit(body);
    expect(response.status).toBe(409);
    expect((await response.json()).error).toMatchObject({
      code: "QUOTE_EXPIRED",
      details: { quote: { quoteId: expect.any(String) } },
    });
  });

  it.each([
    ["gameSlug", "pixel-kingdom"],
    ["packageId", "80-crystals"],
    ["paymentMethod", "WALLET"],
    ["couponCode", null],
    ["couponCode", "FLAT30"],
  ])("%s เป็น %s ซึ่งไม่ตรงกับ quote ได้ 422", async (field, value) => {
    const response = await submit({ ...(await orderBody()), [field]: value });
    expect(response.status).toBe(422);
    expect((await response.json()).error).toMatchObject({
      code: "QUOTE_MISMATCH",
      details: { fields: [field] },
    });
  });

  it("couponCode ตัวเล็กถือว่าตรงกับ quote", async () => {
    expect((await submit({ ...(await orderBody()), couponCode: " save10 " })).status).toBe(201);
  });

  it("ONEUSE ใช้ได้ครั้งเดียวต่อผู้ใช้ แม้ขอ quote ไว้ก่อนสองใบ", async () => {
    const request = { ...promptPay, couponCode: "ONEUSE" };
    const [first, second] = [await orderBody(request), await orderBody(request)];
    expect((await submit(first)).status).toBe(201);
    const again = await submit(second);
    expect([again.status, await errorCode(again)]).toEqual([422, "COUPON_ALREADY_USED"]);
    expect((await submit(await orderBody(request, OTHER), randomUUID(), OTHER)).status).toBe(201);
  });

  it("ข้อมูลผิดหรือไม่ครบ", async () => {
    const body = await orderBody();
    const results = [
      await submit(body, null),
      await submit(body, "a b"),
      await submit({ ...body, quoteId: "x.y" }),
      await submit({ ...body, playerId: "1234" }),
      await submit({ ...body, playerId: "123000" }),
    ];
    expect(await Promise.all(results.map(async (r) => [r.status, await errorCode(r)]))).toEqual([
      [400, "IDEMPOTENCY_KEY_REQUIRED"],
      [400, "IDEMPOTENCY_KEY_INVALID"],
      [422, "QUOTE_INVALID"],
      [422, "VALIDATION_ERROR"],
      [404, "PLAYER_NOT_FOUND"],
    ]);
  });
});

describe("สิทธิ์", () => {
  it("ไม่ได้ Login ได้ 401 ทุก endpoint", async () => {
    const anonymous = apiRequest("GET", "/api/orders");
    const id = PENDING_SEED;
    const context = { params: Promise.resolve({ id }) };
    const responses = await Promise.all([
      list(anonymous, undefined),
      create(apiRequest("POST", "/api/orders", { body: {} }), undefined),
      detail(anonymous, context),
      cancel(apiRequest("POST", "/api/orders"), context),
      simulatePayment(apiRequest("POST", "/api/orders"), context),
    ]);
    expect(responses.map((response) => response.status)).toEqual([401, 401, 401, 401, 401]);
  });

  it("ออเดอร์ของคนอื่นได้ 404 และไม่อยู่ในรายการ", async () => {
    const { id } = await createdOrder();
    for (const [route, method] of [
      [detail, "GET"],
      [cancel, "POST"],
      [simulatePayment, "POST"],
    ] as const) {
      expect((await call(route, method, id, OTHER)).status).toBe(404);
    }
    expect((await listOrders("", OTHER)).total).toBe(10_000);
    expect((await listOrders()).items[0].id).toBe(id);
  });
});

describe("วงจรออเดอร์ตามเวลา", () => {
  it("บัตรเดินจนสำเร็จเอง ด้วยเวลาที่ครบกำหนดจริง และมีรหัสเติมเกม", async () => {
    const { id, createdAt } = await createdOrder(card);
    travel(3_600_000);
    const order = await read(id);
    const offset = (at: string) => Date.parse(at) - Date.parse(createdAt);
    expect(order.history.map((entry) => [entry.to, entry.seq, offset(entry.at)])).toEqual([
      ["PENDING_PAYMENT", 1, 0],
      ["PAID", 2, 2000],
      ["PROCESSING", 3, 4000],
      ["COMPLETED", 4, 9000],
    ]);
    expect(order.topupCode).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){2}$/);
    expect((await read(id)).topupCode).toBe(order.topupCode);
  });

  it("PromptPay หมดอายุที่ 15 นาทีพอดี แม้ไม่มีใครเปิดดู", async () => {
    const order = await createdOrder();
    expect(Date.parse(order.paymentExpiresAt ?? "") - Date.parse(order.createdAt)).toBe(900_000);
    travel(890_000);
    expect((await read(order.id)).status).toBe("PENDING_PAYMENT");
    travel(20_000);
    expect(await read(order.id)).toMatchObject({
      status: "EXPIRED",
      history: [{}, { from: "PENDING_PAYMENT", to: "EXPIRED", at: order.paymentExpiresAt }],
    });
  });

  it("จ่ายหรือยกเลิกหลังหมดอายุไม่ได้", async () => {
    const { id } = await createdOrder();
    travel(900_001);
    for (const route of [simulatePayment, cancel]) {
      const response = await call(route, "POST", id);
      expect(response.status).toBe(409);
      expect((await response.json()).error).toMatchObject({
        code: "ORDER_STATUS_CHANGED",
        details: { order: { status: "EXPIRED" } },
      });
    }
  });

  it("หมดอายุระหว่างอ่านกับบันทึก: store ปฏิเสธ แล้วได้สถานะ EXPIRED", async () => {
    const { id } = await createdOrder();
    const store = getStore();
    const original = store.updateOrder.bind(store);
    const update = vi.spyOn(store, "updateOrder").mockImplementationOnce(async (input) => {
      travel(900_001);
      return original(input);
    });
    const response = await call(simulatePayment, "POST", id);
    expect([response.status, (await read(id)).status]).toEqual([409, "EXPIRED"]);
    expect(await update.mock.results[0].value).toBe("due");
  });

  it("จำลองการสแกนแล้วเดินต่อจนสำเร็จ และสแกนซ้ำไม่ได้", async () => {
    const { id } = await createdOrder();
    const paid = await call(simulatePayment, "POST", id);
    expect([paid.status, (await paid.json()).status]).toEqual([200, "PAID"]);
    expect((await call(simulatePayment, "POST", id)).status).toBe(409);
    travel(8000);
    expect((await read(id)).status).toBe("COMPLETED");
  });

  it("จำลองการสแกนกับบัตรไม่ได้", async () => {
    const { id } = await createdOrder(card);
    const response = await call(simulatePayment, "POST", id);
    expect(await errorCode(response)).toBe("PAYMENT_METHOD_NOT_SUPPORTED");
  });
});

describe("POST /api/orders/:id/cancel", () => {
  it("ยกเลิก seed ที่รอชำระได้ครั้งเดียว", async () => {
    const response = await call(cancel, "POST", PENDING_SEED);
    expect([response.status, (await response.json()).status]).toEqual([200, "CANCELLED"]);
    expect((await call(cancel, "POST", PENDING_SEED)).status).toBe(409);
  });

  it("สถานะอื่นยกเลิกไม่ได้", async () => {
    const response = await call(cancel, "POST", PAID_SEED);
    expect([response.status, await errorCode(response)]).toEqual([409, "ORDER_STATUS_CHANGED"]);
  });

  it("ยกเลิกชนกับจ่ายเงิน สำเร็จแค่อย่างเดียว", async () => {
    const { id } = await createdOrder();
    const responses = await Promise.all([
      call(cancel, "POST", id),
      call(simulatePayment, "POST", id),
    ]);
    expect(responses.map((response) => response.status).sort()).toEqual([200, 409]);
    expect((await read(id)).history).toHaveLength(2);
  });

  it("ไม่มีออเดอร์นี้", async () => {
    expect((await call(cancel, "POST", "ORD-0000000000000-000")).status).toBe(404);
  });
});

describe("GET /api/orders", () => {
  it("ค่าเริ่มต้น: 10,000 รายการ เรียงจากใหม่ไปเก่า", async () => {
    const result = await listOrders();
    expect(result).toMatchObject({ total: 10_000, page: 1, limit: 50, pageCount: 200 });
    const dates = result.items.map((order) => order.createdAt);
    expect(dates).toEqual([...dates].sort().reverse());
    expect(result.items[0]).not.toHaveProperty("playerId");
  });

  it("กรองหลายสถานะได้ทั้ง status[] และ status", async () => {
    const a = await listOrders("status[]=PAID&status[]=PROCESSING&limit=1000");
    const b = await listOrders("status=PAID&status=PROCESSING&limit=1000");
    expect(new Set(a.items.map((order) => order.status))).toEqual(new Set(["PAID", "PROCESSING"]));
    expect(b.total).toBe(a.total);
  });

  it("ผลรวมของทุกสถานะเท่ากับทั้งหมด", async () => {
    const totals = await Promise.all(
      orderStatuses.map(async (status) => (await listOrders(`status=${status}&limit=1`)).total),
    );
    expect(totals.reduce((sum, total) => sum + total, 0)).toBe(10_000);
  });

  it("ช่วงวันที่นับตามเวลาไทย รวมวันแรกและวันสุดท้าย", async () => {
    const result = await listOrders("from=2026-11-06&to=2026-11-06&limit=1000&sort=createdAt");
    expect(result.items.map((order) => order.id)).toContain("ORD-2587965432159-458");
    expect(result.items[0].createdAt >= "2026-11-05T17:00:00.000Z").toBe(true);
    expect(result.items[result.items.length - 1].createdAt < "2026-11-06T17:00:00.000Z").toBe(true);
  });

  it("ค้นด้วยบางส่วนของ Order ID แต่ค้นด้วย Player ID ไม่ได้", async () => {
    expect((await listOrders("q=ord-2587965432159")).items.map((order) => order.id)).toEqual([
      "ORD-2587965432159-458",
    ]);
    expect((await listOrders("q=MintStar")).total).toBe(0);
  });

  it.each(["createdAt", "id", "total", "status", "package", "player"])(
    "เรียงตาม %s: ไปกลับได้ และแบ่งหน้าไม่ซ้ำ",
    async (column) => {
      const filter = "from=2026-12-01&to=2026-12-02";
      const all = (await listOrders(`${filter}&sort=${column}&limit=1000`)).items;
      const half = Math.ceil(all.length / 2);
      const pages = await Promise.all(
        [1, 2].map((page) => listOrders(`${filter}&sort=${column}&limit=${half}&page=${page}`)),
      );
      expect(pages.flatMap((page) => page.items)).toEqual(all);
      if (column === "total") {
        const down = (await listOrders(`${filter}&sort=-total&limit=1000`)).items;
        expect(down.map((order) => order.total)).toEqual(all.map((order) => order.total).reverse());
      }
    },
  );

  it("หน้าที่เกินได้รายการว่าง", async () => {
    expect((await listOrders("page=999")).items).toEqual([]);
  });

  it.each([
    "status=NOPE",
    "from=2026-13-01",
    "from=06/11/2026",
    "from=2026-11-07&to=2026-11-06",
    "sort=nickname",
    "page=0",
    "limit=1001",
  ])("%s ได้ 422", async (query) => {
    const response = await list(apiRequest("GET", `/api/orders?${query}`, { as: MINT }), undefined);
    expect(response.status).toBe(422);
  });
});
