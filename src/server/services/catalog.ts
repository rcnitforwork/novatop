import { z } from "zod";
import { defaultLocale, locales } from "@/i18n/config";
import { gameSorts, MAX_QUERY_LENGTH } from "@/lib/catalog-query";
import {
  categories,
  platforms,
  type Game,
  type GameList,
  type GamePackage,
  type GameSummary,
} from "@/lib/game";
import { mulDivHalfUp } from "@/lib/pricing";
import { ApiError } from "../http";
import { findSeedGame, seedGames } from "../seed/games";
import { getStore } from "../store";

const DEFAULT_LIMIT = 12;
const MAX_LIMIT = 50;

export const gameListQuerySchema = z.object({
  q: z.string().trim().max(MAX_QUERY_LENGTH).default(""),
  platform: z.array(z.string().toUpperCase().pipe(z.enum(platforms))).default([]),
  category: z.array(z.string().toUpperCase().pipe(z.enum(categories))).default([]),
  sort: z.enum(gameSorts).default("popular"),
  /** ใช้เลือกชื่อที่จะนำมาเรียง */
  locale: z.enum(locales).default(defaultLocale),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
});
export type GameListQuery = z.infer<typeof gameListQuerySchema>;

/** ขึ้นราคาทีละ 5% และปัดทุกครั้ง เหมือนกดขึ้นราคาจริงทีละรอบ */
export function applyPriceBumps(price: number, bumps: number): number {
  let result = price;
  for (let round = 0; round < bumps; round += 1) result = mulDivHalfUp(result, 105, 100);
  return result;
}

export function withCurrentPrices(game: Game, bumps: number): Game {
  if (bumps === 0) return game;
  return {
    ...game,
    packages: game.packages.map((item) => ({ ...item, price: applyPriceBumps(item.price, bumps) })),
  };
}

function toSummary(game: Game): GameSummary {
  const { slug, name, tagline, category, popularity } = game;
  const available = game.packages.filter((item) => !item.soldOut);
  const prices = (available.length > 0 ? available : game.packages).map((item) => item.price);
  return {
    slug,
    name,
    tagline,
    category,
    platforms: game.platforms,
    popularity,
    startingPrice: Math.min(...prices),
  };
}

function normalize(text: string): string {
  return text.normalize("NFC").toLowerCase();
}

function matches(game: GameSummary, query: GameListQuery): boolean {
  const text = [game.name.th, game.name.en, game.tagline.th, game.tagline.en].join("\n");
  return (
    normalize(text).includes(normalize(query.q)) &&
    (query.platform.length === 0 || query.platform.some((item) => game.platforms.includes(item))) &&
    (query.category.length === 0 || query.category.includes(game.category))
  );
}

function compare({ sort, locale }: GameListQuery): (a: GameSummary, b: GameSummary) => number {
  const collator = new Intl.Collator(locale);
  // จบด้วย slug เสมอ ลำดับจึงคงที่และ cursor ใช้ต่อได้ถูกตำแหน่ง
  const bySlug = (a: GameSummary, b: GameSummary) => (a.slug < b.slug ? -1 : 1);
  switch (sort) {
    case "popular":
      return (a, b) => b.popularity - a.popularity || bySlug(a, b);
    case "price":
      return (a, b) => a.startingPrice - b.startingPrice || bySlug(a, b);
    case "name":
      return (a, b) => collator.compare(a.name[locale], b.name[locale]) || bySlug(a, b);
  }
}

function encodeCursor(slug: string): string {
  return Buffer.from(slug).toString("base64url");
}

export async function listGames(query: GameListQuery): Promise<GameList> {
  return buildGameList(query, (await getStore().getSettings()).priceBumps);
}

export function buildGameList(query: GameListQuery, priceBumps: number): GameList {
  const games = seedGames
    .map((game) => toSummary(withCurrentPrices(game, priceBumps)))
    .filter((game) => matches(game, query))
    .sort(compare(query));

  let start = 0;
  if (query.cursor !== undefined) {
    const last = games.findIndex((game) => encodeCursor(game.slug) === query.cursor);
    if (last === -1) {
      throw new ApiError(422, "INVALID_CURSOR", "Cursor does not belong to this result");
    }
    start = last + 1;
  }
  const items = games.slice(start, start + query.limit);
  const lastItem = items.at(-1);
  const hasMore = start + items.length < games.length;
  return {
    items,
    total: games.length,
    nextCursor: hasMore && lastItem ? encodeCursor(lastItem.slug) : null,
  };
}

/** ราคาเป็นราคาปัจจุบัน ส่วน descriptionHtml ยังไม่ได้ sanitize */
export async function getGame(slug: string): Promise<Game | null> {
  const game = findSeedGame(slug);
  if (!game) return null;
  return withCurrentPrices(game, (await getStore().getSettings()).priceBumps);
}

export interface PackageOffer {
  readonly game: Game;
  readonly gamePackage: GamePackage;
  /** ส่งต่อให้ store ตรวจอีกครั้งตอนบันทึก ว่าราคายังไม่ขยับ */
  readonly priceBumps: number;
}

/** แพ็กเกจที่ซื้อได้ตอนนี้พร้อมราคาปัจจุบัน */
export async function getPackageOffer(slug: string, packageId: string): Promise<PackageOffer> {
  const { priceBumps } = await getStore().getSettings();
  const seedGame = findSeedGame(slug);
  const game = seedGame && withCurrentPrices(seedGame, priceBumps);
  const gamePackage = game?.packages.find((item) => item.id === packageId);
  if (!game || !gamePackage) {
    throw new ApiError(404, "PACKAGE_NOT_FOUND", "Game or package does not exist");
  }
  if (gamePackage.soldOut) {
    throw new ApiError(409, "PACKAGE_SOLD_OUT", "This package is sold out");
  }
  return { game, gamePackage, priceBumps };
}
