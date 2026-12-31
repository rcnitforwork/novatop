import { setTimeout as sleep } from "node:timers/promises";
import { canTransition } from "@/lib/state-machine";
import type { Session } from "../session";
import { getStore } from "../store";
import { EVENT_BATCH_SIZE, isEventCursor, type StreamEvent } from "../store/types";
import { loadOrder } from "./order-lifecycle";
import { simulateActivity } from "./order-simulation";

const RETRY_MS = 2_000;
const HEARTBEAT_MS = 15_000;
const SIMULATE_EVERY_MS = 15_000;
/** เดินสถานะที่ครบกำหนดและจำลองทุกกี่รอบ รอบอื่นอ่านเฉพาะ event เพื่อประหยัดโควตาของ Redis */
const MAINTENANCE_EVERY_POLLS = 3;
const DUPLICATE_RATE = 0.15;
const SWAP_RATE = 0.4;
/** Chaos Mode: สัดส่วนของการเชื่อมต่อที่ถูกตัดเร็วกว่าปกติ เท่ากับ 15% + 5% ของ request ทั่วไป */
const CHAOS_DROP_RATE = 0.2;

export interface StreamOptions {
  readonly session: Session;
  /** ค่าจาก header `Last-Event-ID` */
  readonly lastEventId: string | null;
  readonly signal: AbortSignal;
  readonly random?: () => number;
  readonly pollMs?: number;
  readonly lifetimeMs?: number;
}

/**
 * จำลองปัญหาการส่งตามโจทย์ข้อ 3.3: event ซ้ำ และ event สลับลำดับ
 * event จาก set-status ไม่ถูกแตะ เพื่อให้ผู้ตรวจเห็นผลตรงกับที่สั่ง
 */
export function withDeliveryFaults(
  events: readonly StreamEvent[],
  random: () => number,
): StreamEvent[] {
  const result: StreamEvent[] = [];
  for (let index = 0; index < events.length; index += 1) {
    const current = events[index];
    const next = events.at(index + 1);
    if (current.fromDev) {
      result.push(current);
    } else if (next && canSwap(current, next) && random() < SWAP_RATE) {
      result.push(next, current);
      index += 1;
    } else {
      result.push(current);
      if (random() < DUPLICATE_RATE) result.push(current);
    }
  }
  return result;
}

/** สลับเฉพาะขั้นที่ต่อกันถูกกฎ client จึงเรียงกลับได้เองโดยไม่ต้องโหลดใหม่ */
function canSwap(first: StreamEvent, second: StreamEvent): boolean {
  return (
    !second.fromDev &&
    first.event.orderId === second.event.orderId &&
    canTransition(first.event.status, second.event.status)
  );
}

/**
 * ใส่ id เฉพาะ frame สุดท้ายของชุด ถ้าหลุดกลางชุด client จะได้ทั้งชุดซ้ำ แต่ไม่มี event หาย
 * ชุดที่ผู้ใช้ไม่มีสิทธิ์เห็นเลยจะส่ง id อย่างเดียว ซึ่งเบราว์เซอร์จำไว้แต่ไม่สร้าง event
 */
function toFrames(events: readonly StreamEvent[], cursor: string): string {
  if (events.length === 0) return `id: ${cursor}\n\n`;
  return events
    .map(({ event }, index) => {
      const id = index === events.length - 1 ? `id: ${cursor}\n` : "";
      return `${id}data: ${JSON.stringify(event)}\n\n`;
    })
    .join("");
}

/** ถ้า ID ใช้ต่อไม่ได้ ให้เริ่มจากปัจจุบันและบอก client ให้โหลดข้อมูลใหม่ */
async function openCursor(lastEventId: string | null) {
  const store = getStore();
  if (lastEventId !== null && isEventCursor(lastEventId)) {
    const opened = await store.openEvents(lastEventId);
    if (!opened.missedEvents) return opened;
  }
  const { cursor } = await store.openEvents(null);
  return { cursor, missedEvents: lastEventId !== null };
}

/** ข้อผิดพลาดของออเดอร์ตัวเดียวต้องไม่ทำให้ทุกคนหลุดจาก stream */
async function settleDue(orderIds: readonly string[]): Promise<void> {
  const results = await Promise.allSettled(
    orderIds.map(async (id) => {
      if ((await loadOrder(id)) === null) await getStore().clearDue(id);
    }),
  );
  for (const result of results) {
    if (result.status === "rejected") console.error("[sse] Could not settle order", result.reason);
  }
}

/**
 * ส่งข้อความ SSE จนครบเวลา แล้วจบเพื่อให้ client ต่อใหม่ด้วย Last-Event-ID
 * ทุก error จบ stream แบบปกติ เพราะ EventSource ต่อใหม่เองเฉพาะเมื่อเคยได้ 200 แล้ว
 */
export async function* streamOrderEvents({
  session,
  lastEventId,
  signal,
  random = Math.random,
  pollMs = 1_000,
  // ตัดทุก ~60 วินาทีตามโจทย์ แต่ไม่ตรงกันทุกแท็บ จะได้ไม่ต่อใหม่พร้อมกัน
  lifetimeMs = 55_000 + Math.floor(random() * 5_000),
}: StreamOptions): AsyncGenerator<string, void, undefined> {
  yield `retry: ${RETRY_MS}\n\n`;
  try {
    const store = getStore();
    const { chaos } = await store.getSettings();
    const dropEarly = chaos && random() < CHAOS_DROP_RATE;
    const startedAt = performance.now();
    const endsAt = startedAt + (dropEarly ? Math.min(lifetimeMs, 3_000) : lifetimeMs);
    let lastSentAt = startedAt;

    const opened = await openCursor(lastEventId);
    let { cursor } = opened;
    yield `id: ${cursor}\nevent: ${opened.missedEvents ? "resync" : "ready"}\ndata: {}\n\n`;

    for (let poll = 0; !signal.aborted && performance.now() < endsAt; poll += 1) {
      const isMaintenance = poll % MAINTENANCE_EVERY_POLLS === 0;
      const batch = await store.readEvents(
        cursor,
        Date.now(),
        isMaintenance ? SIMULATE_EVERY_MS : null,
      );
      if (batch.cursor !== cursor) {
        cursor = batch.cursor;
        const visible = batch.events.filter(
          ({ ownerId }) => ownerId === null || ownerId === session.userId,
        );
        yield toFrames(withDeliveryFaults(visible, random), cursor);
        lastSentAt = performance.now();
      } else if (performance.now() - lastSentAt >= HEARTBEAT_MS) {
        yield ": ping\n\n";
        lastSentAt = performance.now();
      }

      await settleDue(batch.dueOrderIds);
      if (batch.shouldSimulate) await simulateActivity(random);
      if (batch.events.length < EVENT_BATCH_SIZE) await sleep(pollMs, undefined, { signal });
    }
  } catch (error) {
    if (!signal.aborted) console.error("[sse] Stream stopped", error);
  }
}

/** ผู้ใช้ปิดหน้าแล้วต้องหยุดอ่าน Redis ทันที */
export function toByteStream(
  createMessages: (signal: AbortSignal) => AsyncGenerator<string, void, undefined>,
  requestSignal: AbortSignal,
): ReadableStream<Uint8Array> {
  const cancelled = new AbortController();
  const signal = AbortSignal.any([requestSignal, cancelled.signal]);
  const messages = createMessages(signal);
  const encoder = new TextEncoder();
  return new ReadableStream({
    async pull(controller) {
      const { value, done } = await messages.next();
      if (cancelled.signal.aborted) return;
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
    cancel() {
      cancelled.abort();
    },
  });
}
