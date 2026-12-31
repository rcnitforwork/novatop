"use client";

import clsx from "clsx";
import Link from "next/link";
import type { CSSProperties } from "react";
import { CopyButton } from "@/components/ui/copy-button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatBaht, formatDateTime } from "@/i18n/format";
import type { OrderSummary } from "@/lib/order";
import { canCancel } from "@/lib/state-machine";
import { useOrdersText } from "./orders-text";

/** ความสูงคงที่ ตารางจึงคำนวณตำแหน่งของทุกแถวได้โดยไม่ต้องวัด ถ้าแก้ต้องตรงกับ class ด้านล่าง */
export const TABLE_ROW_HEIGHT = 64;
export const CARD_HEIGHT = 204;
export const CARD_GAP = 12;

/** หัวตารางและทุกแถวใช้คอลัมน์ชุดเดียวกัน */
export const tableGridClass =
  "grid grid-cols-[15rem_7rem_minmax(0,1fr)_7rem_9.5rem_11rem_10.5rem] items-center gap-x-3 px-4";

export function orderHref(locale: string, id: string): string {
  return `/${locale}/orders/${id}`;
}

interface OrderRowProps {
  /** undefined คือยังไม่ได้โหลด */
  readonly order: OrderSummary | undefined;
  /** เริ่มจาก 0 */
  readonly index: number;
  readonly count: number;
  readonly style: CSSProperties;
  readonly onCancel: (order: OrderSummary) => void;
}

const linkClass = "font-medium text-brand-primary underline underline-offset-4";

/** ปุ่ม "โหลดแถวถัดไป" ย้าย focus มาที่ลิงก์นี้ */
export const ROW_LINK_ATTRIBUTE = "data-row-link";

function DetailsLink({ order, index }: { order: OrderSummary; index: number }) {
  const { locale } = useI18n();
  const { orders: t } = useOrdersText();
  return (
    <Link
      href={orderHref(locale, order.id)}
      prefetch={false}
      aria-label={fillTemplate(t.viewDetailsOf, { id: order.id })}
      {...{ [ROW_LINK_ATTRIBUTE]: index }}
      data-order-link={order.id}
      className={clsx(linkClass, "inline-flex min-h-6 items-center")}
    >
      {t.viewDetails}
    </Link>
  );
}

/** ลิงก์ของแถวที่รับ focus แทนปุ่มยกเลิก ซึ่งกดไม่ได้แล้วหลังยืนยัน */
export function focusOrderRow(id: string): void {
  document.querySelector<HTMLElement>(`[data-order-link="${id}"]`)?.focus();
}

function CancelButton({ order, onCancel }: Pick<OrderRowProps, "onCancel"> & { order: OrderSummary }) {
  const { orders: t } = useOrdersText();
  return (
    <button
      type="button"
      disabled={!canCancel(order.status)}
      aria-label={fillTemplate(t.cancel.actionOf, { id: order.id })}
      onClick={() => onCancel(order)}
      className="min-h-6 cursor-pointer font-medium text-status-failed-fg underline underline-offset-4 disabled:cursor-not-allowed disabled:text-muted disabled:no-underline"
    >
      {t.cancel.action}
    </button>
  );
}

function OrderIdCopy({ id }: { id: string }) {
  const { orders: t } = useOrdersText();
  return (
    <CopyButton
      value={id}
      label={fillTemplate(t.copyId, { id })}
      copied={t.copied}
      failed={t.copyFailed}
    />
  );
}

export function OrderTableRow({ order, index, style, onCancel }: OrderRowProps) {
  const { locale } = useI18n();
  const { orders: t, orderStatus } = useOrdersText();
  // แถวที่ 1 คือหัวตาราง
  const rowProps = { role: "row", "aria-rowindex": index + 2, style } as const;
  const rowClass = "absolute inset-x-0 top-0 h-16 border-t border-default text-small";

  if (!order) {
    return (
      <div {...rowProps} className={clsx(rowClass, "flex items-center px-4")}>
        <div role="cell" aria-colspan={7} className="w-full">
          <span className="sr-only">{t.loadingRow}</span>
          <Skeleton className="h-3.5 w-full" />
        </div>
      </div>
    );
  }
  return (
    <div {...rowProps} className={clsx(rowClass, tableGridClass)}>
      <div role="cell" className="flex items-center gap-1 whitespace-nowrap">
        <span className="font-mono text-[0.8125rem]">{order.id}</span>
        <OrderIdCopy id={order.id} />
      </div>
      <div role="cell" className="font-mono whitespace-nowrap">
        {order.playerIdMasked}
      </div>
      <div role="cell" className="min-w-0">
        <p className="truncate leading-relaxed font-semibold">{order.packageName}</p>
        <p className="truncate text-caption text-secondary">{order.gameName[locale]}</p>
      </div>
      <div role="cell" className="price text-right font-semibold">
        {formatBaht(order.total, locale)}
      </div>
      <div role="cell">
        <StatusBadge status={order.status} label={orderStatus[order.status]} />
      </div>
      <div role="cell" className="whitespace-nowrap">
        {formatDateTime(order.createdAt, locale)}
      </div>
      <div role="cell" className="flex items-center gap-4 whitespace-nowrap">
        <DetailsLink order={order} index={index} />
        <CancelButton order={order} onCancel={onCancel} />
      </div>
    </div>
  );
}

export function OrderCard({ order, index, count, style, onCancel }: OrderRowProps) {
  const { locale } = useI18n();
  const { orders: t, orderStatus } = useOrdersText();
  const itemProps = { role: "listitem", "aria-posinset": index + 1, "aria-setsize": count, style } as const;
  const cardClass = "absolute inset-x-0 top-0 h-51 rounded-lg border border-default bg-surface p-4 text-small";

  if (!order) {
    return (
      <div {...itemProps} className={cardClass}>
        <span className="sr-only">{t.loadingRow}</span>
        <Skeleton className="h-4 w-3/5" />
        <Skeleton className="mt-5 h-6 w-1/4" />
        <Skeleton className="mt-6 h-4 w-2/5" />
      </div>
    );
  }
  return (
    <div {...itemProps} className={cardClass}>
      <div className="-mt-2 flex items-center justify-between">
        <span className="truncate font-mono font-medium">{order.id}</span>
        <OrderIdCopy id={order.id} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <StatusBadge status={order.status} label={orderStatus[order.status]} />
        <span className="text-caption whitespace-nowrap text-secondary">{formatDateTime(order.createdAt, locale)}</span>
      </div>
      <p className="mt-2 truncate text-body leading-normal font-semibold">{order.packageName}</p>
      <div className="flex items-baseline justify-between gap-3">
        <p className="min-w-0 truncate text-secondary">
          <span className="font-mono">{order.playerIdMasked}</span> · {order.gameName[locale]}
        </p>
        <p className="price shrink-0 text-body font-semibold">{formatBaht(order.total, locale)}</p>
      </div>
      <div className="mt-2 flex items-center gap-6 border-t border-default pt-2">
        <DetailsLink order={order} index={index} />
        <CancelButton order={order} onCancel={onCancel} />
      </div>
    </div>
  );
}
