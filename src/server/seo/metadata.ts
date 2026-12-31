import type { Metadata } from "next";
import { defaultLocale, locales, type Locale } from "@/i18n/config";
import { localizePath } from "@/i18n/routing";

export const SITE_NAME = "NovaTop";

const openGraphLocales: Record<Locale, string> = { th: "th_TH", en: "en_US" };

/** hreflang ของทุกภาษา path ไม่รวม locale เช่น "/games/starfall-legends" */
export function languageAlternates(path: string, baseUrl = ""): Record<string, string> {
  return {
    ...Object.fromEntries(locales.map((locale) => [locale, `${baseUrl}${localizePath(path, locale)}`])),
    "x-default": `${baseUrl}${localizePath(path, defaultLocale)}`,
  };
}

interface PageMetadataInput {
  readonly locale: Locale;
  /** path ที่ไม่รวม locale และ query เพื่อให้ canonical ของหน้าที่กรองแล้วชี้มาที่หน้าหลัก */
  readonly path: string;
  readonly title: string;
  readonly description: string;
}

/** ต้องสร้างครบทุกครั้ง เพราะ Next แทนที่ openGraph และ alternates ของ layout ทั้งก้อน ไม่ได้รวมให้ */
export function pageMetadata({ locale, path, title, description }: PageMetadataInput): Metadata {
  const url = localizePath(path, locale);
  return {
    title,
    description,
    alternates: { canonical: url, languages: languageAlternates(path) },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      title,
      description,
      url,
      locale: openGraphLocales[locale],
      alternateLocale: locales.filter((item) => item !== locale).map((item) => openGraphLocales[item]),
    },
    twitter: { card: "summary_large_image", title, description },
  };
}
