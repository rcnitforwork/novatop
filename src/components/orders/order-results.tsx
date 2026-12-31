"use client";

import { defaultRangeExtractor, useWindowVirtualizer } from "@tanstack/react-virtual";
import clsx from "clsx";
import { ArrowDown, ArrowUp, ArrowUpDown, RefreshCw, SearchX } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { buttonClass } from "@/components/ui/button";
import { ErrorState, RetryButton } from "@/components/ui/error-state";
import { StateCard } from "@/components/ui/state-card";
import { useMediaQuery } from "@/components/ui/use-media-query";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatNumber } from "@/i18n/format";
import { initialOrderListView, ORDER_PAGE_SIZE, orderAt, type OrderListStore } from "@/lib/order-list";
import type { OrderSummary } from "@/lib/order";
import { isSelected, selectionState, type OrderSelection } from "@/lib/order-selection";
import { nextSort, type OrderSort, type OrderSortColumn } from "@/lib/order-query";
import {
  CARD_GAP,
  CARD_HEIGHT,
  OrderCard,
  OrderTableRow,
  ROW_LINK_ATTRIBUTE,
  TABLE_ROW_HEIGHT,
  tableGridClass,
} from "./order-row";
import { useStatusNews } from "./use-status-news";
import { OrderListSkeleton } from "./order-skeleton";
import { SelectAllCheckbox } from "./select-checkbox";
import { useOrdersText } from "./orders-text";

/** ต้องตรงกับ --breakpoint-table ใน globals.css */
const TABLE_QUERY = "(min-width: 74rem)";
/** เลื่อนผ่านเร็วๆ ไม่ต้องโหลดทุกหน้าที่ผ่าน */
const SCROLL_SETTLE_MS = 120;
/** แถบส่งออกที่ติดขอบบน */
const TOP_BAR_SPACE = 60;
/** เผื่อที่ให้แถบล่างจอ แถวสุดท้ายที่รับ focus จะได้ไม่ถูกบัง */
const FOOTER_SPACE = 72;

const columns: readonly { readonly id: OrderSortColumn; readonly className?: string }[] = [
  { id: "id" },
  { id: "player" },
  { id: "package" },
  { id: "total", className: "justify-end" },
  { id: "status" },
  { id: "createdAt" },
];

interface OrderResultsProps {
  readonly store: OrderListStore;
  readonly sort: OrderSort;
  readonly onSort: (sort: OrderSort) => void;
  readonly onClearFilters: () => void;
  readonly selection: OrderSelection;
  readonly onSelect: (order: OrderSummary) => void;
  readonly onSelectAll: () => void;
  readonly onCancel: (order: OrderSummary) => void;
}

