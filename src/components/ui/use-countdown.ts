"use client";

import { useEffect, useState } from "react";
import { serverNow } from "@/lib/server-clock";

/**
 * จำนวนวินาทีที่เหลือจนถึง `endsAt` (epoch ms ตามเวลา server) และเป็น 0 เมื่อหมดเวลา
 * คำนวณจากเวลาสิ้นสุดทุกครั้ง จึงถูกต้องแม้ refresh หรือแท็บถูกหน่วงตอนซ่อนอยู่
 */
export function useCountdown(endsAt: number): number {
  const read = () => Math.max(0, Math.ceil((endsAt - serverNow()) / 1000));
  const [state, setState] = useState(() => ({ endsAt, remaining: read() }));
  // endsAt เปลี่ยนแล้วแต่ timer ยังไม่ทำงาน ต้องไม่แสดงเลขของรอบเก่า
  const remaining = state.endsAt === endsAt ? state.remaining : read();
  const running = remaining > 0;

  useEffect(() => {
    if (!running) return;
    const tick = () =>
      setState({ endsAt, remaining: Math.max(0, Math.ceil((endsAt - serverNow()) / 1000)) });
    const timer = setInterval(tick, 250);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [endsAt, running]);

  return remaining;
}
