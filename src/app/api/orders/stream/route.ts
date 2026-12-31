import { apiRoute } from "@/server/http";
import { streamOrderEvents, toByteStream } from "@/server/services/order-stream";
import { requireSession } from "@/server/session";

/** stream ปิดเองภายใน 60 วินาที เผื่อเวลาหน่วงตอนเริ่ม ก่อน deploy ต้องตรวจว่าแพลนของ Vercel ให้ถึงค่านี้ */
export const maxDuration = 90;

/**
 * ไม่ใช้ chaos แบบ 500/429 เพราะ EventSource จะไม่ต่อใหม่อีกเลยถ้าไม่ได้ 200
 * Chaos Mode ของ stream จึงเป็นการตัดการเชื่อมต่อก่อนเวลาแทน (ดู order-stream.ts)
 */
export const GET = apiRoute(
  async (request) => {
    const session = requireSession(request);
    const lastEventId = request.headers.get("Last-Event-ID") || null;
    const body = toByteStream(
      (signal) => streamOrderEvents({ session, lastEventId, signal }),
      request.signal,
    );
    return new Response(body, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        // no-transform กันการบีบอัด ซึ่งจะกักข้อความไว้จนกว่าจะเต็ม buffer
        "Cache-Control": "private, no-store, no-transform",
        "X-Accel-Buffering": "no",
      },
    });
  },
  { chaos: false },
);
