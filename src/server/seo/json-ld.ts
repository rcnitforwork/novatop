import type { Locale } from "@/i18n/config";
import { localizePath } from "@/i18n/routing";
import type { Game, GamePackage } from "@/lib/game";
import { SITE_NAME } from "./metadata";

export type JsonLdData = Readonly<Record<string, unknown>>;

/** escape < เพื่อไม่ให้ข้อความในข้อมูลปิดแท็ก script ได้ */
export function serializeJsonLd(data: JsonLdData): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export interface Crumb {
  readonly name: string;
  /** path บนเว็บนี้ */
  readonly href: string;
}

export function breadcrumbJsonLd(crumbs: readonly Crumb[], siteUrl: string): JsonLdData {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: crumbs.map((crumb, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: crumb.name,
      item: `${siteUrl}${crumb.href}`,
    })),
  };
}

/** สตางค์เป็นข้อความหน่วยบาท โดยไม่ผ่านทศนิยมแบบ floating-point */
function toPriceText(satang: number): string {
  const digits = String(satang).padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

interface ProductInput {
  readonly game: Pick<Game, "slug" | "name">;
  /** ราคาปัจจุบัน */
  readonly packages: readonly GamePackage[];
  readonly description: string;
  readonly locale: Locale;
  readonly siteUrl: string;
}

export function productJsonLd({ game, packages, description, locale, siteUrl }: ProductInput): JsonLdData {
  const url = `${siteUrl}${localizePath(`/games/${game.slug}`, locale)}`;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: game.name[locale],
    description,
    image: `${siteUrl}/games/${game.slug}.svg`,
    url,
    offers: packages.map((item) => ({
      "@type": "Offer",
      name: item.name,
      price: toPriceText(item.price),
      priceCurrency: "THB",
      availability: `https://schema.org/${item.soldOut ? "OutOfStock" : "InStock"}`,
      url,
      seller: { "@type": "Organization", name: SITE_NAME },
    })),
  };
}
