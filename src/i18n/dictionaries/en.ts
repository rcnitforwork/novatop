import type { Dictionary } from "./th";

export const en: Dictionary = {
  brand: "NovaTop",
  nav: {
    home: "Catalog",
    orders: "My orders",
    account: "My account",
    login: "Log in",
    logout: "Log out",
  },
  theme: {
    label: "Theme",
    light: "Light",
    dark: "Dark",
    system: "System",
  },
  language: {
    label: "Language",
    th: "ไทย",
    en: "English",
  },
  orderStatus: {
    PENDING_PAYMENT: "Pending payment",
    PAID: "Paid",
    PROCESSING: "Processing",
    COMPLETED: "Completed",
    FAILED: "Failed",
    EXPIRED: "Expired",
    CANCELLED: "Cancelled",
    REFUNDED: "Refunded",
  },
  paymentMethod: {
    PROMPTPAY: { name: "PromptPay", fee: "Scan a QR code, no fee" },
    CARD: { name: "Credit / debit card", fee: "2.5% fee" },
    WALLET: { name: "NovaTop Wallet", fee: "1% fee (minimum ฿5.00)" },
  },
  couponError: {
    COUPON_NOT_FOUND: "Coupon not found. Check the code and try again.",
    COUPON_EXPIRED: "This coupon has expired.",
    COUPON_ALREADY_USED: "You have already used this coupon.",
    COUPON_MIN_NOT_MET: "Your order is below this coupon's minimum.",
  },
};
