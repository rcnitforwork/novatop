"use client";

import clsx from "clsx";
import { Download, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatNumber } from "@/i18n/format";
import { orderListSchema } from "@/lib/api-schemas";
import type { OrderSummary } from "@/lib/order";
import { orderCsvFileName, orderCsvHeader, orderCsvRow } from "@/lib/order-csv";
import { collectOrders, EXPORT_LIMIT, EXPORT_PAGE_SIZE } from "@/lib/order-export";
import { selectedCount, selectionState, type OrderSelection } from "@/lib/order-selection";
import { getJson, RequestError } from "@/lib/request-error";
import { Notice, type NoticeContent } from "./notice";
import { useOrdersText } from "./orders-text";
import { SelectAllCheckbox } from "./select-checkbox";

/** สร้างไฟล์ทีละเท่านี้แล้วคืนจังหวะให้หน้าจอ */
const ROWS_PER_CHUNK = 500;
const REVOKE_AFTER_MS = 60_000;

const linkButtonClass =
  "min-h-6 cursor-pointer font-medium text-brand-primary underline underline-offset-4";

const nextTask = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function download(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // ลบทันทีไม่ได้ เพราะบางเบราว์เซอร์ยังอ่านไฟล์ไม่เสร็จ
  setTimeout(() => URL.revokeObjectURL(url), REVOKE_AFTER_MS);
}

type Progress =
  | { readonly step: "loading"; readonly loaded: number; readonly total: number }
  | { readonly step: "waiting"; readonly seconds: number };

interface ExportBarProps {
  readonly selection: OrderSelection;
  /** จำนวนที่ตรงกับตัวกรอง null คือยังไม่รู้ */
  readonly total: number | null;
  /** ตัวกรองและการเรียงในรูปแบบ query ของ API */
  readonly query: string;
  /** ข้อมูลล่าสุดของออเดอร์ที่โหลดอยู่ */
  readonly latest: (id: string) => OrderSummary | undefined;
  readonly onToggleAll: () => void;
  readonly onClear: () => void;
}

