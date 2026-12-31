"use client";

import clsx from "clsx";
import { Calendar, ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { startTransition, useEffect, useId, useOptimistic, useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { Dropdown } from "@/components/ui/dropdown";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { StatusBadge } from "@/components/ui/status-badge";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatDate, formatNumber } from "@/i18n/format";
import { toggle } from "@/lib/catalog-query";
import {
  emptyOrderFilters,
  orderDateRange,
  orderSortColumns,
  parseFilterDate,
  sortParam,
  type OrderFilters,
} from "@/lib/order-query";
import { orderStatuses, type OrderStatus } from "@/lib/state-machine";
import { OrderSearch } from "./order-search";
import { useOrdersText } from "./orders-text";

/** แบบฟังก์ชันจะได้ค่าล่าสุดจาก URL ใช้เมื่อค่าใหม่ขึ้นกับค่าเดิม */
export type OrderFilterChange = Partial<OrderFilters> | ((current: OrderFilters) => Partial<OrderFilters>);

interface OrderToolbarProps {
  readonly filters: OrderFilters;
  readonly onChange: (change: OrderFilterChange, mode?: "push" | "replace") => void;
}

const selectBoxClass =
  "flex h-12 w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-strong bg-surface px-3.5 hover:border-focus aria-expanded:border-focus";

export function OrderToolbar({ filters, onChange }: OrderToolbarProps) {
  const { locale, t } = useI18n();
  const { orders, orderStatus } = useOrdersText();
  const { filter } = orders;
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetTitleId = useId();
  const { from, to, q } = filters;
  // ช่องติ๊กต้องเปลี่ยนทันทีที่กด บนเครื่องช้าค่าจาก URL จะตามมาทีหลัง
  const [status, setStatus] = useOptimistic(filters.status);

  const toggleStatus = (item: OrderStatus) =>
    startTransition(() => {
      setStatus((current) => toggle(current, item, orderStatuses));
      onChange((current) => ({ status: toggle(current.status, item, orderStatuses) }));
    });

  const clear = () => onChange({ ...emptyOrderFilters, sort: filters.sort });
  const dateRange = describeRange(from, to, filter);
  const count = status.length + (dateRange ? 1 : 0);

  const statusOptions = (
    <StatusOptions selected={status} onToggle={toggleStatus} />
  );
  const dateFields = <DateFields from={from} to={to} onChange={onChange} />;

  const active = [
    ...(q ? [{ name: q, change: { q: "" } }] : []),
    ...status.map((item) => ({
      name: orderStatus[item],
      change: { status: status.filter((value) => value !== item) },
    })),
    ...(dateRange ? [{ name: dateRange, change: { from: null, to: null } }] : []),
  ];

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-start">
        <OrderSearch value={q} onSearch={(next, continued) => onChange({ q: next }, continued ? "replace" : "push")} />
        <div className="hidden gap-3 md:flex md:max-table:w-full">
          <div className="w-50">
            <Dropdown
              triggerClassName={selectBoxClass}
              trigger={
                <>
                  <span className="truncate">
                    {status.length === 0
                      ? filter.allStatuses
                      : `${filter.status} (${formatNumber(status.length, locale)})`}
                  </span>
                  <ChevronDown aria-hidden className="size-5 shrink-0" />
                </>
              }
            >
              {() => statusOptions}
            </Dropdown>
          </div>
          <div className="w-65">
            <Dropdown
              triggerClassName={selectBoxClass}
              trigger={
                <>
                  <span className="truncate">{dateRange ?? filter.allDates}</span>
                  <Calendar aria-hidden className="size-5 shrink-0" />
                </>
              }
            >
              {() => <div className="w-61 p-2">{dateFields}</div>}
            </Dropdown>
          </div>
          <SortSelect filters={filters} onChange={onChange} className="table:hidden" />
        </div>
        <div className="flex gap-2 md:hidden">
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setSheetOpen(true)}
            className={buttonClass("secondary", "md", "shrink-0 px-3.5!")}
          >
            <SlidersHorizontal aria-hidden className="size-5" />
            {t.catalog.filters}
            {count > 0 && ` (${formatNumber(count, locale)})`}
          </button>
          <SortSelect filters={filters} onChange={onChange} />
        </div>
      </div>

      {active.length > 0 && (
        <div role="group" aria-label={t.catalog.activeFilters} className="flex flex-wrap items-center gap-2">
          {active.map(({ name, change }) => (
            <button
              key={name}
              type="button"
              aria-label={fillTemplate(t.catalog.removeFilter, { name })}
              onClick={() => onChange(change)}
              className="flex min-h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-full bg-brand-primary-subtle px-3 text-small font-medium text-brand-primary"
            >
              <span className="truncate">{name}</span>
              <X aria-hidden className="size-4 shrink-0" />
            </button>
          ))}
          <button
            type="button"
            onClick={clear}
            className="min-h-8 cursor-pointer px-2 text-small font-medium text-brand-primary underline underline-offset-4"
          >
            {t.catalog.clearFilters}
          </button>
        </div>
      )}

      <ModalDialog
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        labelledBy={sheetTitleId}
        className="mt-auto max-h-[90dvh] w-screen max-w-none rounded-t-xl md:hidden"
      >
        <div className="flex flex-col gap-4 p-4">
          <div className="flex items-center justify-between">
            <h2 id={sheetTitleId} className="text-h3 font-semibold">
              {t.catalog.filters}
            </h2>
            <button
              type="button"
              aria-label={t.common.close}
              onClick={() => setSheetOpen(false)}
              className="flex size-11 cursor-pointer items-center justify-center rounded-md hover:bg-subtle"
            >
              <X aria-hidden className="size-6" />
            </button>
          </div>
          <div className="rounded-md border border-strong p-1">{statusOptions}</div>
          {dateFields}
          <div className="grid grid-cols-2 gap-3 pb-2">
            <button type="button" onClick={clear} className={buttonClass("secondary", "md", "px-2!")}>
              {t.catalog.clearFilters}
            </button>
            <button type="button" onClick={() => setSheetOpen(false)} className={buttonClass("primary", "md", "px-2!")}>
              {t.catalog.viewResults}
            </button>
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}

