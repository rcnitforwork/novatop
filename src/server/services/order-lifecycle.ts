import { randomInt } from "node:crypto";
import type { OrderEvent, OrderStatus } from "@/lib/state-machine";
import type { StoredOrder } from "../order-record";
import { findSeedOrder } from "../seed/orders";
import { getStore } from "../store";

/*
 * Serverless ไม่มี process ที่รันค้างไว้คอยเปลี่ยนสถานะตามเวลา
 * ออเดอร์จึงเก็บเวลาครบกำหนดไว้ (nextStatusAt) แล้วเดินสถานะเมื่อมีคนอ่านหรือมี SSE เปิดอยู่
 * event ใช้เวลาที่ครบกำหนดจริง ผลจึงเหมือนกันไม่ว่าจะมาอ่านช้าแค่ไหน
 */

const PAYMENT_CONFIRM_MS = 2_000;
const START_TOPUP_MS = 2_000;
const FINISH_TOPUP_MS = 5_000;

interface AutoStep {
  readonly to: OrderStatus;
  readonly at: number;
}

/** ขั้นถัดไปที่ระบบจะทำเองหลังเข้าสถานะปัจจุบันเมื่อเวลา `since` */
function autoStep(
  order: Pick<StoredOrder, "status" | "paymentMethod" | "paymentExpiresAt">,
  since: number,
): AutoStep | null {
  switch (order.status) {
    case "PENDING_PAYMENT":
      // PromptPay ต้องรอผู้ใช้สแกน ส่วนบัตรและ Wallet ยืนยันเอง
      if (order.paymentMethod !== "PROMPTPAY") return { to: "PAID", at: since + PAYMENT_CONFIRM_MS };
      return order.paymentExpiresAt === null
        ? null
        : { to: "EXPIRED", at: Date.parse(order.paymentExpiresAt) };
    case "PAID":
      return { to: "PROCESSING", at: since + START_TOPUP_MS };
    case "PROCESSING":
      return { to: "COMPLETED", at: since + FINISH_TOPUP_MS };
    default:
      return null;
  }
}

export function firstStatusAt(
  order: Pick<StoredOrder, "status" | "paymentMethod" | "paymentExpiresAt" | "createdAt">,
): number | null {
  return autoStep(order, Date.parse(order.createdAt))?.at ?? null;
}

const CODE_CHARACTERS = "ABCDEFGHJKMNPQRSTVWXYZ23456789";

function createTopupCode(): string {
  const group = () =>
    Array.from({ length: 4 }, () => CODE_CHARACTERS[randomInt(CODE_CHARACTERS.length)]).join("");
  return `${group()}-${group()}-${group()}`;
}

export interface TransitionOptions {
  readonly reason?: string;
  /** false คือหยุดการเดินสถานะเอง ใช้กับ set-status เพื่อให้ผู้ตรวจคุมสถานะได้เต็มที่ */
  readonly autoAdvance?: boolean;
}

export interface Transition {
  readonly order: StoredOrder;
  readonly event: OrderEvent;
}

/** ไม่ตรวจ State Machine ผู้เรียกต้องตรวจเอง เพราะ set-status ต้องข้ามกฎได้ตามโจทย์ */
export function transition(
  order: StoredOrder,
  to: OrderStatus,
  atMs: number,
  { reason, autoAdvance = true }: TransitionOptions = {},
): Transition {
  const event: OrderEvent = {
    orderId: order.id,
    status: to,
    seq: order.seq + 1,
    at: new Date(atMs).toISOString(),
    ...(reason ? { reason } : {}),
  };
  const next = {
    ...order,
    status: to,
    seq: event.seq,
    history: [
      ...order.history,
      { from: order.status, to, seq: event.seq, at: event.at, ...(reason ? { reason } : {}) },
    ],
    topupCode: to === "COMPLETED" ? createTopupCode() : null,
  };
  return {
    order: { ...next, nextStatusAt: autoAdvance ? (autoStep(next, atMs)?.at ?? null) : null },
    event,
  };
}

/** เดินทุกขั้นที่ครบกำหนดแล้ว คืน null ถ้ายังไม่มีอะไรต้องเปลี่ยน */
export function advanceDue(
  order: StoredOrder,
  now: number,
): { order: StoredOrder; events: OrderEvent[] } | null {
  const events: OrderEvent[] = [];
  let current = order;
  while (current.nextStatusAt !== null && current.nextStatusAt <= now) {
    const enteredAt = Date.parse(current.history[current.history.length - 1].at);
    const step = autoStep(current, enteredAt);
    if (!step) break;
    const result = transition(current, step.to, step.at);
    events.push(result.event);
    current = result.order;
  }
  return events.length > 0 ? { order: current, events } : null;
}

export async function readOrder(id: string): Promise<StoredOrder | null> {
  return (await getStore().getOrder(id)) ?? findSeedOrder(id) ?? null;
}

/** เดินสถานะที่ครบกำหนดแล้วบันทึก ถ้ามีคนอื่นบันทึกไปก่อนจะใช้ผลของคนนั้น */
export async function settle(order: StoredOrder): Promise<StoredOrder> {
  let current = order;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const advanced = advanceDue(current, Date.now());
    if (!advanced) return current;
    const result = await getStore().updateOrder({
      order: advanced.order,
      expectedSeq: current.seq,
      events: advanced.events,
    });
    if (result === "updated") return advanced.order;
    const latest = await readOrder(order.id);
    if (!latest) return advanced.order;
    current = latest;
  }
  return current;
}

/** ออเดอร์ล่าสุดหลังเดินสถานะตามเวลาแล้ว */
export async function loadOrder(id: string): Promise<StoredOrder | null> {
  const order = await readOrder(id);
  return order ? settle(order) : null;
}
