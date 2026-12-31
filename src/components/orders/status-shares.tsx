"use client";

import clsx from "clsx";
import { StatusBadge, statusLooks } from "@/components/ui/status-badge";
import { useI18n } from "@/i18n/client";
import { formatNumber, formatPercent } from "@/i18n/format";
import type { OrderStats } from "@/lib/order-stats";
import { useOrdersText } from "./orders-text";

interface StatusSharesProps {
  readonly statuses: OrderStats["statuses"];
  readonly orderCount: number;
  readonly labelledBy: string;
}

/** เป็นทั้งกราฟและตารางในตัว Screen Reader จึงอ่านตัวเลขชุดเดียวกับที่ตาเห็น */
export function StatusShares({ statuses, orderCount, labelledBy }: StatusSharesProps) {
  const { locale } = useI18n();
  const { orders, orderStatus } = useOrdersText();
  const { stats: t, column } = orders;
  return (
    <table aria-labelledby={labelledBy} className="mt-3 w-full text-small">
      <thead className="text-secondary">
        <tr>
          <th scope="col" className="py-1.5 text-left font-medium">
            {column.status}
          </th>
          <td aria-hidden className="w-1/2" />
          <th scope="col" className="py-1.5 pl-3 text-right font-medium">
            {t.share}
          </th>
          <th scope="col" className="py-1.5 pl-3 text-right font-medium whitespace-nowrap">
            {t.orders}
          </th>
        </tr>
      </thead>
      <tbody>
        {statuses.map(({ status, count }) => {
          const share = orderCount === 0 ? 0 : count / orderCount;
          return (
            <tr key={status}>
              <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                <StatusBadge status={status} label={orderStatus[status]} />
              </th>
              <td aria-hidden className="border-l border-strong">
                {count > 0 && (
                  <div
                    // สีตัวอักษรของสถานะ ใช้เป็นสีแท่งผ่าน currentColor
                    className={clsx(statusLooks[status].className, "h-4 min-w-0.5 rounded-r-sm bg-current! forced-colors:bg-[CanvasText]!")}
                    style={{ width: `${share * 100}%` }}
                  />
                )}
              </td>
              <td className="pl-3 text-right font-semibold tabular-nums">{formatPercent(share, locale)}</td>
              <td className="pl-3 text-right tabular-nums">{formatNumber(count, locale)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
