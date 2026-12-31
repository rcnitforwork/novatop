import {
  canTransition,
  isTerminal,
  orderStatuses,
  type OrderEvent,
  type OrderStatus,
} from "@/lib/state-machine";
import type { StoredOrder } from "../order-record";
import { getSeedOrders } from "../seed/orders";
import { getStore } from "../store";
import { readOrder, transition } from "./order-lifecycle";

/** จำกัดกลุ่มที่ขยับเอง เพื่อไม่ให้ออเดอร์ที่ถูกแก้ใน Redis เพิ่มไม่สิ้นสุด */
const POOL_SIZE = 200;
const PICK_ATTEMPTS = 5;
const ILLEGAL_EVENT_RATE = 0.2;
const SECOND_STEP_RATE = 0.6;
const FAILURE_RATE = 0.15;

/** ออเดอร์ตัวอย่างในดีไซน์มีวันที่ไม่เกิน 6/11/2026 และต้องคงสถานะเดิม จึงไม่อยู่ในกลุ่มนี้ */
const POOL_CREATED_AFTER = "2026-11-07";

let pool: readonly string[] | undefined;

export function simulationPool(): readonly string[] {
  pool ??= getSeedOrders()
    .filter((order) => order.createdAt > POOL_CREATED_AFTER && !hasFinished(order))
    .slice(0, POOL_SIZE)
    .map((order) => order.id);
  return pool;
}

/** COMPLETED กับ FAILED ไป REFUNDED ได้ แต่ถ้าจำลองต่อ ออเดอร์ทุกตัวจะจบที่คืนเงิน */
function hasFinished(order: StoredOrder): boolean {
  return isTerminal(order.status) || order.status === "COMPLETED" || order.status === "FAILED";
}

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)];
}

/**
 * ขยับออเดอร์ seed หนึ่งตัว 1–2 ขั้น บางครั้งมี event ผิดกฎนำหน้า
 * event ผิดกฎใช้ seq จริงแต่ไม่เปลี่ยนสถานะใน store เพราะ client ที่ปฏิเสธ event จะขยับ seq ตาม
 * ถ้าใช้ seq ซ้ำ event จริงตัวถัดไปจะถูก client ทิ้งเพราะคิดว่าเป็นตัวซ้ำ
 */
export async function simulateActivity(random: () => number): Promise<void> {
  for (let attempt = 0; attempt < PICK_ATTEMPTS; attempt += 1) {
    const order = await readOrder(pick(simulationPool(), random));
    if (!order || order.manualControl || hasFinished(order)) continue;

    const now = Date.now();
    const events: OrderEvent[] = [];
    let next = order;
    if (random() < ILLEGAL_EVENT_RATE) {
      const illegal = orderStatuses.filter(
        (status) => status !== order.status && !canTransition(order.status, status),
      );
      next = { ...next, seq: next.seq + 1 };
      events.push({
        orderId: order.id,
        status: pick(illegal, random),
        seq: next.seq,
        at: new Date(now).toISOString(),
      });
    }
    const steps = random() < SECOND_STEP_RATE ? 2 : 1;
    for (let step = 0; step < steps && !hasFinished(next); step += 1) {
      const to = nextStatus(next, random);
      const result = transition(next, to, now + step, {
        autoAdvance: false,
        reason: failureReason(next.status, to),
      });
      events.push(result.event);
      next = result.order;
    }
    // ถ้ามีคนแก้ไปก่อนก็ข้ามรอบนี้ไป
    await getStore().updateOrder({ order: next, expectedSeq: order.seq, events });
    return;
  }
}

function nextStatus(order: StoredOrder, random: () => number): OrderStatus {
  if (order.status === "PAID") return "PROCESSING";
  if (random() < FAILURE_RATE) return "FAILED";
  return order.status === "PENDING_PAYMENT" ? "PAID" : "COMPLETED";
}

function failureReason(from: OrderStatus, to: OrderStatus): string | undefined {
  if (to !== "FAILED") return undefined;
  return from === "PENDING_PAYMENT" ? "PAYMENT_DECLINED" : "TOPUP_FAILED";
}
