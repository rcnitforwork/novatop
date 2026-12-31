import type { OrderList, OrderSummary } from "./order";
import { applyEvents, mergeSummary, type LiveOrder } from "./order-sync";
import { RequestError } from "./request-error";
import type { OrderEvent, OrderWarning } from "./state-machine";

/**
 * ข้อมูลของตาราง Order Center สำหรับตัวกรองชุดหนึ่ง โหลดทีละหน้าเฉพาะช่วงที่กำลังดู
 * ไม่ผูกกับ React เพื่อให้ทดสอบลำดับของ event และคำตอบที่มาสลับกันได้ตรงๆ
 */

export const ORDER_PAGE_SIZE = 100;
const MAX_PARALLEL_LOADS = 2;
const RESYNC_DELAY_MS = 500;
/** event ของออเดอร์ที่ยังไม่ได้โหลด เก็บไว้เผื่อคำตอบที่กำลังมาอ่านข้อมูลไปก่อน event นี้ */
const MAX_BUFFERED_EVENTS = 500;

export interface OrderListView {
  /** null คือยังไม่เคยโหลดสำเร็จ */
  readonly total: number | null;
  readonly rows: ReadonlyMap<string, LiveOrder<OrderSummary>>;
  /** เลขหน้า (เริ่มจาก 1) -> Order ID ตามลำดับ */
  readonly pages: ReadonlyMap<number, readonly string[]>;
  readonly loading: boolean;
  /** รอบล่าสุดที่ล้มเหลว ข้อมูลเดิมยังอยู่ */
  readonly error: RequestError | null;
  readonly loginRequired: boolean;
  /** จำนวนออเดอร์ที่ถูกสร้างหลังจากโหลดรายการ */
  readonly newOrders: number;
}

export interface StatusChange {
  readonly order: OrderSummary;
  readonly event: OrderEvent;
}

interface OrderListOptions {
  readonly load: (page: number, signal: AbortSignal) => Promise<OrderList>;
  readonly onWarning: (warning: OrderWarning) => void;
  /** เฉพาะการเปลี่ยนที่มีผลจริง event ซ้ำจึงไม่ถูกแจ้งซ้ำ */
  readonly onStatusChange: (changes: readonly StatusChange[]) => void;
}

export interface OrderListStore {
  readonly getView: () => OrderListView;
  readonly subscribe: (listener: () => void) => () => void;
  /** บอกช่วงแถวที่ต้องแสดง (เริ่มจาก 0) */
  readonly ensure: (first: number, last: number) => void;
  /** โหลดช่วงที่กำลังดูใหม่ โดยยังแสดงข้อมูลเดิมระหว่างรอ */
  readonly refresh: () => void;
  readonly receive: (event: OrderEvent) => void;
  /** หยุดทุก request เรียก ensure หรือ refresh เพื่อเริ่มใหม่ได้ */
  readonly stop: () => void;
}

export const initialOrderListView: OrderListView = {
  total: null,
  rows: new Map(),
  pages: new Map(),
  loading: true,
  error: null,
  loginRequired: false,
  newOrders: 0,
};

export function pageOf(index: number): number {
  return Math.floor(index / ORDER_PAGE_SIZE) + 1;
}

/** undefined คือแถวนี้ยังไม่ได้โหลด */
export function orderAt({ pages, rows }: OrderListView, index: number): OrderSummary | undefined {
  const id = pages.get(pageOf(index))?.[index % ORDER_PAGE_SIZE];
  return id === undefined ? undefined : rows.get(id)?.order;
}

