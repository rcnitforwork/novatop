"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Dictionary } from "@/i18n/dictionaries/th";

/** ข้อความของหน้าออเดอร์ แยกจาก I18nProvider เพื่อไม่ให้ทุกหน้าต้องโหลด */
export type OrdersText = Pick<Dictionary, "orders" | "orderStatus">;

const OrdersTextContext = createContext<OrdersText | null>(null);

export function OrdersTextProvider({ text, children }: { text: OrdersText; children: ReactNode }) {
  return <OrdersTextContext value={text}>{children}</OrdersTextContext>;
}

export function useOrdersText(): OrdersText {
  const value = useContext(OrdersTextContext);
  if (!value) throw new Error("useOrdersText must be used inside OrdersTextProvider");
  return value;
}
