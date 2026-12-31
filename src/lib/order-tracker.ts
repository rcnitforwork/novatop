import type { CancelResult } from "./cancel-order";
import type { OrderDetail } from "./order";
import { applyEvents, extendHistory, reconcileOrder, type LiveOrder } from "./order-sync";
import { RequestError } from "./request-error";
import { canCancel, type OrderEvent, type OrderWarning } from "./state-machine";

/** ข้อมูลของหน้า Order Detail หนึ่งออเดอร์ รวมการโหลด, SSE และการยกเลิกแบบแสดงผลล่วงหน้า */

const RESYNC_DELAY_MS = 300;
const MAX_BUFFERED_EVENTS = 50;

export interface OrderTrackerView {
  readonly order: OrderDetail | null;
  /** false คือรู้ว่าประวัติบางขั้นหายไปและกำลังโหลด จึงยังสรุปไม่ได้ว่าตัดเงินไปแล้วหรือไม่ */
  readonly complete: boolean;
  readonly cancelling: boolean;
  /** รอบล่าสุดที่ล้มเหลว ข้อมูลเดิมยังอยู่ */
  readonly error: RequestError | null;
  readonly stopped: "loginRequired" | "notFound" | null;
}

export const initialOrderTrackerView: OrderTrackerView = {
  order: null,
  complete: true,
  cancelling: false,
  error: null,
  stopped: null,
};

interface OrderTrackerOptions {
  readonly orderId: string;
  readonly load: (signal: AbortSignal) => Promise<OrderDetail>;
  readonly cancel: () => Promise<CancelResult>;
  readonly onWarning: (warning: OrderWarning) => void;
}

export interface OrderTracker {
  readonly getView: () => OrderTrackerView;
  readonly subscribe: (listener: () => void) => () => void;
  readonly refresh: () => void;
  readonly receive: (event: OrderEvent) => void;
  /** ออเดอร์ที่ได้จากคำตอบอื่น เช่น การจำลองจ่ายเงิน */
  readonly accept: (order: OrderDetail) => void;
  readonly cancel: () => Promise<CancelResult | null>;
  readonly stop: () => void;
}

export function createOrderTracker({ orderId, load, cancel, onWarning }: OrderTrackerOptions): OrderTracker {
  let view = initialOrderTrackerView;
  const listeners = new Set<() => void>();
  let deferred: readonly OrderEvent[] = [];
  /** event ที่มาก่อนโหลดครั้งแรกเสร็จ */
  let buffered: readonly OrderEvent[] = [];
  let inFlight: AbortController | null = null;
  /** มีเหตุให้โหลดใหม่ระหว่างที่กำลังโหลดอยู่ คำตอบที่กำลังมาอาจเก่าไปแล้ว */
  let loadAgain = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let notBefore = 0;

  const emit = (change: Partial<OrderTrackerView>) => {
    view = { ...view, ...change };
    for (const listener of listeners) listener();
  };

  const schedule = (delay: number) => {
    clearTimeout(timer);
    timer = setTimeout(run, Math.max(delay, notBefore - Date.now()));
  };

  const applyLive = (live: LiveOrder<OrderDetail>, events: readonly OrderEvent[], complete: boolean) => {
    const result = applyEvents(live, events, extendHistory);
    result.warnings.forEach(onWarning);
    ({ deferred } = result.live);
    const { order } = result.live;
    emit({ order, complete: complete && !result.needsResync });
    // event ไม่มีรหัสเติมเกม จึงต้องโหลดเมื่อเติมสำเร็จ
    const needsCode = result.applied.length > 0 && order.status === "COMPLETED";
    if (result.needsResync || needsCode) schedule(RESYNC_DELAY_MS);
  };

  const accept = (latest: OrderDetail) => {
    const { order: current } = view;
    if (!current) {
      const events = buffered;
      buffered = [];
      applyLive({ order: latest, deferred: [] }, events, true);
      return;
    }
    const result = reconcileOrder(current, latest);
    result.warnings.forEach(onWarning);
    const pending = deferred.filter(({ seq }) => seq > result.order.seq);
    applyLive({ order: result.order, deferred: [] }, pending, view.complete || latest.seq >= current.seq);
  };

  const run = async () => {
    clearTimeout(timer);
    if (inFlight) {
      loadAgain = true;
      return;
    }
    const controller = new AbortController();
    inFlight = controller;
    loadAgain = false;
    try {
      const order = await load(controller.signal);
      if (controller.signal.aborted) return;
      inFlight = null;
      emit({ error: null });
      accept(order);
      if (loadAgain) void run();
    } catch (caught) {
      if (controller.signal.aborted) return;
      inFlight = null;
      const error = caught instanceof RequestError ? caught : new RequestError("server");
      if (error.apiCode === "UNAUTHENTICATED") return emit({ error: null, stopped: "loginRequired" });
      if (error.apiCode === "ORDER_NOT_FOUND") return emit({ error: null, stopped: "notFound" });
      if (error.retryAfterSeconds !== undefined) notBefore = Date.now() + error.retryAfterSeconds * 1000;
      emit({ error });
    }
  };

  return {
    getView: () => view,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh: () => {
      if (view.stopped) emit({ stopped: null });
      schedule(0);
    },
    receive: (event) => {
      if (event.orderId !== orderId) return;
      if (view.order) applyLive({ order: view.order, deferred }, [event], view.complete);
      else buffered = [...buffered, event].slice(-MAX_BUFFERED_EVENTS);
    },
    accept,
    cancel: async () => {
      if (!view.order || !canCancel(view.order.status) || view.cancelling) return null;
      emit({ cancelling: true });
      const result = await cancel();
      // ปิดชั้นที่ทับอยู่พร้อมกับใส่สถานะจริง หน้าจอจึงไม่กระพริบกลับไปเป็นรอชำระ
      view = { ...view, cancelling: false };
      if ("order" in result && result.order) accept(result.order);
      else emit(result.type === "loginRequired" ? { stopped: "loginRequired" } : {});
      return result;
    },
    stop: () => {
      clearTimeout(timer);
      inFlight?.abort();
      inFlight = null;
    },
  };
}

/** สถานะที่แสดง: ยกเลิกแล้วไปก่อนระหว่างรอผล */
export function displayedOrder({ order, cancelling }: OrderTrackerView): OrderDetail | null {
  return order && cancelling && canCancel(order.status) ? { ...order, status: "CANCELLED" } : order;
}
