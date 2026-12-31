import type { OrderDetail, OrderHistoryEntry, OrderSummary } from "./order";
import {
  applyOrderEvent,
  canTransition,
  orderStatuses,
  type OrderEvent,
  type OrderStatus,
  type OrderSyncState,
  type OrderWarning,
} from "./state-machine";

/*
 * สถานะมาได้จาก SSE, การโหลดใหม่ และคำตอบของการยกเลิก ซึ่งมาถึงสลับกันได้
 * ทุกทางต้องผ่านไฟล์นี้ เพื่อให้ใช้กฎเดียวกันคือเชื่อ seq ที่สูงกว่า และไม่รับการเปลี่ยนที่ผิด State Machine
 */

/* ---------- รายละเอียดออเดอร์ (มีประวัติ) ---------- */

/**
 * เติมประวัติที่ขาดระหว่างทาง เช่น SSE ส่งขั้นหลังมาก่อน
 * ใส่เฉพาะช่วงที่ต่อกันถูกกฎทั้งสองด้าน ขั้นที่เคยปฏิเสธไปแล้วจึงไม่กลับเข้ามา
 */
function fillHistory(
  current: readonly OrderHistoryEntry[],
  latest: readonly OrderHistoryEntry[],
): readonly OrderHistoryEntry[] {
  let filled = false;
  const result = current.flatMap((entry, index) => {
    const previous = current.at(index - 1);
    if (index === 0 || !previous) return [entry];
    const missing = latest.filter(({ seq }) => seq > previous.seq && seq < entry.seq);
    const chain = [previous, ...missing, entry];
    const legal = chain.every((item, at) => at === 0 || canTransition(chain[at - 1].to, item.to));
    if (missing.length === 0 || !legal) return [entry];
    filled = true;
    return [...missing, { ...entry, from: missing[missing.length - 1].to }];
  });
  return filled ? result : current;
}

/** seq และสถานะตรงกันแล้ว จึงเติมเฉพาะช่องที่ยังว่าง ไม่เขียนทับค่าที่มีอยู่ */
function fillMissing(current: OrderDetail, latest: OrderDetail): OrderDetail {
  const history = fillHistory(current.history, latest.history);
  const topupCode = current.topupCode ?? latest.topupCode ?? null;
  const paymentExpiresAt = current.paymentExpiresAt ?? latest.paymentExpiresAt ?? null;
  if (
    history === current.history &&
    topupCode === current.topupCode &&
    paymentExpiresAt === current.paymentExpiresAt
  ) {
    return current;
  }
  return { ...current, history, topupCode, paymentExpiresAt };
}

/**
 * รวมออเดอร์ที่เพิ่งโหลดเข้ากับที่แสดงอยู่
 * - ข้อมูลเก่ากว่าไม่มีผล เช่น คำตอบของการ poll ที่มาถึงหลังผลการชำระ
 * - seq เท่ากันและสถานะตรงกัน เติมเฉพาะช่องที่ว่าง เช่น รหัสเติมเกมที่ SSE ไม่ได้ส่งมา
 * - ใหม่กว่า สถานะเดินตามประวัติทีละขั้น ขั้นที่ผิด State Machine จะไม่ถูกนำไปใช้
 */
export function reconcileOrder(
  current: OrderDetail,
  latest: OrderDetail,
): { readonly order: OrderDetail; readonly warnings: readonly OrderWarning[] } {
  if (latest.id !== current.id || latest.seq < current.seq) return { order: current, warnings: [] };
  if (latest.seq === current.seq) {
    const order = latest.status === current.status ? fillMissing(current, latest) : current;
    return { order, warnings: [] };
  }

  let state = syncStateOf(current);
  const warnings: OrderWarning[] = [];
  const appliedSeqs = new Set<number>();
  for (const { to, seq, at } of latest.history) {
    if (seq <= current.seq) continue;
    const result = applyOrderEvent(state, { orderId: current.id, status: to, seq, at });
    state = result.state;
    warnings.push(...result.warnings);
    for (const event of result.applied) appliedSeqs.add(event.seq);
  }

  return {
    order: {
      ...latest,
      status: state.status,
      seq: state.lastSeq,
      history: [
        ...fillHistory(current.history, latest.history),
        ...latest.history.filter(({ seq }) => appliedSeqs.has(seq)),
      ],
      paymentExpiresAt: latest.paymentExpiresAt ?? current.paymentExpiresAt,
      topupCode: state.status === "COMPLETED" ? (latest.topupCode ?? current.topupCode) : null,
    },
    warnings,
  };
}

