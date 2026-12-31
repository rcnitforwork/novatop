"use client";

import { useEffect, useState } from "react";
import { cardClass } from "@/components/checkout/layout";
import { RetryButton } from "@/components/ui/error-state";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatBaht, formatDate, formatNumber } from "@/i18n/format";
import { orderStatsSchema } from "@/lib/api-schemas";
import type { OrderStats } from "@/lib/order-stats";
import { getJson, RequestError } from "@/lib/request-error";
import { DailyChart } from "./daily-chart";
import { useOrdersText } from "./orders-text";
import { StatsSkeleton } from "./stats-section";
import { StatusShares } from "./status-shares";

export function StatsPanel() {
  const { locale, t: common } = useI18n();
  const { orders } = useOrdersText();
  const { stats: t } = orders;
  const [round, setRound] = useState(0);
  const [stats, setStats] = useState<OrderStats | null>(null);
  const [error, setError] = useState<RequestError | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getJson("/api/orders/summary", undefined, { signal: controller.signal })
      .then((body) => setStats(orderStatsSchema.parse(body)))
      .catch((caught: unknown) => {
        if (!controller.signal.aborted) setError(caught instanceof RequestError ? caught : new RequestError("server"));
      });
    return () => controller.abort();
  }, [round]);

  if (error) {
    const expired = error.apiCode === "UNAUTHENTICATED";
    return (
      <div
        key={error.serial}
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-status-failed-bg p-3 text-small text-status-failed-fg"
      >
        <p className="min-w-0">
          <span className="block font-semibold">{t.failed}</span>
          {expired ? orders.loginBody : common.error[error.kind].title}
        </p>
        {!expired && (
          <RetryButton
            waitSeconds={error.retryAfterSeconds}
            onRetry={() => {
              setError(null);
              setRound(round + 1);
            }}
          />
        )}
      </div>
    );
  }
  if (!stats) return <StatsSkeleton label={t.loading} />;

  const range = fillTemplate(t.range, { from: formatDate(stats.from), to: formatDate(stats.to) });
  return (
    <div className="grid gap-4 table:grid-cols-2">
      <figure className={`${cardClass} min-w-0`}>
        <figcaption>
          <h2 className="text-h3 font-semibold">{t.dailyTitle}</h2>
          <p className="text-small text-secondary">
            {t.completedOnly} · {range}
          </p>
          <p className="mt-2 text-h2 font-semibold">{formatBaht(stats.completedTotal, locale)}</p>
        </figcaption>
        <DailyChart days={stats.days} />
      </figure>
      <figure className={`${cardClass} min-w-0`}>
        <figcaption>
          <h2 id="shares-title" className="text-h3 font-semibold">
            {t.sharesTitle}
          </h2>
          <p className="text-small text-secondary">
            {fillTemplate(t.allStatuses, { count: formatNumber(stats.orderCount, locale) })} · {range}
          </p>
        </figcaption>
        <StatusShares statuses={stats.statuses} orderCount={stats.orderCount} labelledBy="shares-title" />
      </figure>
    </div>
  );
}