export function ExportBar({ selection, total, query, latest, onToggleAll, onClear }: ExportBarProps) {
  const { locale, t: common } = useI18n();
  const { orders, orderStatus } = useOrdersText();
  const { exportCsv: t } = orders;
  const [progress, setProgress] = useState<Progress | null>(null);
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const running = useRef<AbortController | null>(null);
  const exportRef = useRef<HTMLButtonElement>(null);

  // ออกจากหน้าหรือเปลี่ยนตัวกรองแล้วไม่ต้องดึงต่อ
  useEffect(
    () => () => {
      running.current?.abort();
      running.current = null;
      setProgress(null);
    },
    [],
  );

  const known = total ?? 0;
  const selected = selectedCount(selection, known);
  const count = Math.min(selected, EXPORT_LIMIT);
  const state = selectionState(selection, known);

  const collect = async (signal: AbortSignal): Promise<readonly OrderSummary[]> => {
    if (selection.mode === "some") return [...selection.orders.values()].map((order) => latest(order.id) ?? order);
    return collectOrders({
      load: async (page, pageSignal) => {
        const params = new URLSearchParams(query);
        params.set("page", String(page));
        params.set("limit", String(EXPORT_PAGE_SIZE));
        return orderListSchema.parse(
          await getJson(`/api/orders?${params}`, undefined, { signal: pageSignal, retries: 0 }),
        );
      },
      except: selection.except,
      signal,
      onProgress: (loaded, all) => setProgress({ step: "loading", loaded, total: all }),
      onWait: (seconds) => setProgress({ step: "waiting", seconds }),
    });
  };

  const start = async () => {
    if (running.current || count === 0) return;
    const controller = new AbortController();
    const { signal } = controller;
    running.current = controller;
    setNotice(null);
    setProgress({ step: "loading", loaded: 0, total: count });
    try {
      const rows = await collect(signal);
      const text = { columns: t.columns, status: orderStatus };
      const parts = [orderCsvHeader(text)];
      for (let index = 0; index < rows.length; index += ROWS_PER_CHUNK) {
        parts.push(
          rows
            .slice(index, index + ROWS_PER_CHUNK)
            .map((order) => orderCsvRow(order, text, locale))
            .join(""),
        );
        await nextTask();
        signal.throwIfAborted();
      }
      download(new Blob(parts, { type: "text/csv;charset=utf-8" }), orderCsvFileName(new Date()));
      setNotice({ tone: "success", message: fillTemplate(t.done, { count: formatNumber(rows.length, locale) }) });
    } catch (caught) {
      if (signal.aborted) return;
      const error = caught instanceof RequestError ? caught : new RequestError("server");
      const reason =
        error.apiCode === "UNAUTHENTICATED" ? orders.loginBody : common.error[error.kind].title;
      setNotice({ tone: "error", message: fillTemplate(t.failed, { reason }) });
    } finally {
      // หน้าอื่นที่ยังดึงค้างอยู่ต้องหยุดด้วยเมื่อหน้าหนึ่งล้มเหลว
      controller.abort();
      if (running.current === controller) finish();
    }
  };

  const finish = () => {
    running.current = null;
    setProgress(null);
  };

  const cancel = () => {
    running.current?.abort();
    finish();
    setNotice({ tone: "success", message: t.cancelled });
    exportRef.current?.focus();
  };

  if (total === 0) return null;
  let message = selected === 0 ? t.hint : fillTemplate(t.selected, { count: formatNumber(selected, locale) });
  if (progress?.step === "loading") {
    message = fillTemplate(t.progress, {
      loaded: formatNumber(progress.loaded, locale),
      total: formatNumber(progress.total, locale),
    });
  } else if (progress) {
    message = fillTemplate(t.waiting, { seconds: formatNumber(progress.seconds, locale) });
  }

  return (
    <>
      <div
        className={clsx(
          "mt-3 flex min-h-15 items-center justify-between gap-3 bg-canvas py-2 text-small",
          // เลือกแถวลึกๆ แล้วส่งออกได้โดยไม่ต้องเลื่อนกลับขึ้นไป แต่จอเตี้ยมากต้องเหลือที่ให้ตาราง
          "z-20 [@media(min-height:30rem)]:sticky [@media(min-height:30rem)]:top-0",
        )}
      >
        <div className="flex min-w-0 items-center gap-3">
          <SelectAllCheckbox state={state} disabled={known === 0} onToggle={onToggleAll} className="table:hidden" />
          <div className="flex min-w-0 flex-wrap items-center gap-x-3">
            <p className="font-medium">{message}</p>
            {progress ? (
              <button type="button" onClick={cancel} className={linkButtonClass}>
                {t.cancel}
              </button>
            ) : (
              selected > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClear();
                    exportRef.current?.focus();
                  }}
                  className={linkButtonClass}
                >
                  {t.clear}
                </button>
              )
            )}
            {selected > EXPORT_LIMIT && !progress && (
              <p className="basis-full text-caption text-secondary">
                {fillTemplate(t.limit, { count: formatNumber(EXPORT_LIMIT, locale) })}
              </p>
            )}
          </div>
        </div>
        <button
          ref={exportRef}
          type="button"
          // ใช้ aria-disabled เพราะ disabled จริงจะทำให้ focus หลุดระหว่างส่งออก
          aria-disabled={count === 0 || progress !== null}
          onClick={start}
          className={buttonClass(
            "secondary",
            "sm",
            "shrink-0 px-3.5! aria-disabled:cursor-not-allowed aria-disabled:border-default aria-disabled:bg-subtle aria-disabled:text-secondary",
          )}
        >
          {progress ? (
            <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
          ) : (
            <Download aria-hidden className="size-5" />
          )}
          {t.action}
          {count > 0 && ` (${formatNumber(count, locale)})`}
        </button>
        {/* อ่านเฉพาะตอนเริ่มและตอนต้องรอ ไม่อ่านทุกหน้าที่โหลดเสร็จ */}
        <p role="status" className="sr-only">
          {progress?.step === "waiting" ? message : progress ? t.started : ""}
        </p>
      </div>
      <Notice notice={notice} onDismiss={() => setNotice(null)} />
    </>
  );
}
