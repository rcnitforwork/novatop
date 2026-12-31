/**
 * กฎราคาตามโจทย์ข้อ 3.1 เงินทุกค่าเป็นสตางค์ (จำนวนเต็ม)
 * ให้ server เป็นผู้เรียก ส่วนหน้า Checkout ต้องแสดงตัวเลขจาก Quote API เท่านั้น
 */

export const paymentMethods = ["PROMPTPAY", "CARD", "WALLET"] as const;
export type PaymentMethod = (typeof paymentMethods)[number];

export const couponErrorCodes = [
  "COUPON_NOT_FOUND",
  "COUPON_EXPIRED",
  "COUPON_ALREADY_USED",
  "COUPON_MIN_NOT_MET",
] as const;
export type CouponErrorCode = (typeof couponErrorCodes)[number];

export interface PriceBreakdown {
  subtotal: number;
  discount: number;
  afterDiscount: number;
  fee: number;
  total: number;
  /** VAT 7% ที่รวมอยู่ใน total แล้ว */
  vatIncluded: number;
}

export type PriceResult =
  | { ok: true; breakdown: PriceBreakdown }
  | { ok: false; error: CouponErrorCode };

export interface PriceInput {
  subtotal: number;
  paymentMethod: PaymentMethod;
  couponCode?: string;
  /** ผู้ใช้คนนี้เคยใช้คูปองนี้แล้วหรือยัง มีผลกับคูปองแบบใช้ได้ครั้งเดียว */
  couponUsedByUser?: boolean;
}

const WALLET_MIN_FEE = 500;

function assertAmount(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(
      `${name} must be a non-negative safe integer, received ${value}`,
    );
  }
}

/**
 * value × multiplier ÷ divisor ปัดแบบ half-up
 * ใช้ BigInt เพื่อไม่ให้ผลคูณระหว่างทางเกินช่วงที่ number เก็บได้แม่นยำ
 */
export function mulDivHalfUp(
  value: number,
  multiplier: number,
  divisor: number,
): number {
  assertAmount("value", value);
  assertAmount("multiplier", multiplier);
  assertAmount("divisor", divisor);
  if (divisor === 0) throw new RangeError("divisor must be greater than 0");

  const two = BigInt(2);
  const bigDivisor = BigInt(divisor);
  const result = Number(
    (BigInt(value) * BigInt(multiplier) * two + bigDivisor) /
      (bigDivisor * two),
  );
  assertAmount("result", result);
  return result;
}

interface Coupon {
  discount: (subtotal: number) => number;
  minSubtotal?: number;
  expired?: boolean;
  oncePerUser?: boolean;
}

// ใช้ Map เพื่อไม่ให้รหัสอย่าง "toString" ไปเจอ property ของ Object
const coupons = new Map<string, Coupon>([
  [
    "SAVE10",
    {
      // ปัดเศษก่อน แล้วค่อยใช้เพดาน
      discount: (subtotal) => Math.min(mulDivHalfUp(subtotal, 10, 100), 5000),
      minSubtotal: 10000,
    },
  ],
  ["FLAT30", { discount: () => 3000, minSubtotal: 20000 }],
  [
    "EXPIRED",
    {
      discount: (subtotal) => mulDivHalfUp(subtotal, 10, 100),
      expired: true,
    },
  ],
  ["ONEUSE", { discount: () => 2000, oncePerUser: true }],
]);

type DiscountResult =
  | { ok: true; discount: number }
  | { ok: false; error: CouponErrorCode };

function resolveDiscount(input: PriceInput): DiscountResult {
  if (input.couponCode === undefined) return { ok: true, discount: 0 };

  const coupon = coupons.get(input.couponCode);
  if (!coupon) return { ok: false, error: "COUPON_NOT_FOUND" };
  if (coupon.expired) return { ok: false, error: "COUPON_EXPIRED" };
  if (coupon.oncePerUser && input.couponUsedByUser) {
    return { ok: false, error: "COUPON_ALREADY_USED" };
  }
  if (input.subtotal < (coupon.minSubtotal ?? 0)) {
    return { ok: false, error: "COUPON_MIN_NOT_MET" };
  }

  // ลดได้ไม่เกินราคา ยอดหลังหักจึงไม่ติดลบ
  const discount = Math.min(coupon.discount(input.subtotal), input.subtotal);
  return { ok: true, discount };
}

function calculateFee(afterDiscount: number, method: PaymentMethod): number {
  switch (method) {
    case "PROMPTPAY":
      return 0;
    case "CARD":
      return mulDivHalfUp(afterDiscount, 25, 1000);
    case "WALLET":
      // โจทย์ไม่ได้ยกเว้นขั้นต่ำเมื่อยอดเป็น 0
      return Math.max(mulDivHalfUp(afterDiscount, 1, 100), WALLET_MIN_FEE);
  }
}

export function calculatePrice(input: PriceInput): PriceResult {
  const { subtotal, paymentMethod } = input;
  assertAmount("subtotal", subtotal);

  const resolved = resolveDiscount(input);
  if (!resolved.ok) return resolved;

  const { discount } = resolved;
  const afterDiscount = subtotal - discount;
  const fee = calculateFee(afterDiscount, paymentMethod);
  const total = afterDiscount + fee;
  assertAmount("total", total);
  const vatIncluded = mulDivHalfUp(total, 7, 107);

  return {
    ok: true,
    breakdown: { subtotal, discount, afterDiscount, fee, total, vatIncluded },
  };
}

/** "84.60" -> 8460 รับเป็นข้อความเพื่อไม่ให้ผ่าน float */
export function parseBahtToSatang(baht: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(baht);
  if (!match) throw new RangeError(`Invalid baht amount: "${baht}"`);

  const [, whole, fraction = ""] = match;
  const satang = Number(whole + fraction.padEnd(2, "0"));
  assertAmount("satang", satang);
  return satang;
}

/** "12345689" -> "12****89" ถ้ารูปแบบผิดจะปิดทั้งหมดแทนการเผยข้อมูลบางส่วน */
export function maskPlayerId(playerId: string): string {
  if (!/^\d{6,12}$/.test(playerId)) return "****";
  return `${playerId.slice(0, 2)}****${playerId.slice(-2)}`;
}

/** (2587965432159, 458) -> "ORD-2587965432159-458" */
export function formatOrderId(main: number, suffix: number): string {
  assertAmount("main", main);
  assertAmount("suffix", suffix);
  const mainDigits = String(main).padStart(13, "0");
  const suffixDigits = String(suffix).padStart(3, "0");
  if (mainDigits.length > 13 || suffixDigits.length > 3) {
    throw new RangeError("Order ID parts must fit in 13 and 3 digits");
  }
  return `ORD-${mainDigits}-${suffixDigits}`;
}
