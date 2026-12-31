import { z } from "zod";
import { calculatePrice, paymentMethods, type PriceBreakdown } from "@/lib/pricing";
import type { Quote } from "@/lib/quote";
import { ApiError } from "../http";
import type { Session } from "../session";
import { signToken, verifyToken } from "../signing";
import { getStore } from "../store";
import { getPackageOffer, type PackageOffer } from "./catalog";

const QUOTE_TTL_MS = 5 * 60 * 1000;
const SINGLE_USE_COUPON = "ONEUSE";

/** " save10 " -> "SAVE10" และข้อความว่างคือไม่ใช้คูปอง */
const couponCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .max(32)
  .nullish()
  .transform((code) => code || null);

export const quoteRequestSchema = z.object({
  gameSlug: z.string().min(1).max(100),
  packageId: z.string().min(1).max(100),
  paymentMethod: z.enum(paymentMethods),
  couponCode: couponCodeSchema,
});
export type QuoteRequest = z.infer<typeof quoteRequestSchema>;

const satang = z.number().int().nonnegative();
const quoteTokenSchema = z.object({
  gameSlug: z.string(),
  packageId: z.string(),
  paymentMethod: z.enum(paymentMethods),
  couponCode: z.string().nullable(),
  price: z.object({
    subtotal: satang,
    discount: satang,
    afterDiscount: satang,
    fee: satang,
    total: satang,
    vatIncluded: satang,
  }),
});
export type QuoteToken = z.infer<typeof quoteTokenSchema>;

/** คูปองที่ store ต้องกันไม่ให้ผู้ใช้คนเดิมใช้ซ้ำ */
export function singleUseCouponOf(couponCode: string | null): string | null {
  return couponCode === SINGLE_USE_COUPON ? couponCode : null;
}

export function couponError(code: string): ApiError {
  return new ApiError(422, code, "Coupon cannot be used");
}

async function priceFor(
  request: QuoteRequest,
  offer: PackageOffer,
  session: Session | null,
): Promise<PriceBreakdown> {
  const singleUse = singleUseCouponOf(request.couponCode);
  const result = calculatePrice({
    subtotal: offer.gamePackage.price,
    paymentMethod: request.paymentMethod,
    couponCode: request.couponCode ?? undefined,
    // ยังไม่ Login จะยังไม่รู้ว่าเคยใช้หรือยัง แต่ store จะตรวจอีกครั้งตอนสร้างออเดอร์
    couponUsedByUser:
      singleUse !== null &&
      session !== null &&
      (await getStore().isCouponUsed(session.userId, singleUse)),
  });
  if (!result.ok) throw couponError(result.error);
  return result.breakdown;
}

export async function createQuote(
  request: QuoteRequest,
  session: Session | null,
  knownOffer?: PackageOffer,
): Promise<Quote> {
  const offer = knownOffer ?? (await getPackageOffer(request.gameSlug, request.packageId));
  const token: QuoteToken = {
    gameSlug: request.gameSlug,
    packageId: request.packageId,
    paymentMethod: request.paymentMethod,
    couponCode: request.couponCode,
    price: await priceFor(request, offer, session),
  };
  const expiresAt = Date.now() + QUOTE_TTL_MS;
  return {
    quoteId: signToken("quote", token, expiresAt),
    expiresAt: new Date(expiresAt).toISOString(),
    ...token,
  };
}

/** quoteId ที่หมดอายุยังอ่านได้ เพื่อให้เทียบราคาเก่ากับราคาใหม่ได้ */
export function readQuote(quoteId: string): { quote: QuoteToken; expired: boolean } {
  const result = verifyToken("quote", quoteId, quoteTokenSchema);
  if (!result.ok) throw new ApiError(422, "QUOTE_INVALID", "quoteId is invalid");
  return { quote: result.data, expired: result.expired };
}