export function OrderResults({
  store,
  sort,
  onSort,
  onClearFilters,
  selection,
  onSelect,
  onSelectAll,
  onCancel,
}: OrderResultsProps) {
  const { locale, t: common } = useI18n();
  const { orders: t } = useOrdersText();
  const view = useSyncExternalStore(store.subscribe, store.getView, () => initialOrderListView);
  const isTable = useMediaQuery(TABLE_QUERY);
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollMargin, setScrollMargin] = useState(0);
  const [focusedRow, setFocusedRow] = useState<number | null>(null);
  /** แถวที่รอโหลดเสร็จแล้วจะย้าย focus ไป */
  const pendingFocus = useRef<number | null>(null);
  const count = view.total ?? 0;
  const hasRows = count > 0;

  const virtualizer = useWindowVirtualizer({
    count,
    estimateSize: () => (isTable ? TABLE_ROW_HEIGHT : CARD_HEIGHT),
    gap: isTable ? 0 : CARD_GAP,
    overscan: 6,
    scrollMargin,
    scrollPaddingStart: TOP_BAR_SPACE + (isTable ? 48 : 8),
    scrollPaddingEnd: FOOTER_SPACE,
    // แถวที่มี focus ต้องอยู่ใน DOM เสมอ ไม่อย่างนั้นเลื่อนจอแล้ว focus จะหลุด
    rangeExtractor: (range) => {
      const indexes = defaultRangeExtractor(range);
      if (focusedRow === null || focusedRow >= count || indexes.includes(focusedRow)) return indexes;
      return [...indexes, focusedRow].sort((a, b) => a - b);
    },
  });
  const items = virtualizer.getVirtualItems();
  const first = virtualizer.range?.startIndex ?? 0;
  const last = Math.min(virtualizer.range?.endIndex ?? 0, Math.max(0, count - 1));

  useEffect(() => virtualizer.measure(), [virtualizer, isTable]);

  // ความสูงด้านบนเปลี่ยนได้ เช่น ตัวกรองขึ้นบรรทัดใหม่
  useLayoutEffect(() => {
    if (!hasRows) return;
    const update = () => {
      if (listRef.current) setScrollMargin(Math.round(listRef.current.getBoundingClientRect().top + window.scrollY));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, [hasRows, isTable]);

  useEffect(() => {
    if (!hasRows) {
      store.ensure(0, 0);
      return;
    }
    const timer = setTimeout(() => store.ensure(first, last), SCROLL_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [store, hasRows, first, last]);

  useEffect(() => () => store.stop(), [store]);

  useEffect(() => {
    if (pendingFocus.current === null) return;
    const link = listRef.current?.querySelector<HTMLElement>(`[${ROW_LINK_ATTRIBUTE}="${pendingFocus.current}"]`);
    if (!link) return;
    pendingFocus.current = null;
    link.focus({ preventScroll: true });
  });

  const statusNews = useStatusNews(store, () => new Set(items.flatMap(({ index }) => orderAt(view, index)?.id ?? [])));

  const announcement = (
    <p role="status" className="sr-only">
      {view.total !== null && fillTemplate(t.found, { total: formatNumber(count, locale) })}
    </p>
  );
  if (view.total === null) {
    return view.error ? (
      <div className="mt-6">
        <ErrorState
          key={view.error.serial}
          kind={view.error.kind}
          code={view.error.code}
          retryAfterSeconds={view.error.retryAfterSeconds}
          onRetry={store.refresh}
        />
      </div>
    ) : (
      <OrderListSkeleton label={t.loading} />
    );
  }
  if (!hasRows) {
    return (
      <div className="mt-6">
        {announcement}
        <StateCard Icon={SearchX} tone="neutral" title={t.emptyTitle} body={t.emptyBody}>
          <button type="button" onClick={onClearFilters} className={buttonClass("primary")}>
            {common.catalog.clearFilters}
          </button>
        </StateCard>
      </div>
    );
  }

  const nextStart = (Math.floor(first / ORDER_PAGE_SIZE) + 1) * ORDER_PAGE_SIZE;
  const nextCount = Math.min(ORDER_PAGE_SIZE, count - nextStart);
  const cells = (index: number) => {
    const order = orderAt(view, index);
    return { order, selected: order !== undefined && isSelected(selection, order.id) };
  };
  const Row = isTable ? OrderTableRow : OrderCard;
  const rows = (
    <div
      ref={listRef}
      role={isTable ? "rowgroup" : "list"}
      aria-label={isTable ? undefined : t.table}
      // ไม่ให้แถบบนและล่างบังแถวที่รับ focus ด้วย Tab
      className="relative **:scroll-mt-32 **:scroll-mb-20"
      style={{ height: virtualizer.getTotalSize() }}
      onFocus={(event) => {
        const row = event.target.closest("[data-index]")?.getAttribute("data-index");
        if (row != null) setFocusedRow(Number(row));
      }}
      onBlur={() => setFocusedRow(null)}
    >
      {items.map(({ index, key, start }) => (
        <div key={key} data-index={index} role="presentation" className="contents">
          <Row
            {...cells(index)}
            index={index}
            count={count}
            onSelect={onSelect}
            onCancel={onCancel}
            style={{ transform: `translateY(${start - scrollMargin}px)` }}
          />
        </div>
      ))}
    </div>
  );

  return (
    <div className="mt-2" aria-busy={view.loading}>
      {announcement}
      <p role="status" className="sr-only">
        {statusNews}
      </p>
      {view.newOrders > 0 && (
        <button
          type="button"
          onClick={() => {
            store.refresh();
            window.scrollTo({ top: 0 });
          }}
          className={buttonClass("secondary", "sm", "mb-4 w-full")}
        >
          <RefreshCw aria-hidden className="size-4" />
          {fillTemplate(t.newOrders, { count: formatNumber(view.newOrders, locale) })}
        </button>
      )}
      {view.error && (
        <div
          key={view.error.serial}
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-status-failed-bg p-3 text-small text-status-failed-fg"
        >
          <p className="min-w-0">
            <span className="block font-semibold">{common.error[view.error.kind].title}</span>
            {t.staleTitle}
          </p>
          <RetryButton onRetry={store.refresh} waitSeconds={view.error.retryAfterSeconds} />
        </div>
      )}
      {isTable ? (
        <div
          role="table"
          aria-label={t.table}
          aria-rowcount={count + 1}
          className="rounded-lg border border-default bg-surface"
        >
          <div role="rowgroup" className="sticky top-0 z-10 [@media(min-height:30rem)]:top-15">
            <div
              role="row"
              aria-rowindex={1}
              className={clsx(tableGridClass, "h-12 rounded-t-[13px] bg-subtle text-small font-semibold text-secondary")}
            >
              <div role="columnheader">
                <SelectAllCheckbox state={selectionState(selection, count)} onToggle={onSelectAll} />
              </div>
              {columns.map(({ id, className }) => (
                <SortHeader key={id} column={id} sort={sort} onSort={onSort} className={className} />
              ))}
              <div role="columnheader">{t.column.actions}</div>
            </div>
          </div>
          {rows}
        </div>
      ) : (
        rows
      )}
      <div
        className={clsx(
          // ปุ่มอยู่กลางแถบ จึงไม่ทับปุ่มคัดลอกและลิงก์ของแถวที่อยู่ข้างหลัง
          "flex min-h-15 items-center gap-3 py-2 text-small md:grid md:grid-cols-[1fr_auto_1fr]",
          nextCount > 0 &&
            "sticky bottom-0 z-10 -mx-4 mt-3 border-t border-default bg-surface px-4 md:mx-0 md:rounded-t-lg md:border-x",
        )}
      >
        <p className="text-secondary">
          {fillTemplate(t.showing, {
            first: formatNumber(first + 1, locale),
            last: formatNumber(last + 1, locale),
            total: formatNumber(count, locale),
          })}
        </p>
        {nextCount > 0 && (
          <button
            type="button"
            onClick={() => {
              pendingFocus.current = nextStart;
              virtualizer.scrollToIndex(nextStart, { align: "start" });
            }}
            className={buttonClass("secondary", "sm", "mr-15 ml-auto shrink-0 px-2! md:mx-0 md:px-4!")}
          >
            {fillTemplate(t.loadNext, { count: formatNumber(nextCount, locale) })}
          </button>
        )}
      </div>
    </div>
  );
}

interface SortHeaderProps {
  readonly column: OrderSortColumn;
  readonly sort: OrderSort;
  readonly onSort: (sort: OrderSort) => void;
  readonly className?: string;
}

function SortHeader({ column, sort, onSort, className }: SortHeaderProps) {
  const { orders: t } = useOrdersText();
  const active = sort.column === column;
  const Icon = !active ? ArrowUpDown : sort.descending ? ArrowDown : ArrowUp;
  return (
    <div
      role="columnheader"
      aria-sort={!active ? "none" : sort.descending ? "descending" : "ascending"}
      className={clsx("flex", className)}
    >
      <button
        type="button"
        onClick={() => onSort(nextSort(sort, column))}
        className={clsx("flex min-h-11 cursor-pointer items-center gap-1 hover:text-primary", active && "text-primary")}
      >
        {t.column[column]}
        <Icon aria-hidden className={clsx("size-4 shrink-0", !active && "opacity-50")} />
      </button>
    </div>
  );
}
