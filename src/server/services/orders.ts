import { randomInt } from "node:crypto";
import { z } from "zod";
import type { OrderDetail, OrderList, OrderSummary } from "@/lib/order";
import { formatOrderId, maskPlayerId } from "@/lib/pricing";
import { canCancel, canTransition, orderStatuses, type OrderStatus } from "@/lib/state-machine";
import { ApiError } from "../http";
import type { StoredOrder } from "../order-record";
import { getSeedOrders } from "../seed/orders";
import type { Session } from "../session";
import { getStore } from "../store";
import { getPackageOffer } from "./catalog";
import { firstStatusAt, loadOrder, settle, transition } from "./order-lifecycle";
import { findNickname, playerIdSchema } from "./player";
import {
  couponError,
  createQuote,
  quoteRequestSchema,
  readQuote,
  singleUseCouponOf,
} from "./quote";

const PROMPTPAY_TTL_MS = 15 * 60 * 1000;
const DAY_MS = 86_400_000;
const MAX_ATTEMPTS = 5;

/* ---------- แปลงเป็นรูปแบบที่ส่งให้ client ---------- */

export function toSummary(order: StoredOrder): OrderSummary {
  return {
    id: order.id,
    gameSlug: order.gameSlug,
    gameName: order.gameName,
    packageId: order.packageId,
    packageName: order.packageName,
    playerIdMasked: maskPlayerId(order.playerId),
    nickname: order.nickname,
    total: order.price.total,
    status: order.status,
    seq: order.seq,
    createdAt: order.createdAt,
  };
}

export function toDetail(order: StoredOrder): OrderDetail {
  return {
    ...toSummary(order),
    paymentMethod: order.paymentMethod,
    couponCode: order.couponCode,
    price: order.price,
    history: order.history,
    paymentExpiresAt: order.paymentExpiresAt,
    topupCode: order.status === "COMPLETED" ? order.topupCode : null,
  };
}

/* ---------- อ่าน ---------- */

/** ออเดอร์ของคนอื่นตอบ 404 เหมือนไม่มีอยู่ เพื่อไม่ให้เดาเลขออเดอร์ได้ */
async function requireOrder(session: Session, id: string): Promise<StoredOrder> {
  const order = await loadOrder(id);
  if (!order || (order.ownerId !== null && order.ownerId !== session.userId)) {
    throw new ApiError(404, "ORDER_NOT_FOUND", "Order does not exist");
  }
  return order;
}

export async function getOrder(session: Session, id: string): Promise<OrderDetail> {
  return toDetail(await requireOrder(session, id));
}

export const orderSortColumns = ["createdAt", "id", "total", "status", "package", "player"] as const;
type SortColumn = (typeof orderSortColumns)[number];

/** "total" คือน้อยไปมาก, "-total" คือมากไปน้อย */
const sortSchema = z
  .string()
  .default("-createdAt")
  .transform((value, context) => {
    const descending = value.startsWith("-");
    const name = descending ? value.slice(1) : value;
    const column = orderSortColumns.find((item) => item === name);
    if (!column) {
      context.addIssue({ code: "custom", message: "Unknown sort column" });
      return z.NEVER;
    }
    return { column, descending };
  });

export const orderListQuerySchema = z
  .object({
    status: z.array(z.enum(orderStatuses)).default([]),
    /** ค้นด้วย Order ID เท่านั้น เพราะค่านี้อยู่ใน URL ซึ่งห้ามมี Player ID */
    q: z.string().trim().toUpperCase().max(30).default(""),
    /** วันที่ตามเวลาไทย รวมทั้งวันแรกและวันสุดท้าย */
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    sort: sortSchema,
    page: z.coerce.number().int().min(1).max(1_000_000).default(1),
    limit: z.coerce.number().int().min(1).max(1000).default(50),
  })
  .refine(({ from, to }) => !from || !to || from <= to, {
    path: ["to"],
    message: "to must not be before from",
  });
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;

function startOfBangkokDay(date: string): number {
  return Date.parse(`${date}T00:00:00+07:00`);
}

