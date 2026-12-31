import { z } from "zod";
import { priceChangedSchema, quoteExpiredSchema, quoteSchema } from "./api-schemas";
import {
  couponErrorCodes,
  paymentMethods,
  type CouponErrorCode,
  type PriceBreakdown,
} from "./pricing";
import type { Quote } from "./quote";
import { RequestError } from "./request-error";

/** กฎของหน้า Checkout ไม่มี I/O ทุกฟังก์ชันคืนค่าใหม่โดยไม่แก้ค่าเดิม */

export const checkoutSteps = [1, 2, 3] as const;
export type CheckoutStep = (typeof checkoutSteps)[number];

const payloadSchema = z.object({
  gameSlug: z.string(),
  packageId: z.string(),
  playerId: z.string(),
  paymentMethod: z.enum(paymentMethods),
  couponCode: z.string().nullable(),
  quoteId: z.string(),
});
export type OrderPayload = z.infer<typeof payloadSchema>;

const attemptSchema = z.object({ idempotencyKey: z.string().min(1), payload: payloadSchema });
export type OrderAttempt = z.infer<typeof attemptSchema>;

export const checkoutDraftSchema = z.object({
  gameSlug: z.string(),
  packageId: z.string(),
  playerId: z.string(),
  /** null คือยังไม่ได้ยืนยัน playerId ปัจจุบัน */
  nickname: z.string().nullable(),
  paymentMethod: z.enum(paymentMethods),
  couponCode: z.string().nullable(),
  quote: quoteSchema.nullable(),
  /**
   * การกดชำระที่ส่งไปแล้วแต่ยังไม่รู้ผล
   * server ไม่ได้ผูก key กับ payload: key เดิมที่มีออเดอร์แล้วจะได้ออเดอร์เดิมเสมอ แม้ส่งข้อมูลใหม่
   * จึงเก็บ key คู่กับ payload และใช้ key ซ้ำเฉพาะตอนส่ง payload เดิมเท่านั้น
   */
  attempt: attemptSchema.nullable(),
});
export type CheckoutDraft = z.infer<typeof checkoutDraftSchema>;

export function createDraft(gameSlug: string, packageId: string): CheckoutDraft {
  return {
    gameSlug,
    packageId,
    playerId: "",
    nickname: null,
    paymentMethod: "PROMPTPAY",
    couponCode: null,
    quote: null,
    attempt: null,
  };
}

export function isValidPlayerId(playerId: string): boolean {
  return /^\d{6,12}$/.test(playerId);
}

type Edit = Partial<Omit<CheckoutDraft, "attempt" | "gameSlug" | "packageId">>;

/**
 * ระหว่างที่ยังไม่รู้ผลของการชำระจะแก้ไม่ได้ เพราะออเดอร์อาจถูกสร้างไปแล้ว
 * ถ้าปล่อยให้แก้แล้วส่งด้วย key ใหม่ จะได้สองออเดอร์
 */
export function editDraft(draft: CheckoutDraft, edit: Edit): CheckoutDraft {
  if (draft.attempt) return draft;
  const next = { ...draft, ...edit };
  // ชื่อในเกมเป็นของ ID เดิม
  if (next.playerId !== draft.playerId && edit.nickname === undefined) next.nickname = null;
  return next;
}

/** quote ตรงกับสิ่งที่เลือกอยู่หรือไม่ ไม่ได้ดูวันหมดอายุ เพราะ server เป็นผู้ตัดสินตอนสร้างออเดอร์ */
export function currentQuote(draft: CheckoutDraft): Quote | null {
  const { quote } = draft;
  return quote &&
    quote.gameSlug === draft.gameSlug &&
    quote.packageId === draft.packageId &&
    quote.paymentMethod === draft.paymentMethod &&
    quote.couponCode === draft.couponCode
    ? quote
    : null;
}

export function furthestStep(draft: CheckoutDraft): CheckoutStep {
  if (!isValidPlayerId(draft.playerId) || draft.nickname === null) return 1;
  return currentQuote(draft) ? 3 : 2;
}

