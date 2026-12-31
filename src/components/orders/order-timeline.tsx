"use client";

import clsx from "clsx";
import { statusLooks } from "@/components/ui/status-badge";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatDateTime } from "@/i18n/format";
import type { OrderHistoryEntry } from "@/lib/order";
import { useOrdersText, type OrdersText } from "./orders-text";

type DetailText = OrdersText["orders"]["detail"];

function describe({ from, to }: OrderHistoryEntry): {
  readonly step: keyof DetailText["step"];
  readonly actor: keyof DetailText["actor"];
} {
  if (from === null) return { step: "created", actor: "you" };
  switch (to) {
    case "PAID":
      return { step: to, actor: "payment" };
    case "FAILED":
      return from === "PENDING_PAYMENT"
        ? { step: "paymentFailed", actor: "payment" }
        : { step: to, actor: "game" };
    case "COMPLETED":
      return { step: to, actor: "game" };
    case "CANCELLED":
      return { step: to, actor: "you" };
    default:
      return { step: to, actor: "system" };
  }
}

/** ใหม่ไปเก่า */
export function OrderTimeline({ history }: { history: readonly OrderHistoryEntry[] }) {
  const { locale } = useI18n();
  const { detail: t } = useOrdersText().orders;
  return (
    <ol reversed className="mt-4">
      {history.toReversed().map((entry, index) => {
        const { step, actor } = describe(entry);
        const { Icon, className } = statusLooks[entry.to];
        const isOldest = index === history.length - 1;
        return (
          <li key={entry.seq} className="relative flex gap-4 pb-6 last:pb-0">
            {!isOldest && <span aria-hidden className="absolute bottom-0 left-5 top-10 w-px bg-(--border-strong)" />}
            <span className={clsx("flex size-10 shrink-0 items-center justify-center rounded-full", className)}>
              <Icon aria-hidden className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="font-semibold">{t.step[step]}</p>
              <p className="text-small text-secondary">
                <time dateTime={entry.at}>{formatDateTime(entry.at, locale, { withSeconds: true })}</time> ·{" "}
                {fillTemplate(t.by, { actor: t.actor[actor] })}
              </p>
              <p className="text-caption wrap-anywhere text-secondary">
                <span className={entry.from ? "font-mono" : undefined}>{entry.from ?? t.newOrder}</span>
                <span aria-hidden> → </span>
                <span className="sr-only"> {t.changedTo} </span>
                <span className="font-mono">{entry.to}</span>
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
