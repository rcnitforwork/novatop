"use client";

import { useI18n } from "@/i18n/client";
import type { StreamState } from "@/lib/order-stream";
import { ConnectionBadge } from "./connection-badge";

export function OrdersHeading({ connection }: { connection?: StreamState }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <h1 className="text-h2 font-bold md:text-h1">{t.nav.orders}</h1>
      {connection && <ConnectionBadge state={connection} />}
    </div>
  );
}
