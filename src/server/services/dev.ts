import type { NextRequest } from "next/server";
import { z } from "zod";
import { orderStatuses, type OrderEvent, type OrderStatus } from "@/lib/state-machine";
import { getDevReviewKey } from "../env";
import { ApiError } from "../http";
import { safeEqual } from "../signing";
import { getStore } from "../store";
import { loadOrder, transition } from "./order-lifecycle";

/** กันราคาโตจนเกินจำนวนเต็มที่คำนวณได้แม่นยำ */
const MAX_PRICE_BUMPS = 100;
const MAX_ATTEMPTS = 5;

/** ไม่ได้ตั้งคีย์ไว้ตอบเหมือนคีย์ผิด เพื่อไม่บอกสถานะการตั้งค่าของระบบ */
export function requireDevKey(request: NextRequest): void {
  const expected = getDevReviewKey();
  const received = request.nextUrl.searchParams.get("key");
  if (expected === null || received === null || !safeEqual(received, expected)) {
    throw new ApiError(403, "FORBIDDEN", "Dev key is missing or invalid");
  }
}

export const chaosQuerySchema = z.object({ on: z.enum(["0", "1"]) });

export const setStatusQuerySchema = z.object({
  id: z.string().min(1).max(40),
  status: z.enum(orderStatuses),
});

export async function bumpPrices(): Promise<number> {
  const { priceBumps } = await getStore().getSettings();
  if (priceBumps >= MAX_PRICE_BUMPS) {
    throw new ApiError(409, "PRICE_BUMP_LIMIT", "Too many price bumps. Call reset first");
  }
  return getStore().bumpPrices();
}

/** ไม่ตรวจ State Machine ตามโจทย์ข้อ 4 เพื่อให้ทดสอบว่า client ปฏิเสธ event ที่ผิดกฎเองได้ */
export async function setStatus(id: string, status: OrderStatus): Promise<OrderEvent> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const order = await loadOrder(id);
    if (!order) throw new ApiError(404, "ORDER_NOT_FOUND", "Order does not exist");
    const next = transition(order, status, Date.now(), { autoAdvance: false });
    const result = await getStore().updateOrder({
      order: { ...next.order, manualControl: true },
      expectedSeq: order.seq,
      events: [next.event],
      fromDev: true,
    });
    if (result === "updated") return next.event;
  }
  throw new ApiError(409, "ORDER_BUSY", "The order is being changed. Try again");
}