const sortValues: Record<SortColumn, (order: StoredOrder) => string | number> = {
  // createdAt เป็น ISO UTC ความยาวเท่ากันทุกตัว จึงเรียงแบบข้อความได้
  createdAt: (order) => order.createdAt,
  id: (order) => order.id,
  total: (order) => order.price.total,
  status: (order) => orderStatuses.indexOf(order.status),
  package: (order) => `${order.packageName}\n${order.gameSlug}`,
  // เรียงตามค่าที่ปิดบังแล้ว ลำดับจึงไม่บอกใบ้เลขที่ซ่อนอยู่
  player: (order) => maskPlayerId(order.playerId),
};

function compareValues(a: string | number, b: string | number): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

async function allOrdersOf(session: Session): Promise<StoredOrder[]> {
  const stored = await Promise.all((await getStore().listOrders(session.userId)).map(settle));
  const changed = new Set(stored.map((order) => order.id));
  return [...stored, ...getSeedOrders().filter((order) => !changed.has(order.id))];
}

export async function listOrders(session: Session, query: OrderListQuery): Promise<OrderList> {
  const statuses = new Set<OrderStatus>(query.status);
  const from = query.from ? startOfBangkokDay(query.from) : -Infinity;
  const until = query.to ? startOfBangkokDay(query.to) + DAY_MS : Infinity;
  const valueOf = sortValues[query.sort.column];
  const direction = query.sort.descending ? -1 : 1;

  const matched = (await allOrdersOf(session))
    .filter((order) => {
      const createdAt = Date.parse(order.createdAt);
      return (
        (statuses.size === 0 || statuses.has(order.status)) &&
        order.id.includes(query.q) &&
        createdAt >= from &&
        createdAt < until
      );
    })
    .map((order) => ({ order, value: valueOf(order) }))
    .sort(
      (a, b) =>
        compareValues(a.value, b.value) * direction ||
        compareValues(b.order.createdAt, a.order.createdAt) ||
        compareValues(b.order.id, a.order.id),
    );

  const start = (query.page - 1) * query.limit;
  return {
    items: matched.slice(start, start + query.limit).map(({ order }) => toSummary(order)),
    total: matched.length,
    page: query.page,
    limit: query.limit,
    pageCount: Math.ceil(matched.length / query.limit),
  };
}

/* ---------- สร้าง ---------- */

export const createOrderSchema = quoteRequestSchema.extend({
  quoteId: z.string().min(1).max(4000),
  playerId: playerIdSchema,
});
export type CreateOrderRequest = z.infer<typeof createOrderSchema>;

export function parseIdempotencyKey(header: string | null): string {
  if (!header) {
    throw new ApiError(400, "IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required");
  }
  if (!/^[\x21-\x7e]{1,200}$/.test(header)) {
    throw new ApiError(400, "IDEMPOTENCY_KEY_INVALID", "Idempotency-Key is not valid");
  }
  return header;
}

/** ต้องเรียกก่อนตรวจอย่างอื่น เพราะ quote อาจหมดอายุหรือราคาเปลี่ยนไปแล้วตอนที่ client ลองใหม่ */
export async function findReplay(session: Session, key: string): Promise<OrderDetail | null> {
  const id = await getStore().findOrderIdByKey(session.userId, key);
  return id === null ? null : getOrder(session, id);
}

function buildOrder(
  session: Session,
  request: CreateOrderRequest,
  source: Pick<StoredOrder, "gameName" | "packageName" | "price" | "nickname">,
): StoredOrder & { ownerId: string } {
  const now = Date.now();
  const createdAt = new Date(now).toISOString();
  const order = {
    // ขึ้นต้นด้วยเวลาปัจจุบัน จึงไม่ชนกับเลขของ seed ที่ขึ้นต้นด้วย 2587
    id: formatOrderId(now, randomInt(1000)),
    ownerId: session.userId,
    gameSlug: request.gameSlug,
    packageId: request.packageId,
    playerId: request.playerId,
    paymentMethod: request.paymentMethod,
    couponCode: request.couponCode,
    ...source,
    status: "PENDING_PAYMENT" as const,
    seq: 1,
    history: [{ from: null, to: "PENDING_PAYMENT" as const, seq: 1, at: createdAt }],
    createdAt,
    paymentExpiresAt:
      request.paymentMethod === "PROMPTPAY" ? new Date(now + PROMPTPAY_TTL_MS).toISOString() : null,
    topupCode: null,
  };
  return { ...order, nextStatusAt: firstStatusAt(order) };
}

