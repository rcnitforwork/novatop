import type { PaymentMethod, PriceBreakdown } from "./pricing";

/** ใบเสนอราคาจาก server หน้า Checkout ต้องแสดงตัวเลขจากที่นี่เท่านั้น */
export interface Quote {
  readonly quoteId: string;
  /** ISO 8601 UTC */
  readonly expiresAt: string;
  readonly gameSlug: string;
  readonly packageId: string;
  readonly paymentMethod: PaymentMethod;
  readonly couponCode: string | null;
  readonly price: PriceBreakdown;
}
