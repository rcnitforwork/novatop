"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { useI18n } from "@/i18n/client";
import { orderListSchema } from "@/lib/api-schemas";
import { createOrderList, initialOrderListView, ORDER_PAGE_SIZE, type OrderListStore } from "@/lib/order-list";
import { emptyOrderFilters, parseOrderFilters, toOrderParams, type OrderFilters } from "@/lib/order-query";
import { getJson } from "@/lib/request-error";
import { LoginRequired } from "./login-required";
import { OrderResults } from "./order-results";
import { OrderToolbar } from "./order-toolbar";

function createStore(query: string): OrderListStore {
  return createOrderList({
    load: async (page, signal) => {
      const params = new URLSearchParams(query);
      params.set("page", String(page));
      params.set("limit", String(ORDER_PAGE_SIZE));
      return orderListSchema.parse(await getJson(`/api/orders?${params}`, undefined, { signal }));
    },
    onStatusChange: () => {},
    onWarning: (warning) => console.warn("[order] Rejected status change", warning),
  });
}

/** เปลี่ยน URL โดยไม่ให้ server render หน้าใหม่ เพราะข้อมูลทั้งหมดโหลดจากเบราว์เซอร์ */
function writeUrl(filters: OrderFilters, mode: "push" | "replace"): void {
  const query = toOrderParams(filters).toString();
  const url = `${window.location.pathname}${query ? `?${query}` : ""}`;
  if (mode === "push") window.history.pushState(null, "", url);
  else window.history.replaceState(null, "", url);
}

export function OrderCenter() {
  const { locale } = useI18n();
  const searchParams = useSearchParams();
  const filters = parseOrderFilters(new URLSearchParams(searchParams));
  const query = toOrderParams(filters).toString();
  const store = useMemo(() => createStore(query), [query]);
  const { loginRequired } = useSyncExternalStore(store.subscribe, store.getView, () => initialOrderListView);

  // ลิงก์ที่มี Player ID หรืออีเมลใน q ต้องไม่ค้างอยู่ใน URL และประวัติ
  const hasRejectedSearch = (searchParams.get("q") ?? "") !== filters.q;
  useEffect(() => {
    if (hasRejectedSearch) writeUrl(parseOrderFilters(new URLSearchParams(window.location.search)), "replace");
  }, [hasRejectedSearch]);

  const change = (update: Partial<OrderFilters>, mode: "push" | "replace" = "push") => {
    // อ่านจาก URL ล่าสุด เพราะกดติดกันเร็วๆ หน้าจออาจยังไม่ render ค่าก่อนหน้า
    const current = parseOrderFilters(new URLSearchParams(window.location.search));
    writeUrl({ ...current, ...update }, mode);
  };

  if (loginRequired) return <LoginRequired />;
  return (
    <>
      <OrderToolbar filters={filters} onChange={change} />
      <OrderResults
        key={`${locale}?${query}`}
        store={store}
        sort={filters.sort}
        onSort={(sort) => change({ sort })}
        onClearFilters={() => change({ ...emptyOrderFilters, sort: filters.sort })}
      />
    </>
  );
}