function describeRange(
  from: string | null,
  to: string | null,
  text: { readonly since: string; readonly until: string },
): string | null {
  if (from && to) return from === to ? formatDate(from) : `${formatDate(from)} – ${formatDate(to)}`;
  if (from) return fillTemplate(text.since, { date: formatDate(from) });
  return to ? fillTemplate(text.until, { date: formatDate(to) }) : null;
}

function StatusOptions({
  selected,
  onToggle,
}: {
  selected: readonly OrderStatus[];
  onToggle: (status: OrderStatus) => void;
}) {
  const { orders, orderStatus } = useOrdersText();
  return (
    <fieldset>
      <legend className="sr-only">{orders.filter.statusHint}</legend>
      {orderStatuses.map((status) => (
        <label key={status} className="flex h-11 cursor-pointer items-center gap-3 rounded-sm px-2 hover:bg-subtle">
          <input
            type="checkbox"
            checked={selected.includes(status)}
            onChange={() => onToggle(status)}
            className="size-5 shrink-0 cursor-pointer accent-brand-primary"
          />
          <StatusBadge status={status} label={orderStatus[status]} />
        </label>
      ))}
    </fieldset>
  );
}

function DateFields({ from, to, onChange }: Pick<OrderFilters, "from" | "to"> & Pick<OrderToolbarProps, "onChange">) {
  const { filter } = useOrdersText().orders;
  return (
    <fieldset>
      <legend className="sr-only">{filter.dateHint}</legend>
      <div className="grid grid-cols-1 gap-3 min-[360px]:max-md:grid-cols-2">
        <DateField label={filter.from} value={from} onChange={(date) => onChange(orderDateRange(date, to))} />
        <DateField label={filter.to} value={to} onChange={(date) => onChange(orderDateRange(from, date))} />
      </div>
      <p className="mt-2 text-caption text-secondary">{filter.dateHint}</p>
    </fieldset>
  );
}

/** uncontrolled เพราะระหว่างพิมพ์ทีละส่วน เบราว์เซอร์ให้ค่าว่างหรือปีที่ยังไม่ครบ */
function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string | null;
  onChange: (date: string | null) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current && ref.current !== document.activeElement) ref.current.value = value ?? "";
  }, [value]);

  return (
    <label className="block min-w-0 text-small">
      <span className="font-medium">{label}</span>
      <input
        ref={ref}
        type="date"
        defaultValue={value ?? ""}
        min="2000-01-01"
        max="2999-12-31"
        onChange={(event) => {
          const date = parseFilterDate(event.target.value);
          if (date && date !== value) onChange(date);
        }}
        onBlur={(event) => {
          // ลบวันที่ออกจริง ไม่ใช่แค่พิมพ์ค้างอยู่
          if (event.target.value === "" && !event.target.validity.badInput) {
            if (value !== null) onChange(null);
          } else {
            event.target.value = value ?? "";
          }
        }}
        className="mt-1 h-12 w-full min-w-0 rounded-md border border-strong bg-surface px-3 text-body hover:border-focus"
      />
    </label>
  );
}

/** การ์ดบนจอเล็กไม่มีหัวคอลัมน์ให้กดเรียง */
export function SortSelect({ filters, onChange, className }: OrderToolbarProps & { className?: string }) {
  const { t } = useI18n();
  const { orders } = useOrdersText();
  return (
    <label
      className={clsx(
        "relative flex h-12 min-w-0 flex-1 items-center rounded-md border border-strong bg-surface focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring-focus hover:border-focus",
        className,
      )}
    >
      <span className="sr-only">{t.catalog.sortBy}</span>
      <select
        value={sortParam(filters.sort)}
        onChange={(event) => {
          const { value } = event.target;
          const descending = value.startsWith("-");
          const column = orderSortColumns.find((item) => item === (descending ? value.slice(1) : value));
          if (column) onChange({ sort: { column, descending } });
        }}
        className="h-full w-full min-w-0 cursor-pointer appearance-none truncate rounded-md bg-transparent pl-3.5 pr-10 outline-none *:bg-surface-elevated"
      >
        {orderSortColumns.flatMap((column) =>
          [true, false].map((descending) => (
            <option key={`${column}${descending}`} value={sortParam({ column, descending })}>
              {orders.sort[column][descending ? "descending" : "ascending"]}
            </option>
          )),
        )}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute right-3.5 size-5" />
    </label>
  );
}
