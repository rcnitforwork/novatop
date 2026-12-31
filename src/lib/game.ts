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
