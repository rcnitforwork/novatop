"use client";

import { useEffect, useEffectEvent, useState } from "react";
import { createOrderStream, ORDER_STREAM_URL, type StreamState } from "@/lib/order-stream";
import type { OrderEvent } from "@/lib/state-machine";

interface UseOrderStreamOptions {
  /** false คือไม่ต้องฟังแล้ว เช่น ออเดอร์ถึงสถานะสุดท้ายหรือ session หมดอายุ */
  readonly enabled: boolean;
  readonly onEvent: (event: OrderEvent) => void;
  readonly onResync: () => void;
}

/**
 * ใช้ได้เฉพาะหน้า Order Center และ Order Detail
 * Next ซ่อนหน้าเดิมไว้แทนการถอดออก แต่ effect ถูก cleanup จึงปิด stream ทุกครั้งที่ออกจากหน้า
 */
export function useOrderStream({ enabled, onEvent, onResync }: UseOrderStreamOptions): StreamState {
  const [state, setState] = useState<StreamState>("connecting");
  const receive = useEffectEvent(onEvent);
  const resync = useEffectEvent(onResync);

  useEffect(() => {
    if (!enabled) return;
    const stream = createOrderStream({
      createSource: () => new EventSource(ORDER_STREAM_URL),
      isHidden: () => document.hidden,
      onEvent: (event) => receive(event),
      onResync: () => resync(),
      onRejected: () => resync(),
      onState: setState,
    });
    stream.start();
    document.addEventListener("visibilitychange", stream.visibilityChanged);
    window.addEventListener("online", stream.reconnect);
    return () => {
      stream.stop();
      document.removeEventListener("visibilitychange", stream.visibilityChanged);
      window.removeEventListener("online", stream.reconnect);
    };
  }, [enabled]);

  return state;
}