/* ---------- event จาก SSE ---------- */

type SyncedFields = Pick<OrderSummary, "id" | "status" | "seq">;

/** ออเดอร์ที่แสดงอยู่ พร้อม event ที่มาก่อนเวลาและยังรอตัวก่อนหน้า */
export interface LiveOrder<T extends SyncedFields> {
  readonly order: T;
  readonly deferred: readonly OrderEvent[];
}

function syncStateOf(order: SyncedFields, deferred: readonly OrderEvent[] = []): OrderSyncState {
  return { orderId: order.id, status: order.status, lastSeq: order.seq, deferred };
}

export interface LiveUpdate<T extends SyncedFields> {
  readonly live: LiveOrder<T>;
  /** event ที่มีผลจริง ใช้ประกาศให้ผู้ใช้ทราบ */
  readonly applied: readonly OrderEvent[];
  readonly warnings: readonly OrderWarning[];
  /** ข้อมูลอาจไม่ครบ ให้โหลดจาก API ใหม่ */
  readonly needsResync: boolean;
}

/** `onApplied` ใช้ปรับช่องอื่นตามสถานะใหม่ เช่น ต่อประวัติ */
export function applyEvents<T extends SyncedFields>(
  live: LiveOrder<T>,
  events: readonly OrderEvent[],
  onApplied: (order: T, event: OrderEvent) => T = (order) => order,
): LiveUpdate<T> {
  let { order } = live;
  let state = syncStateOf(order, live.deferred);
  const applied: OrderEvent[] = [];
  const warnings: OrderWarning[] = [];
  let skipped = false;
  for (const event of events) {
    const result = applyOrderEvent(state, event);
    state = result.state;
    applied.push(...result.applied);
    warnings.push(...result.warnings);
    skipped ||= result.needsResync;
    for (const item of result.applied) order = { ...onApplied(order, item), status: item.status, seq: item.seq };
  }
  if (order.seq !== state.lastSeq) order = { ...order, seq: state.lastSeq };
  const unchanged = order === live.order && state.deferred === live.deferred;
  return {
    live: unchanged ? live : { order, deferred: state.deferred },
    applied,
    warnings,
    needsResync: skipped && (state.deferred.length > 0 || applied.length > 0),
  };
}

/** ต่อประวัติด้วยข้อมูลจาก event รหัสเติมเกมต้องโหลดจาก API เพราะ event ไม่มี */
export function extendHistory(order: OrderDetail, { status, seq, at, reason }: OrderEvent): OrderDetail {
  return {
    ...order,
    history: [
      ...order.history,
      { from: order.status, to: status, seq, at, ...(reason === undefined ? {} : { reason }) },
    ],
    topupCode: null,
  };
}

/* ---------- แถวในตาราง (ไม่มีประวัติ) ---------- */

/** ไปถึงได้โดยผ่านกี่ขั้นก็ได้ */
export function isReachable(from: OrderStatus, to: OrderStatus): boolean {
  return orderStatuses.some((next) => canTransition(from, next) && (next === to || isReachable(next, to)));
}

/**
 * รวมแถวที่เพิ่งโหลดกับแถวเดิม แถวไม่มีประวัติจึงตรวจว่าสถานะใหม่ไปถึงได้จากสถานะเดิม
 * แล้วนำ event ที่ค้างรออยู่มาลองใหม่
 */
export function mergeSummary(live: LiveOrder<OrderSummary>, latest: OrderSummary): LiveUpdate<OrderSummary> {
  const { order: current } = live;
  if (latest.id !== current.id || latest.seq <= current.seq) {
    return { live, applied: [], warnings: [], needsResync: false };
  }
  const legal = latest.status === current.status || isReachable(current.status, latest.status);
  const result = applyEvents(
    { order: legal ? latest : { ...current, seq: latest.seq }, deferred: [] },
    live.deferred.filter(({ seq }) => seq > latest.seq),
  );
  if (legal) return result;
  const warning: OrderWarning = {
    code: "ILLEGAL_TRANSITION",
    orderId: current.id,
    seq: latest.seq,
    from: current.status,
    to: latest.status,
  };
  return { ...result, warnings: [warning, ...result.warnings] };
}
