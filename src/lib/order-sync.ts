import type { OrderDetail } from "./order";
import { applyOrderEvent, type OrderSyncState, type OrderWarning } from "./state-machine";

/**
 * รวมออเดอร์ที่เพิ่งโหลดเข้ากับที่แสดงอยู่
 * - ข้อมูลเก่ากว่า (seq ไม่มากกว่าเดิม) ไม่มีผล เช่น คำตอบของการ poll ที่มาถึงหลังผลการชำระ
 * - สถานะเดินตามประวัติทีละขั้น ขั้นที่ผิด State Machine จะไม่ถูกนำไปใช้
 */
export function reconcileOrder(
  current: OrderDetail,
  latest: OrderDetail,
): { readonly order: OrderDetail; readonly warnings: readonly OrderWarning[] } {
  if (latest.id !== current.id || latest.seq <= current.seq) return { order: current, warnings: [] };

  let state: OrderSyncState = {
    orderId: current.id,
    status: current.status,
    lastSeq: current.seq,
    deferred: [],
  };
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
      history: latest.history.filter(({ seq }) => seq <= current.seq || appliedSeqs.has(seq)),
      topupCode: state.status === "COMPLETED" ? latest.topupCode : null,
    },
    warnings,
  };
}
