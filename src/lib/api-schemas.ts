import { z } from "zod";
import type { OrderDetail, OrderList, OrderSummary } from "./order";
import type { OrderStats } from "./order-stats";
import { paymentMethods, type PriceBreakdown } from "./pricing";
import type { Quote } from "./quote";
import { orderStatuses, type OrderEvent } from "./state-machine";

/** ตรวจข้อมูลที่ client ได้จาก API ก่อนนำไปแสดง */

const satang = z.number().int().nonnegative();
const localizedText = z.object({ th: z.string(), en: z.string() });

export const priceSchema: z.ZodType<PriceBreakdown> = z.object({
  subtotal: satang,
  discount: satang,
  afterDiscount: satang,
  fee: satang,
  total: satang,
  vatIncluded: satang,
});

export const quoteSchema: z.ZodType<Quote> = z.object({
  quoteId: z.string().min(1),
  expiresAt: z.iso.datetime(),
  gameSlug: z.string(),
  packageId: z.string(),
  paymentMethod: z.enum(paymentMethods),
  couponCode: z.string().nullable(),
  price: priceSchema,
});

const summaryFields = {
  id: z.string(),
  gameSlug: z.string(),
  gameName: localizedText,
  packageId: z.string(),
  packageName: z.string(),
  playerIdMasked: z.string(),
  nickname: z.string(),
  total: satang,
  status: z.enum(orderStatuses),
  seq: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
};

const orderSummarySchema: z.ZodType<OrderSummary> = z.object(summaryFields);

export const orderListSchema: z.ZodType<OrderList> = z.object({
  items: z.array(orderSummarySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  pageCount: z.number().int().nonnegative(),
});

export const orderStatsSchema: z.ZodType<OrderStats> = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  timeZone: z.literal("Asia/Bangkok"),
  days: z.array(z.object({ date: z.iso.date(), total: satang, count: z.number().int().nonnegative() })),
  completedTotal: satang,
  statuses: z.array(z.object({ status: z.enum(orderStatuses), count: z.number().int().nonnegative() })),
  orderCount: z.number().int().nonnegative(),
});

export const orderEventSchema: z.ZodType<OrderEvent> = z.object({
  orderId: z.string(),
  status: z.enum(orderStatuses),
  seq: z.number().int().nonnegative(),
  at: z.iso.datetime(),
  reason: z.string().optional(),
});

export const orderDetailSchema: z.ZodType<OrderDetail> = z.object({
  ...summaryFields,
  paymentMethod: z.enum(paymentMethods),
  couponCode: z.string().nullable(),
  price: priceSchema,
  history: z.array(
    z.object({
      from: z.enum(orderStatuses).nullable(),
      to: z.enum(orderStatuses),
      seq: z.number().int().nonnegative(),
      at: z.iso.datetime(),
      reason: z.string().optional(),
    }),
  ),
  paymentExpiresAt: z.iso.datetime().nullable(),
  topupCode: z.string().nullable(),
});

export const playerSchema = z.object({ nickname: z.string() });

/** details ของ 409 PRICE_CHANGED */
export const priceChangedSchema = z.object({
  oldPrice: priceSchema,
  newPrice: priceSchema,
  quote: quoteSchema,
});

/** details ของ 409 QUOTE_EXPIRED */
export const quoteExpiredSchema = z.object({ quote: quoteSchema });
