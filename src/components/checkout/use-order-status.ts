"use client";

import { useEffect, useRef, useState } from "react";
import { orderDetailSchema } from "@/lib/api-schemas";
import type { OrderDetail } from "@/lib/order";
import { createOrderPoller, type OrderPoller, type OrderView } from "@/lib/order-poller";
import { getJson } from "@/lib/request-error";
import { serverNow } from "@/lib/server-clock";

/** ออเดอร์ที่เพิ่งสร้างในแท็บนี้ แสดงได้ทันทีโดยไม่ต้องโหลดซ้ำ */
const createdOrders = new Map<string, OrderDetail>();

export function rememberCreatedOrder(order: OrderDetail): void {
  createdOrders.set(order.id, order);
}

async function loadOrder(orderId: string, signal: AbortSignal): Promise<OrderDetail> {
  // การเว้นช่วงและลองใหม่เป็นหน้าที่ของ poller
  const body = await getJson(`/api/orders/${orderId}`, undefined, { signal, retries: 0 });
  return orderDetailSchema.parse(body);
}

export function useOrderStatus(orderId: string) {
  const [view, setView] = useState<OrderView>(() => ({
    order: createdOrders.get(orderId) ?? null,
    error: null,
    stopped: null,
  }));
  const pollerRef = useRef<OrderPoller | null>(null);

  useEffect(() => {
    const poller = createOrderPoller({
      initial: createdOrders.get(orderId) ?? null,
      load: (signal) => loadOrder(orderId, signal),
      onChange: (next) => {
        if (next.order && createdOrders.has(orderId)) createdOrders.set(orderId, next.order);
        setView(next);
      },
      onWarning: (warning) => console.warn("[order] Rejected status change", warning),
      isHidden: () => document.hidden,
      now: serverNow,
    });
    pollerRef.current = poller;
    poller.start();
    document.addEventListener("visibilitychange", poller.visibilityChanged);
    window.addEventListener("online", poller.refresh);
    return () => {
      poller.stop();
      document.removeEventListener("visibilitychange", poller.visibilityChanged);
      window.removeEventListener("online", poller.refresh);
    };
  }, [orderId]);

  return {
    ...view,
    refresh: () => pollerRef.current?.refresh(),
    accept: (order: OrderDetail) => pollerRef.current?.accept(order),
  };
}
