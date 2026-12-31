import type { Locale } from "@/i18n/config";
import type { CatalogFilters } from "@/lib/catalog-query";
import type { GameList } from "@/lib/game";
import { kindFromStatus, type ErrorKind } from "@/lib/request-error";
import { pickChaosError, toApiError } from "../http";
import { getStore } from "../store";
import { buildGameList, gameListQuerySchema } from "./catalog";

export type CatalogPageResult =
  | { readonly ok: true; readonly list: GameList }
  | {
      readonly ok: false;
      readonly kind: ErrorKind;
      readonly code: string;
      readonly retryAfterSeconds?: number;
    };

/**
 * หน้าแรกของรายการเกมสำหรับ Server Component เรียก service ตรงๆ จึงไม่มีการหน่วงเวลาของ mock API
 * แต่ยังอยู่ใน Chaos Mode เพื่อให้เห็นหน้าจอ error ได้จริง
 * คืน error เป็นค่า เพราะ Next ซ่อนรายละเอียดของ error ที่ throw จาก server ใน production
 */
export async function loadCatalogPage(
  filters: CatalogFilters,
  locale: Locale,
): Promise<CatalogPageResult> {
  try {
    const { chaos, priceBumps } = await getStore().getSettings();
    const chaosError = chaos ? pickChaosError(Math.random) : null;
    if (chaosError) throw chaosError;
    return { ok: true, list: buildGameList(gameListQuerySchema.parse({ ...filters, locale }), priceBumps) };
  } catch (error) {
    const { status, code, options } = toApiError(error);
    return {
      ok: false,
      kind: kindFromStatus(status),
      code: `${status} ${code}`,
      retryAfterSeconds: options.retryAfterSeconds,
    };
  }
}
