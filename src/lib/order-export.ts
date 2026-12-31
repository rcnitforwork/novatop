import type { OrderList, OrderSummary } from "./order";
import { RequestError } from "./request-error";

/** ดึงออเดอร์ทั้งหมดที่ตรงกับตัวกรองเพื่อส่งออก */

export const EXPORT_PAGE_SIZE = 1000;
/** ตามโจทย์ */
export const EXPORT_LIMIT = 10_000;
const PARALLEL_LOADS = 2;
const MAX_ATTEMPTS = 6;
const BACKOFF_MS = 500;
const MAX_BACKOFF_MS = 4_000;
/** ข้อมูลเปลี่ยนระหว่างดึง ทำให้แถวเลื่อนข้ามหน้าได้ จึงดึงใหม่ แต่ไม่วนไม่จบ */
const MAX_PASSES = 3;

interface CollectOptions {
  /** ต้องไม่ลองใหม่เอง เพราะการรอทั้งหมดอยู่ที่นี่ จึงยกเลิกได้ทันทีและทุก request หยุดพร้อมกัน */
  readonly load: (page: number, signal: AbortSignal) => Promise<OrderList>;
  readonly except: ReadonlySet<string>;
  readonly signal: AbortSignal;
  readonly onProgress: (loaded: number, total: number) => void;
  /** server ขอให้รอ (429) */
  readonly onWait: (seconds: number) => void;
}

/** ตื่นทันทีเมื่อถูกยกเลิก */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", abort);
      resolve();
    }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}

/** เรียงตามที่ server ส่งมา ไม่มี ID ซ้ำ และไม่เกิน EXPORT_LIMIT เมื่อถูกยกเลิกจะ throw */
export async function collectOrders(options: CollectOptions): Promise<OrderSummary[]> {
  const { load, except, signal, onProgress, onWait } = options;
  /** ใช้ร่วมกันทุก request เพราะ Retry-After คือขอให้หยุดทั้งหมด */
  let resumeAt = 0;

  const loadPage = async (page: number): Promise<OrderList> => {
    for (let attempt = 1; ; attempt += 1) {
      for (let wait = resumeAt - Date.now(); wait > 0; wait = resumeAt - Date.now()) await pause(wait, signal);
      signal.throwIfAborted();
      try {
        const list = await load(page, signal);
        signal.throwIfAborted();
        return list;
      } catch (caught) {
        signal.throwIfAborted();
        const error = caught instanceof RequestError ? caught : new RequestError("server");
        if (error.kind === "validation" || attempt >= MAX_ATTEMPTS) throw error;
        if (error.retryAfterSeconds !== undefined) {
          resumeAt = Math.max(resumeAt, Date.now() + error.retryAfterSeconds * 1000);
          onWait(error.retryAfterSeconds);
        } else {
          await pause(Math.min(MAX_BACKOFF_MS, BACKOFF_MS * 2 ** (attempt - 1)), signal);
        }
      }
    }
  };

  const wantedRows = (total: number) => Math.min(total, EXPORT_LIMIT + except.size);

  const collect = async () => {
    const first = await loadPage(1);
    const pages: OrderList[] = [first];
    const pageCount = Math.ceil(wantedRows(first.total) / EXPORT_PAGE_SIZE);
    const report = () => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0);
      onProgress(Math.min(loaded, EXPORT_LIMIT), Math.min(first.total, EXPORT_LIMIT));
    };
    report();
    let next = 2;
    const worker = async () => {
      while (next <= pageCount) {
        const page = next;
        next += 1;
        pages[page - 1] = await loadPage(page);
        report();
      }
    };
    await Promise.all(Array.from({ length: PARALLEL_LOADS }, worker));

    const orders = new Map(pages.flatMap(({ items }) => items.map((order) => [order.id, order] as const)));
    const steady = pages.every(({ total }) => total === first.total);
    return { orders, complete: steady && orders.size >= wantedRows(first.total) };
  };

  let result = await collect();
  for (let pass = 2; !result.complete && pass <= MAX_PASSES; pass += 1) result = await collect();
  return [...result.orders.values()].filter(({ id }) => !except.has(id)).slice(0, EXPORT_LIMIT);
}