export function createOrderList({ load, onWarning, onStatusChange }: OrderListOptions): OrderListStore {
  let view = initialOrderListView;
  const listeners = new Set<() => void>();
  const inFlight = new Map<number, AbortController>();
  /** รอบของข้อมูลในแต่ละหน้า ต่ำกว่า `round` คือต้องโหลดใหม่ */
  const loadedRound = new Map<number, number>();
  let round = 0;
  let wanted: readonly number[] = [];
  let buffered: OrderEvent[] = [];
  const createdIds = new Set<string>();
  let resyncTimer: ReturnType<typeof setTimeout> | undefined;
  let waitTimer: ReturnType<typeof setTimeout> | undefined;
  /** ห้ามโหลดก่อนเวลานี้ ตาม Retry-After */
  let notBefore = 0;

  const emit = (change: Partial<OrderListView>) => {
    view = { ...view, ...change };
    for (const listener of listeners) listener();
  };
  const isStale = (page: number) => (loadedRound.get(page) ?? -1) < round;

  const pump = () => {
    clearTimeout(waitTimer);
    if (view.loginRequired || view.error) return;
    const wait = notBefore - Date.now();
    if (wait > 0) {
      waitTimer = setTimeout(pump, wait);
      return;
    }
    for (const page of wanted) {
      if (inFlight.size >= MAX_PARALLEL_LOADS) break;
      if (isStale(page) && !inFlight.has(page)) void loadPage(page);
    }
    const loading = inFlight.size > 0;
    if (loading !== view.loading) emit({ loading });
  };

  const loadPage = async (page: number) => {
    const controller = new AbortController();
    const startedRound = round;
    inFlight.set(page, controller);
    try {
      const list = await load(page, controller.signal);
      if (controller.signal.aborted) return;
      inFlight.delete(page);
      loadedRound.set(page, startedRound);
      accept(page, list);
    } catch (caught) {
      if (controller.signal.aborted) return;
      inFlight.delete(page);
      const error = caught instanceof RequestError ? caught : new RequestError("server");
      if (error.apiCode === "UNAUTHENTICATED") {
        stop();
        emit({ loginRequired: true, loading: false });
        return;
      }
      if (error.retryAfterSeconds !== undefined) notBefore = Date.now() + error.retryAfterSeconds * 1000;
      emit({ error, loading: inFlight.size > 0 });
    }
    pump();
  };

  const accept = (page: number, list: OrderList) => {
    const rows = new Map(view.rows);
    for (const summary of list.items) {
      const known = rows.get(summary.id);
      const result = known
        ? mergeSummary(known, summary)
        : applyEvents(
            { order: summary, deferred: [] },
            buffered.filter(({ orderId }) => orderId === summary.id),
          );
      rows.set(summary.id, result.live);
      result.warnings.forEach(onWarning);
      createdIds.delete(summary.id);
    }
    buffered = buffered.filter(({ orderId }) => !rows.has(orderId));
    const pages = new Map(view.pages).set(page, list.items.map(({ id }) => id));
    emit({ rows, pages, total: list.total, newOrders: createdIds.size });
  };

  const receive = (event: OrderEvent) => {
    const known = view.rows.get(event.orderId);
    if (!known) {
      buffered = [...buffered, event].slice(-MAX_BUFFERED_EVENTS);
      if (event.seq === 1 && !createdIds.has(event.orderId)) {
        createdIds.add(event.orderId);
        emit({ newOrders: createdIds.size });
      }
      return;
    }
    const result = applyEvents(known, [event]);
    result.warnings.forEach(onWarning);
    if (result.live !== known) emit({ rows: new Map(view.rows).set(event.orderId, result.live) });
    if (result.applied.length > 0) {
      onStatusChange(result.applied.map((applied) => ({ order: result.live.order, event: applied })));
    }
    if (result.live.deferred.length > 0) resyncSoon(event.orderId);
  };

  /** รอก่อนเล็กน้อย เพราะ event ที่ขาดมักตามมาติดๆ */
  const resyncSoon = (orderId: string) => {
    clearTimeout(resyncTimer);
    resyncTimer = setTimeout(() => {
      if (!view.rows.get(orderId)?.deferred.length) return;
      for (const [page, ids] of view.pages) if (ids.includes(orderId)) loadedRound.delete(page);
      pump();
    }, RESYNC_DELAY_MS);
  };

  const stop = () => {
    clearTimeout(resyncTimer);
    clearTimeout(waitTimer);
    for (const controller of inFlight.values()) controller.abort();
    inFlight.clear();
  };

  return {
    getView: () => view,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    ensure: (first, last) => {
      const next: number[] = [];
      for (let page = pageOf(Math.max(0, first)); page <= pageOf(Math.max(0, last)); page += 1) next.push(page);
      wanted = next;
      // เลื่อนผ่านไปแล้วไม่ต้องรอ
      for (const [page, controller] of inFlight) {
        if (next.includes(page)) continue;
        controller.abort();
        inFlight.delete(page);
      }
      pump();
    },
    refresh: () => {
      round += 1;
      createdIds.clear();
      emit({ error: null, loginRequired: false, newOrders: 0 });
      pump();
    },
    receive,
    stop,
  };
}
