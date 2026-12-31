import type { Locale } from "@/i18n/config";
import type { CatalogFilters } from "@/lib/catalog-query";
import type { GameList, GamePackage } from "@/lib/game";
import type { CheckoutSelection } from "@/lib/checkout-item";
import { kindFromStatus, type ErrorKind } from "@/lib/request-error";
import { pickChaosError, toApiError } from "../http";
import { findSeedGame } from "../seed/games";
import { getStore } from "../store";
import { buildGameList, gameListQuerySchema, withCurrentPrices } from "./catalog";

export interface PageError {
  readonly kind: ErrorKind;
  /** เช่น "429 RATE_LIMITED" */
  readonly code: string;
  readonly retryAfterSeconds?: number;
}

export type PageResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: PageError };

/**
 * ข้อมูลที่ขึ้นกับราคาปัจจุบันสำหรับ Server Component เรียก service ตรงๆ จึงไม่มีการหน่วงเวลาของ mock API
 * แต่ยังอยู่ใน Chaos Mode เพื่อให้เห็นหน้าจอ error ได้จริง
 * คืน error เป็นค่า เพราะ Next ซ่อนรายละเอียดของ error ที่ throw จาก server ใน production
 */
async function loadWithPrices<T>(build: (priceBumps: number) => T): Promise<PageResult<T>> {
  try {
    const { chaos, priceBumps } = await getStore().getSettings();
    const chaosError = chaos ? pickChaosError(Math.random) : null;
    if (chaosError) throw chaosError;
    return { ok: true, data: build(priceBumps) };
  } catch (error) {
    const { status, code, options } = toApiError(error);
    return {
      ok: false,
      error: {
        kind: kindFromStatus(status),
        code: `${status} ${code}`,
        retryAfterSeconds: options.retryAfterSeconds,
      },
    };
  }
}

export function loadCatalogPage(filters: CatalogFilters, locale: Locale): Promise<PageResult<GameList>> {
  return loadWithPrices((priceBumps) =>
    buildGameList(gameListQuerySchema.parse({ ...filters, locale }), priceBumps),
  );
}

export function loadGamePackages(slug: string): Promise<PageResult<readonly GamePackage[]>> {
  return loadWithPrices((priceBumps) => {
    const game = findSeedGame(slug);
    return game ? withCurrentPrices(game, priceBumps).packages : [];
  });
}

/** ค่าจาก URL อาจไม่มี ผิด หรือส่งมาหลายค่า ทั้งหมดถือว่าไม่ได้เลือกแพ็กเกจ */
export function loadCheckoutSelection(
  slug: unknown,
  packageId: unknown,
  locale: Locale,
): Promise<PageResult<CheckoutSelection>> {
  return loadWithPrices((priceBumps) => {
    const seedGame = typeof slug === "string" ? findSeedGame(slug) : undefined;
    const game = seedGame && withCurrentPrices(seedGame, priceBumps);
    const gamePackage = game?.packages.find((item) => item.id === packageId);
    if (!game || !gamePackage) return { type: "missing" };
    if (gamePackage.soldOut) return { type: "soldOut", gameSlug: game.slug };
    return {
      type: "available",
      item: {
        gameSlug: game.slug,
        gameName: game.name[locale],
        packageId: gamePackage.id,
        packageName: gamePackage.name,
        price: gamePackage.price,
      },
    };
  });
}