/** ขั้นที่แสดงจริง: URL ข้ามขั้นที่ยังไม่ผ่านไม่ได้ และถ้ามีการชำระค้างอยู่ต้องรู้ผลก่อน */
export function resolveStep(draft: CheckoutDraft, requested: string | null): CheckoutStep {
  if (draft.attempt) return 3;
  const step = checkoutSteps.find((item) => String(item) === requested) ?? 1;
  const furthest = furthestStep(draft);
  return step < furthest ? step : furthest;
}

/** คืน null ถ้าข้อมูลยังไม่ครบ ถ้ามีการชำระค้างอยู่จะคืนของเดิมเพื่อส่งซ้ำด้วย key เดิม */
export function startAttempt(draft: CheckoutDraft, createKey: () => string): OrderAttempt | null {
  if (draft.attempt) return draft.attempt;
  const quote = currentQuote(draft);
  if (!quote || furthestStep(draft) !== 3) return null;
  const { gameSlug, packageId, playerId, paymentMethod, couponCode } = draft;
  return {
    idempotencyKey: createKey(),
    payload: { gameSlug, packageId, playerId, paymentMethod, couponCode, quoteId: quote.quoteId },
  };
}

export type SubmitFailure =
  /** ไม่รู้ว่าออเดอร์ถูกสร้างหรือยัง ต้องส่งซ้ำด้วย key เดิม */
  | { readonly type: "unknown"; readonly error: RequestError }
  | { readonly type: "loginRequired" }
  | {
      readonly type: "priceChanged";
      readonly oldPrice: PriceBreakdown;
      readonly newPrice: PriceBreakdown;
      /** ใช้ได้เมื่อผู้ใช้ยืนยันราคาใหม่แล้วเท่านั้น */
      readonly quote: Quote;
    }
  /** quote หมดอายุแต่ยอดเท่าเดิม ส่งใหม่ได้เลยโดยไม่ต้องถาม */
  | { readonly type: "quoteRenewed" }
  | { readonly type: "couponRejected"; readonly code: CouponErrorCode }
  | { readonly type: "playerRejected" }
  | { readonly type: "packageUnavailable" }
  /** ต้องขอราคาใหม่ในขั้นที่ 2 */
  | { readonly type: "quoteRejected" };

/**
 * แปลผลที่ไม่สำเร็จของ POST /api/orders
 * server หาออเดอร์จาก key ก่อนตรวจอย่างอื่น คำตอบ 4xx จึงแปลว่า key นี้ไม่มีออเดอร์แน่นอน และทิ้ง key ได้
 */
export function settleFailure(
  draft: CheckoutDraft,
  error: RequestError,
): { readonly draft: CheckoutDraft; readonly failure: SubmitFailure } {
  // 429 เกิดก่อนถึงขั้นหาออเดอร์จาก key จึงยังสรุปผลของครั้งก่อนหน้าไม่ได้
  if (error.kind !== "validation") return { draft, failure: { type: "unknown", error } };
  if (error.apiCode === "UNAUTHENTICATED") return { draft, failure: { type: "loginRequired" } };

  const released = { ...draft, attempt: null };
  const withoutQuote = { ...released, quote: null };

  const couponCode = couponErrorCodes.find((code) => code === error.apiCode);
  if (couponCode) {
    return {
      draft: { ...withoutQuote, couponCode: null },
      failure: { type: "couponRejected", code: couponCode },
    };
  }

  switch (error.apiCode) {
    case "PRICE_CHANGED": {
      const details = priceChangedSchema.safeParse(error.details);
      if (!details.success) break;
      return { draft: released, failure: { type: "priceChanged", ...details.data } };
    }
    case "QUOTE_EXPIRED": {
      const details = quoteExpiredSchema.safeParse(error.details);
      if (!details.success || !draft.quote) break;
      const { quote } = details.data;
      if (quote.price.total !== draft.quote.price.total) {
        return {
          draft: released,
          failure: { type: "priceChanged", oldPrice: draft.quote.price, newPrice: quote.price, quote },
        };
      }
      return { draft: { ...released, quote }, failure: { type: "quoteRenewed" } };
    }
    case "PLAYER_NOT_FOUND":
      return { draft: { ...released, nickname: null }, failure: { type: "playerRejected" } };
    case "PACKAGE_SOLD_OUT":
    case "PACKAGE_NOT_FOUND":
      return { draft: withoutQuote, failure: { type: "packageUnavailable" } };
  }
  return { draft: withoutQuote, failure: { type: "quoteRejected" } };
}
