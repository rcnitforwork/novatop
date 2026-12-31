"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { Locale } from "./config";
import type { Dictionary } from "./dictionaries/th";

/** เฉพาะหมวดที่ Client Component ใช้ ส่วนที่เหลืออยู่ฝั่ง server เพื่อไม่ให้ HTML ใหญ่เกินจำเป็น */
export type ClientDictionary = Pick<
  Dictionary,
  "nav" | "common" | "theme" | "language" | "platform" | "category" | "catalog" | "game" | "error"
>;

interface I18n {
  readonly locale: Locale;
  readonly t: ClientDictionary;
}

const I18nContext = createContext<I18n | null>(null);

export function I18nProvider({ locale, t, children }: I18n & { children: ReactNode }) {
  return <I18nContext value={{ locale, t }}>{children}</I18nContext>;
}

export function useI18n(): I18n {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
