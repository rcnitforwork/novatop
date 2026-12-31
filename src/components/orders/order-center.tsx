"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useI18n } from "@/i18n/client";
import { orderListSchema } from "@/lib/api-schemas";
import { cancelOrder } from "@/lib/cancel-order";
import { createOrderList, initialOrderListView, ORDER_PAGE_SIZE, orderById, type OrderListStore } from "@/lib/order-list";
import {
  defaultOrderSort,
  emptyOrderFilters,
  parseOrderFilters,
  toOrderParams,
  type OrderFilters,
} from "@/lib/order-query";
import { emptySelection, toggleAll, toggleOrder, type OrderSelection } from "@/lib/order-selection";
import { getJson } from "@/lib/request-error";
import { CancelDialog } from "./cancel-dialog";
import { ExportBar } from "./export-bar";
import { LoginRequired } from "./login-required";
import { OrderResults } from "./order-results";
import { focusOrderRow } from "./order-row";
import { OrderToolbar, type OrderFilterChange } from "./order-toolbar";
import { OrdersHeading } from "./orders-heading";
import { Notice } from "./notice";
import { StatsSection } from "./stats-section";
import { useCancelNotice } from "./use-cancel-notice";
import { useOrderStream } from "./use-order-stream";

function createStore(query: string): OrderListStore {
  return createOrderList({
    load: async (page, signal) => {
      const params = new URLSearchParams(query);
      params.set("page", String(page));
      params.set("limit", String(ORDER_PAGE_SIZE));
      return orderListSchema.parse(await getJson(`/api/orders?${params}`, undefined, { signal }));
    },
    cancel: cancelOrder,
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
  // เปลี่ยนการเรียงแล้วยังเลือกไว้เหมือนเดิม แต่เปลี่ยนตัวกรองแล้วเริ่มใหม่ เพราะ "ทั้งหมด" หมายถึงคนละชุดแล้ว
  const scope = toOrderParams({ ...filters, sort: defaultOrderSort }).toString();
  const query = toOrderParams(filters).toString();
  const store = useMemo(() => createStore(query), [query]);
  const view = useSyncExternalStore(store.subscribe, store.getView, () => initialOrderListView);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ scope: string; selection: OrderSelection } | null>(null);
  const selection = selected?.scope === scope ? selected.selection : emptySelection;
  const select = (next: OrderSelection) => setSelected({ scope, selection: next });
  const { notice, showResult, dismiss } = useCancelNotice();
  const connection = useOrderStream({
    enabled: !view.loginRequired,
    onEvent: store.receive,
    onResync: store.refresh,
  });

  // ลิงก์ที่มี Player ID หรืออีเมลใน q ต้องไม่ค้างอยู่ใน URL และประวัติ
  const hasRejectedSearch = (searchParams.get("q") ?? "") !== filters.q;
  useEffect(() => {
    if (hasRejectedSearch) writeUrl(parseOrderFilters(new URLSearchParams(window.location.search)), "replace");
  }, [hasRejectedSearch]);

  const change = (update: OrderFilterChange, mode: "push" | "replace" = "push") => {
    // อ่านจาก URL ล่าสุด เพราะกดติดกันเร็วๆ หน้าจออาจยังไม่ render ค่าก่อนหน้า
    const current = parseOrderFilters(new URLSearchParams(window.location.search));
    writeUrl({ ...current, ...(typeof update === "function" ? update(current) : update) }, mode);
  };

  const confirmCancel = async (id: string) => {
    dismiss();
    const pending = store.cancel(id);
    // ปิด dialog ให้เสร็จก่อน ไม่อย่างนั้นเบราว์เซอร์จะคืน focus ไปที่ปุ่มยกเลิกซึ่งกดไม่ได้แล้ว
    flushSync(() => setCancelId(null));
    focusOrderRow(id);
    const result = await pending;
    if (result) showResult(id, result);
  };

  if (view.loginRequired) {
    return (
      <>
        <OrdersHeading />
        <LoginRequired />
      </>
    );
  }
  return (
    <>
      <OrdersHeading connection={connection} />
      <StatsSection />
      <OrderToolbar filters={filters} onChange={change} />
      <ExportBar
        key={scope}
        selection={selection}
        total={view.total}
        query={query}
        latest={(id) => orderById(view, id)}
        onToggleAll={() => select(toggleAll(selection, view.total ?? 0))}
        onClear={() => select(emptySelection)}
      />
      <OrderResults
        key={`${locale}?${query}`}
        store={store}
        sort={filters.sort}
        onSort={(sort) => change({ sort })}
        onClearFilters={() => change({ ...emptyOrderFilters, sort: filters.sort })}
        selection={selection}
        onSelect={(order) => select(toggleOrder(selection, order))}
        onSelectAll={() => select(toggleAll(selection, view.total ?? 0))}
        onCancel={({ id }) => setCancelId(id)}
      />
      <CancelDialog
        order={cancelId === null ? null : (orderById(view, cancelId) ?? null)}
        onConfirm={confirmCancel}
        onClose={() => setCancelId(null)}
      />
      <Notice notice={notice} onDismiss={dismiss} />
    </>
  );
}
