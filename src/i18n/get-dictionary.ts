import { notFound } from "next/navigation";
import { locale as getLocale } from "next/root-params";
import { hasLocale, type Locale } from "./config";
import type { Dictionary } from "./dictionaries/th";

const loaders: Record<Locale, () => Promise<Dictionary>> = {
  th: () => import("./dictionaries/th").then((module) => module.th),
  en: () => import("./dictionaries/en").then((module) => module.en),
};

/**
 * ใช้ได้เฉพาะใน Server Component เพราะอ่าน locale จาก next/root-params
 * Client Component ให้รับข้อความที่ต้องใช้ผ่าน props
 */
export async function getDictionary(): Promise<Dictionary> {
  const locale = await getLocale();
  if (!hasLocale(locale)) notFound();
  return loaders[locale]();
}
