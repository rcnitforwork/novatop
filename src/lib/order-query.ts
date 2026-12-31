import { orderStatuses, type OrderStatus } from "./state-machine";

/** ตัวกรองของ Order Center ที่เก็บใน URL ห้ามมีข้อมูลส่วนตัว (อีเมล, Player ID) */

export const orderSortColumns = ["createdAt", "id", "total", "status", "package", "player"] as const;
export type OrderSortColumn = (typeof orderSortColumns)[number];

export interface OrderSort {
  readonly column: OrderSortColumn;
  readonly descending: boolean;
}

export interface OrderFilters {
  readonly q: string;
  readonly status: readonly OrderStatus[];
  /** วันที่ตามเวลาไทย "YYYY-MM-DD" รวมทั้งวันแรกและวันสุดท้าย */
  readonly from: string | null;
  readonly to: string | null;
  readonly sort: OrderSort;
}

export const defaultOrderSort: OrderSort = { column: "createdAt", descending: true };
export const emptyOrderFilters: OrderFilters = {
  q: "",
  status: [],
  from: null,
  to: null,
  sort: defaultOrderSort,
};

export type OrderSearch =
  | { readonly ok: true; readonly q: string }
  | {
      readonly ok: false;
      /** playerId คือตัวเลขล้วนที่อาจเป็น Player ID จึงห้ามนำไปใส่ URL หรือส่งให้ API */
      readonly reason: "playerId" | "format";
    };

/** บางส่วนของ Order ID ที่ค้นได้: ขึ้นต้นด้วย ORD- หรือเป็นท่อนตัวเลขข้างใน */
const SEARCH_PATTERN = /^(?:O|OR|ORD|ORD-\d{0,13}|ORD-\d{13}-\d{0,3}|\d{1,13}|\d{1,13}-\d{0,3})$/;

export function parseOrderSearch(input: string): OrderSearch {
  const q = input.replace(/\s/g, "").toUpperCase();
  if (q === "") return { ok: true, q };
  if (/^-*\d{6,12}-*$/.test(q)) return { ok: false, reason: "playerId" };
  return SEARCH_PATTERN.test(q) ? { ok: true, q } : { ok: false, reason: "format" };
}

/** รับเฉพาะวันที่ที่มีจริง และตัดปีที่ยังพิมพ์ไม่ครบ เช่น 0202 */
export function parseFilterDate(value: string | null): string | null {
  if (value === null || !/^2\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

/** สลับให้เองถ้าวันแรกอยู่หลังวันสุดท้าย เพราะ API ตอบ 422 */
export function orderDateRange(from: string | null, to: string | null): Pick<OrderFilters, "from" | "to"> {
  return from && to && from > to ? { from: to, to: from } : { from, to };
}

function parseSort(value: string | null): OrderSort {
  const descending = value?.startsWith("-") ?? false;
  const name = descending ? value?.slice(1) : value;
  const column = orderSortColumns.find((item) => item === name);
  return column ? { column, descending } : defaultOrderSort;
}

/** "total" คือน้อยไปมาก, "-total" คือมากไปน้อย */
export function sortParam({ column, descending }: OrderSort): string {
  return descending ? `-${column}` : column;
}

/** ค่าที่ไม่รู้จักหรือห้ามใช้จะถูกข้าม เพื่อให้ลิงก์ที่พิมพ์ผิดยังเปิดหน้าได้ */
export function parseOrderFilters(params: URLSearchParams): OrderFilters {
  const search = parseOrderSearch(params.get("q") ?? "");
  const selected = new Set(params.getAll("status"));
  return {
    q: search.ok ? search.q : "",
    status: orderStatuses.filter((status) => selected.has(status)),
    ...orderDateRange(parseFilterDate(params.get("from")), parseFilterDate(params.get("to"))),
    sort: parseSort(params.get("sort")),
  };
}

/** ใช้ได้ทั้ง URL ของหน้าและ query ของ GET /api/orders ลำดับคงที่และไม่ใส่ค่าเริ่มต้น */
export function toOrderParams({ q, status, from, to, sort }: OrderFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  for (const item of status) params.append("status", item);
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  if (sortParam(sort) !== sortParam(defaultOrderSort)) params.set("sort", sortParam(sort));
  return params;
}

/** กดหัวคอลัมน์เดิมคือกลับทิศ กดคอลัมน์ใหม่คือเริ่มจากทิศที่มักต้องการก่อน */
export function nextSort(current: OrderSort, column: OrderSortColumn): OrderSort {
  if (current.column === column) return { column, descending: !current.descending };
  return { column, descending: column === "createdAt" || column === "total" };
}

export function orderHref(locale: string, id: string): string {
  return `/${locale}/orders/${id}`;
}
