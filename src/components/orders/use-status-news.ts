"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { fillTemplate, formatNumber } from "@/i18n/format";
import { useI18n } from "@/i18n/client";
import type { OrderSummary } from "@/lib/order";
import type { OrderListStore } from "@/lib/order-list";
import type { OrderStatus } from "@/lib/state-machine";
import { useOrdersText } from "./orders-text";

const BATCH_MS = 1_000;
const MAX_LISTED = 3;

/**
 * ข้อความสำหรับ Screen Reader เมื่อแถวที่แสดงอยู่เปลี่ยนสถานะ
 * รวมหลายรายการเป็นประกาศเดียว และบอกเฉพาะสถานะสุดท้ายของแต่ละออเดอร์
 */
export function useStatusNews(store: OrderListStore, visibleIds: () => ReadonlySet<string>): string {
  const { locale } = useI18n();
  const { orders, orderStatus } = useOrdersText();
  const [news, setNews] = useState("");

  const describe = useEffectEvent((latest: ReadonlyMap<string, OrderStatus>) =>
    latest.size > MAX_LISTED
      ? fillTemplate(orders.manyChanged, { count: formatNumber(latest.size, locale) })
      : [...latest]
          .map(([id, status]) => fillTemplate(orders.statusChanged, { id, status: orderStatus[status] }))
          .join(", "),
  );
  const collect = useEffectEvent((changed: readonly OrderSummary[]) => {
    const visible = visibleIds();
    return changed.filter(({ id }) => visible.has(id));
  });

  useEffect(() => {
    let batch = new Map<string, OrderStatus>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = store.subscribeToChanges((changed) => {
      for (const { id, status } of collect(changed)) batch.set(id, status);
      if (batch.size === 0 || timer !== undefined) return;
      timer = setTimeout(() => {
        setNews(describe(batch));
        batch = new Map();
        timer = undefined;
      }, BATCH_MS);
    });
    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [store]);

  return news;
}
