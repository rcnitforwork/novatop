import type { OrderDetail } from "./order";
import { reconcileOrder } from "./order-sync";
import { RequestError } from "./request-error";
import type { OrderStatus, OrderWarning } from "./state-machine";

/**
 * ติดตามสถานะหลังชำระเงินโดยถาม API เป็นรอบ แทนการเปิด SSE ซึ่งใช้โควตา Redis ตลอดเวลา
 * ไม่ผูกกับ React เพื่อให้ทดสอบเรื่องเวลาได้ตรงๆ
 */

const ACTIVE_DELAY_MS = 2_000;
const IDLE_DELAY_MS = 10_000;
/** ถามถี่ครบจำนวนนี้แล้วสถานะไม่ขยับ ให้ถามห่างลง */
const ACTIVE_POLLS = 10;
const MAX_BACKOFF_MS = 30_000;
/** ให้ server เดินสถานะเป็นหมดอายุก่อน */
const EXPIRY_MARGIN_MS = 300;

/** จบในมุมของหน้าชำระเงิน แม้ COMPLETED และ FAILED ยังไป REFUNDED ได้ ซึ่งดูต่อใน Order Detail */
const finished: Record<OrderStatus, boolean> = {
  PENDING_PAYMENT: false,
  PAID: false,
  PROCESSING: false,
  COMPLETED: true,
  FAILED: true,
  EXPIRED: true,
  CANCELLED: true,
  REFUNDED: true,
};

export interface OrderView {
  /** ข้อมูลล่าสุดที่มี ยังอยู่แม้รอบล่าสุดจะล้มเหลว */
  readonly order: OrderDetail | null;
  readonly error: RequestError | null;
  readonly stopped: "finished" | "loginRequired" | "notFound" | null;
}

interface OrderPollerOptions {
  readonly initial: OrderDetail | null;
  readonly load: (signal: AbortSignal) => Promise<OrderDetail>;
  readonly onChange: (view: OrderView) => void;
  readonly onWarning: (warning: OrderWarning) => void;
  readonly isHidden: () => boolean;
  /** เวลาของ server */
  readonly now: () => number;
}

export interface OrderPoller {
  readonly start: () => void;
  readonly stop: () => void;
  /** เรียกเมื่อแท็บถูกซ่อนหรือกลับมาแสดง */
  readonly visibilityChanged: () => void;
  /** ถามทันที แต่ไม่ก่อนเวลาที่ Retry-After กำหนด */
  readonly refresh: () => void;
  /** ออเดอร์ที่ได้จากทางอื่น เช่น คำตอบของการชำระ */
  readonly accept: (order: OrderDetail) => void;
}

export function createOrderPoller(options: OrderPollerOptions): OrderPoller {
  const { load, onChange, onWarning, isHidden, now } = options;
  let view: OrderView = { order: null, error: null, stopped: null };
  let timer: ReturnType<typeof setTimeout> | undefined;
  let inFlight: AbortController | null = null;
  let running = false;
  let failures = 0;
  let unchangedPolls = 0;
  /** ห้ามถามก่อนเวลานี้ ตาม Retry-After (เวลาของเครื่อง) */
  let notBefore = 0;

  const emit = (change: Partial<OrderView>) => {
    view = { ...view, ...change };
    onChange(view);
  };

  const pause = () => {
    clearTimeout(timer);
    inFlight?.abort();
    inFlight = null;
  };

  const schedule = (delay: number) => {
    clearTimeout(timer);
    if (!running || view.stopped || isHidden()) return;
    timer = setTimeout(poll, Math.max(0, delay, notBefore - Date.now()));
  };

  const nextDelay = (order: OrderDetail): number => {
    if (order.status === "PENDING_PAYMENT" && order.paymentExpiresAt !== null) {
      const untilExpiry = Date.parse(order.paymentExpiresAt) - now() + EXPIRY_MARGIN_MS;
      return untilExpiry > 0 ? Math.min(IDLE_DELAY_MS, untilExpiry) : ACTIVE_DELAY_MS;
    }
    return unchangedPolls < ACTIVE_POLLS ? ACTIVE_DELAY_MS : IDLE_DELAY_MS;
  };

  const accept = (latest: OrderDetail) => {
    let order = latest;
    if (view.order) {
      const result = reconcileOrder(view.order, latest);
      order = result.order;
      result.warnings.forEach(onWarning);
    }
    unchangedPolls = order.status === view.order?.status ? unchangedPolls + 1 : 0;
    failures = 0;
    emit({ order, error: null, stopped: finished[order.status] ? "finished" : null });
    schedule(nextDelay(order));
  };

  const fail = (error: RequestError) => {
    if (error.apiCode === "UNAUTHENTICATED") return emit({ error: null, stopped: "loginRequired" });
    if (error.apiCode === "ORDER_NOT_FOUND") return emit({ error: null, stopped: "notFound" });
    if (error.retryAfterSeconds !== undefined) notBefore = Date.now() + error.retryAfterSeconds * 1000;
    const delay = Math.min(ACTIVE_DELAY_MS * 2 ** failures, MAX_BACKOFF_MS);
    failures += 1;
    emit({ error });
    schedule(delay);
  };

  const poll = async () => {
    clearTimeout(timer);
    const controller = new AbortController();
    inFlight = controller;
    try {
      const order = await load(controller.signal);
      if (controller.signal.aborted) return;
      inFlight = null;
      accept(order);
    } catch (error) {
      if (controller.signal.aborted) return;
      inFlight = null;
      fail(error instanceof RequestError ? error : new RequestError("server"));
    }
  };

  const refresh = () => {
    if (!inFlight) schedule(0);
  };

  return {
    start: () => {
      running = true;
      if (options.initial && !view.order) accept(options.initial);
      else refresh();
    },
    stop: () => {
      running = false;
      pause();
    },
    visibilityChanged: () => (isHidden() ? pause() : refresh()),
    refresh,
    accept,
  };
}