export interface CreatedOrder {
  readonly order: OrderDetail;
  /** false คือ key นี้มีออเดอร์อยู่แล้ว */
  readonly created: boolean;
}

export async function createOrder(
  session: Session,
  idempotencyKey: string,
  request: CreateOrderRequest,
): Promise<CreatedOrder> {
  const { quote, expired } = readQuote(request.quoteId);
  const mismatched = (["gameSlug", "packageId", "paymentMethod", "couponCode"] as const).filter(
    (field) => quote[field] !== request[field],
  );
  if (mismatched.length > 0) {
    throw new ApiError(422, "QUOTE_MISMATCH", "Order does not match the quote", {
      details: { fields: mismatched },
    });
  }
  const nickname = findNickname(request.playerId);

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const offer = await getPackageOffer(request.gameSlug, request.packageId);
    if (offer.gamePackage.price !== quote.price.subtotal) {
      const latest = await createQuote(request, session, offer);
      throw new ApiError(409, "PRICE_CHANGED", "The price has changed. Confirm the new price", {
        details: { oldPrice: quote.price, newPrice: latest.price, quote: latest },
      });
    }
    if (expired) {
      throw new ApiError(409, "QUOTE_EXPIRED", "The quote has expired. Use the new quote", {
        details: { quote: await createQuote(request, session, offer) },
      });
    }

    const order = buildOrder(session, request, {
      gameName: offer.game.name,
      packageName: offer.gamePackage.name,
      price: quote.price,
      nickname,
    });
    const result = await getStore().createOrder({
      order,
      idempotencyKey,
      expectedPriceBumps: offer.priceBumps,
      singleUseCoupon: singleUseCouponOf(request.couponCode),
    });
    switch (result.outcome) {
      case "created":
        return { order: toDetail(order), created: true };
      case "replayed":
        return { order: await getOrder(session, result.orderId), created: false };
      case "couponUsed":
        throw couponError("COUPON_ALREADY_USED");
      case "priceChanged":
      case "idTaken":
        // วนใหม่ด้วยราคาล่าสุดหรือเลขออเดอร์ใหม่
        break;
    }
  }
  throw new ApiError(500, "INTERNAL_SERVER_ERROR", "Could not create the order");
}

/* ---------- คำสั่งจากผู้ใช้ ---------- */

function statusChanged(order: StoredOrder): ApiError {
  return new ApiError(409, "ORDER_STATUS_CHANGED", "The order status has already changed", {
    // ส่งสถานะจริงกลับไป เพื่อให้หน้าจอที่อัปเดตล่วงหน้าไว้ย้อนกลับได้ถูก
    details: { order: toDetail(order) },
  });
}

async function changeByUser(
  session: Session,
  id: string,
  to: OrderStatus,
  check: (order: StoredOrder) => void,
): Promise<OrderDetail> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    // requireOrder เดินสถานะที่ครบกำหนดให้แล้ว เช่น หมดอายุ
    const order = await requireOrder(session, id);
    check(order);
    const next = transition(order, to, Date.now());
    const result = await getStore().updateOrder({
      order: next.order,
      expectedSeq: order.seq,
      events: [next.event],
      rejectIfDue: true,
    });
    if (result === "updated") return toDetail(next.order);
    // มีคนแก้ไปก่อน หรือเพิ่งครบกำหนดพอดี: อ่านใหม่แล้วตรวจอีกครั้ง
  }
  throw statusChanged(await requireOrder(session, id));
}

export async function cancelOrder(session: Session, id: string): Promise<OrderDetail> {
  return changeByUser(session, id, "CANCELLED", (order) => {
    if (!canCancel(order.status)) throw statusChanged(order);
  });
}

/** แทนการสแกน QR จริง เพราะโจทย์ไม่มี endpoint สำหรับจ่ายเงิน */
export async function simulatePayment(session: Session, id: string): Promise<OrderDetail> {
  return changeByUser(session, id, "PAID", (order) => {
    if (order.paymentMethod !== "PROMPTPAY") {
      throw new ApiError(409, "PAYMENT_METHOD_NOT_SUPPORTED", "Only PromptPay can be simulated");
    }
    if (!canTransition(order.status, "PAID")) throw statusChanged(order);
  });
}
