import type { Locale } from "@/i18n/config";

export const platforms = ["MOBILE", "PC", "CONSOLE"] as const;
export type Platform = (typeof platforms)[number];

export const categories = ["RPG", "MOBA", "FPS", "SANDBOX"] as const;
export type Category = (typeof categories)[number];

export type LocalizedText = Readonly<Record<Locale, string>>;

export interface GamePackage {
  readonly id: string;
  readonly name: string;
  /** สตางค์ */
  readonly price: number;
  readonly soldOut: boolean;
}

export interface Game {
  readonly slug: string;
  readonly name: LocalizedText;
  readonly tagline: LocalizedText;
  readonly category: Category;
  readonly platforms: readonly Platform[];
  /** ยิ่งมากยิ่งนิยม */
  readonly popularity: number;
  /** HTML ที่เชื่อถือไม่ได้ ต้อง sanitize ก่อนแสดงผลเสมอ */
  readonly descriptionHtml: LocalizedText;
  readonly packages: readonly GamePackage[];
}

/** การ์ดเกมในหน้า Catalog */
export interface GameSummary
  extends Pick<Game, "slug" | "name" | "tagline" | "category" | "platforms" | "popularity"> {
  /** ราคาต่ำสุดของแพ็กเกจที่ยังซื้อได้ (สตางค์) */
  readonly startingPrice: number;
}

export interface GameList {
  readonly items: readonly GameSummary[];
  /** จำนวนเกมทั้งหมดที่ตรงเงื่อนไข ไม่ใช่เฉพาะหน้านี้ */
  readonly total: number;
  /** null คือไม่มีหน้าถัดไป */
  readonly nextCursor: string | null;
}
