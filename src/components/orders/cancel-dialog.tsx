"use client";

import { Ban } from "lucide-react";
import { useId, useRef } from "react";
import { buttonClass } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatBaht } from "@/i18n/format";
import type { OrderSummary } from "@/lib/order";
import { canCancel } from "@/lib/state-machine";
import { useOrdersText } from "./orders-text";

interface CancelDialogProps {
  /** ออเดอร์ล่าสุดจาก SSE สถานะจึงเปลี่ยนระหว่างเปิดอยู่ได้ null คือปิด */
  readonly order: OrderSummary | null;
  readonly onConfirm: (orderId: string) => void;
  readonly onClose: () => void;
}

export function CancelDialog({ order, onConfirm, onClose }: CancelDialogProps) {
  const { locale } = useI18n();
  const { orders, orderStatus } = useOrdersText();
  const { cancel: t } = orders;
  const titleId = useId();
  const keepRef = useRef<HTMLButtonElement>(null);
  const allowed = order !== null && canCancel(order.status);

  return (
    <ModalDialog
      open={order !== null}
      onClose={onClose}
      labelledBy={titleId}
      initialFocus={keepRef}
      className="m-auto w-[calc(100vw-2rem)] max-w-110 rounded-xl"
    >
      {order && (
        <div className="p-5 md:p-6">
          <span
            aria-hidden
            className="flex size-11 items-center justify-center rounded-full bg-status-failed-bg text-status-failed-fg"
          >
            <Ban className="size-6" />
          </span>
          <h2 id={titleId} className="mt-3 text-h3 font-semibold">
            {t.title}
          </h2>
          <p className="mt-2 text-secondary">{t.body}</p>
          <div className="mt-4 rounded-md bg-subtle p-3 text-small">
            <p className="font-mono font-semibold wrap-anywhere">{order.id}</p>
            <p className="text-secondary">
              {order.packageName} · <span className="price">{formatBaht(order.total, locale)}</span>
            </p>
          </div>
          <p role="status" className="text-small font-medium text-status-failed-fg not-empty:mt-3">
            {!allowed && fillTemplate(t.noLonger, { status: orderStatus[order.status] })}
          </p>
          <div className="mt-4 space-y-3">
            <button
              type="button"
              disabled={!allowed}
              onClick={() => onConfirm(order.id)}
              className={buttonClass(
                "secondary",
                "md",
                "w-full border-status-failed-fg! bg-status-failed-bg! text-status-failed-fg! hover:underline disabled:opacity-50",
              )}
            >
              {t.confirm}
            </button>
            <button ref={keepRef} type="button" onClick={onClose} className={buttonClass("secondary", "md", "w-full")}>
              {t.keep}
            </button>
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
