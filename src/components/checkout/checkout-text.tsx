"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Dictionary } from "@/i18n/dictionaries/th";

/** ข้อความที่ใช้เฉพาะหน้า Checkout แยกจาก I18nProvider เพื่อไม่ให้ทุกหน้าต้องโหลด */
export type CheckoutText = Pick<Dictionary, "checkout" | "paymentMethod" | "couponError" | "orderStatus">;

const CheckoutTextContext = createContext<CheckoutText | null>(null);

export function CheckoutTextProvider({ text, children }: { text: CheckoutText; children: ReactNode }) {
  return <CheckoutTextContext value={text}>{children}</CheckoutTextContext>;
}

export function useCheckoutText(): CheckoutText {
  const value = useContext(CheckoutTextContext);
  if (!value) throw new Error("useCheckoutText must be used inside CheckoutTextProvider");
  return value;
}
