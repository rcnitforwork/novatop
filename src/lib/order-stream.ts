import { orderEventSchema } from "./api-schemas";
import type { OrderEvent } from "./state-machine";

/**
 * เปิด SSE ของออเดอร์เฉพาะตอนที่ผู้ใช้เห็นหน้าอยู่
 *
 * การต่อใหม่มี 2 แบบ
 * - เบราว์เซอร์ต่อเองเมื่อ server ปิด stream ตามรอบ (~56 วินาที) พร้อม Last-Event-ID จึงได้ event ครบ
 * - เราสร้าง EventSource ใหม่ หลังซ่อนแท็บหรือไม่ได้ 200 ซึ่งส่ง Last-Event-ID ไม่ได้ จึงต้องโหลดข้อมูลใหม่
 */

export const ORDER_STREAM_URL = "/api/orders/stream";
const RETRY_BASE_MS = 2_000;
const RETRY_MAX_MS = 30_000;
/** server ส่ง ready ทุกครั้งที่ต่อ และปิดเองใน 60 วินาที ถ้าเงียบเกินนี้แปลว่าการเชื่อมต่อค้าง */
const STALE_AFTER_MS = 90_000;

export type StreamState = "connecting" | "live" | "reconnecting";

type StreamSource = Pick<EventSource, "readyState" | "close" | "addEventListener">;

interface OrderStreamOptions {
  readonly createSource: () => StreamSource;
  readonly isHidden: () => boolean;
  readonly onEvent: (event: OrderEvent) => void;
  /** อาจมี event ที่ไม่ได้รับ ให้โหลดข้อมูลใหม่ */
  readonly onResync: () => void;
  /** server ไม่รับการเชื่อมต่อ เช่น session หมดอายุ EventSource บอกสาเหตุไม่ได้ จึงต้องถาม API */
  readonly onRejected: () => void;
  readonly onState: (state: StreamState) => void;
}

export interface OrderStream {
  readonly start: () => void;
  readonly stop: () => void;
  readonly visibilityChanged: () => void;
  /** กลับมาออนไลน์แล้ว ต่อทันทีโดยไม่รอรอบ */
  readonly reconnect: () => void;
}

const CLOSED = 2;

export function createOrderStream(options: OrderStreamOptions): OrderStream {
  const { createSource, isHidden, onEvent, onResync, onRejected, onState } = options;
  let source: StreamSource | null = null;
  let running = false;
  let everLive = false;
  let failures = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let staleTimer: ReturnType<typeof setTimeout> | undefined;

  const close = () => {
    clearTimeout(retryTimer);
    clearTimeout(staleTimer);
    source?.close();
    source = null;
  };

  const watch = () => {
    clearTimeout(staleTimer);
    staleTimer = setTimeout(reconnect, STALE_AFTER_MS);
  };

  const open = () => {
    close();
    if (!running || isHidden()) return;
    const current = createSource();
    source = current;
    let resumed = false;
    onState(everLive ? "reconnecting" : "connecting");
    watch();

    const connected = (missedEvents: boolean) => {
      if (source !== current) return;
      failures = 0;
      everLive = true;
      watch();
      onState("live");
      if (missedEvents || !resumed) onResync();
      resumed = true;
    };
    current.addEventListener("ready", () => connected(false));
    current.addEventListener("resync", () => connected(true));
    current.addEventListener("message", (message) => {
      if (source !== current) return;
      const event = parseEvent(message.data);
      if (event) onEvent(event);
    });
    current.addEventListener("error", () => {
      if (source !== current) return;
      onState(everLive ? "reconnecting" : "connecting");
      // ยังเป็น CONNECTING คือเบราว์เซอร์กำลังต่อใหม่ให้เอง
      if (current.readyState !== CLOSED) return;
      close();
      retryTimer = setTimeout(open, Math.min(RETRY_BASE_MS * 2 ** failures, RETRY_MAX_MS));
      failures += 1;
      onRejected();
    });
  };

  const reconnect = () => {
    failures = 0;
    open();
  };

  return {
    start: () => {
      running = true;
      open();
    },
    stop: () => {
      running = false;
      close();
    },
    visibilityChanged: () => {
      if (isHidden()) close();
      else if (!source) reconnect();
    },
    reconnect,
  };
}

function parseEvent(data: unknown): OrderEvent | null {
  try {
    return orderEventSchema.parse(JSON.parse(String(data)));
  } catch {
    console.warn("[order] Ignored unreadable stream event");
    return null;
  }
}
