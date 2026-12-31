import { notFound } from "next/navigation";
import { locale as getRootLocale } from "next/root-params";
import { hasLocale, type Locale } from "./config";
import type { Dictionary } from "./dictionaries/th";

const loaders: Record<Locale, () => Promise<Dictionary>> = {
  th: () => import("./dictionaries/th").then((module) => module.th),
  en: () => import("./dictionaries/en").then((module) => module.en),
};

/** ภาษาของหน้านี้จาก URL ใช้ได้เฉพาะใน Server Component เพราะอ่านจาก next/root-params */
export async function getLocale(): Promise<Locale> {
  const locale = await getRootLocale();
  if (!hasLocale(locale)) notFound();
  return locale;
}

/** Client Component ให้ใช้ useI18n() แทน */
export async function getDictionary(): Promise<Dictionary> {
  return loadDictionary(await getLocale());
}

/** ใช้ในที่ที่ next/root-params ใช้ไม่ได้ เช่น opengraph-image */
export function loadDictionary(locale: Locale): Promise<Dictionary> {
  return loaders[locale]();
}
