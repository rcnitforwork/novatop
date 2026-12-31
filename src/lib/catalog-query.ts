import { categories, platforms, type Category, type Platform } from "./game";

/** ตัวกรองของหน้า Catalog ที่เก็บใน URL ใช้ร่วมกันทั้ง server และ client */

export const gameSorts = ["popular", "price", "name"] as const;
export type GameSort = (typeof gameSorts)[number];

export const MAX_QUERY_LENGTH = 100;

export interface CatalogFilters {
  readonly q: string;
  readonly platform: readonly Platform[];
  readonly category: readonly Category[];
  readonly sort: GameSort;
}

export const emptyFilters: CatalogFilters = { q: "", platform: [], category: [], sort: "popular" };

type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

function toList(value: string | string[] | undefined): string[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

/** คืนตามลำดับของ `allowed` เสมอ ตัวกรองชุดเดียวกันจึงได้ URL เดียวกัน */
function pickAllowed<T extends string>(value: string | string[] | undefined, allowed: readonly T[]): T[] {
  const selected = new Set(toList(value).map((item) => item.toUpperCase()));
  return allowed.filter((item) => selected.has(item));
}

/** ค่าที่ไม่รู้จักจะถูกข้าม เพราะลิงก์ที่พิมพ์ผิดควรยังเปิดหน้าได้ (ต่างจาก API ที่ตอบ 422) */
export function parseCatalogFilters(params: SearchParams): CatalogFilters {
  const sort = toList(params.sort)[0];
  return {
    q: (toList(params.q)[0] ?? "").trim().slice(0, MAX_QUERY_LENGTH),
    platform: pickAllowed(params.platform, platforms),
    category: pickAllowed(params.category, categories),
    sort: gameSorts.find((item) => item === sort) ?? "popular",
  };
}

/** ไม่ใส่ค่าเริ่มต้นใน URL หน้าแรกจึงเป็น /th เฉยๆ */
export function toCatalogParams({ q, platform, category, sort }: CatalogFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  for (const item of platform) params.append("platform", item.toLowerCase());
  for (const item of category) params.append("category", item.toLowerCase());
  if (sort !== "popular") params.set("sort", sort);
  return params;
}

export function catalogHref(locale: string, filters: CatalogFilters): string {
  const query = toCatalogParams(filters).toString();
  return `/${locale}${query ? `?${query}` : ""}`;
}

/** เพิ่มถ้ายังไม่มี เอาออกถ้ามีแล้ว โดยคงลำดับของ `order` */
export function toggle<T>(selected: readonly T[], item: T, order: readonly T[]): T[] {
  return order.filter((value) => (value === item) !== selected.includes(value));
}
