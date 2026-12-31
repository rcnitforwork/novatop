/** กฎสถานะออเดอร์ตามโจทย์ข้อ 3.2 และการรับ event จาก SSE ตามข้อ 3.3 */

export const orderStatuses = [
  "PENDING_PAYMENT",
  "PAID",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
  "EXPIRED",
  "CANCELLED",
  "REFUNDED",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];

const transitions: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_PAYMENT: ["PAID", "EXPIRED", "CANCELLED", "FAILED"],
  PAID: ["PROCESSING", "REFUNDED"],
  PROCESSING: ["COMPLETED", "FAILED"],
  COMPLETED: ["REFUNDED"],
  FAILED: ["REFUNDED"],
  EXPIRED: [],
  CANCELLED: [],
  REFUNDED: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return transitions[from].includes(to);
}

/** ผู้ใช้ยกเลิกเองได้เฉพาะตอนที่ยังไม่ชำระเงิน */
export function canCancel(status: OrderStatus): boolean {
  return status === "PENDING_PAYMENT";
}

export function isTerminal(status: OrderStatus): boolean {
  return transitions[status].length === 0;
}

/** COMPLETED และ FAILED ยังต้องฟัง SSE ต่อ เพราะไป REFUNDED ได้ */
export function isSseActive(status: OrderStatus): boolean {
  return !isTerminal(status);
}

export interface OrderEvent {
  readonly orderId: string;
  readonly status: OrderStatus;
  /** เพิ่มขึ้นเสมอต่อออเดอร์ */
  readonly seq: number;
  /** ISO 8601 UTC */
  readonly at: string;
  readonly reason?: string;
}

export interface OrderSyncState {
  readonly orderId: string;
  readonly status: OrderStatus;
  readonly lastSeq: number;
  /** event ที่ยังใช้ไม่ได้เพราะรอ event ก่อนหน้า เรียงตาม seq จากน้อยไปมาก */
  readonly deferred: readonly OrderEvent[];
}

export type OrderWarningCode =
  | "INVALID_SEQ"
  | "ILLEGAL_TRANSITION"
  | "TRANSITION_DEFERRED"
  | "DEFERRED_OVERFLOW";

export interface OrderWarning {
  readonly code: OrderWarningCode;
  readonly orderId: string;
  readonly seq: number;
  readonly from: OrderStatus;
  readonly to: OrderStatus;
}

type EventOutcome =
  | { readonly outcome: "applied" | "deferred" | "rejected" }
  | {
      readonly outcome: "ignored";
      readonly ignoredReason:
        | "WRONG_ORDER"
        | "INVALID_SEQ"
        | "DUPLICATE"
        | "OUT_OF_ORDER";
    };

export type ApplyOrderEventResult = EventOutcome & {
  readonly state: OrderSyncState;
  /** event ที่มีผลจริงในรอบนี้ตามลำดับ ใช้แจ้งเตือนและต่อ timeline */
  readonly applied: readonly OrderEvent[];
  /** ให้ผู้เรียกบันทึกเอง เพราะฟังก์ชันนี้ไม่มี side effect */
  readonly warnings: readonly OrderWarning[];
  /**
   * ข้อมูลฝั่ง client อาจไม่ครบ ให้ดึงสถานะและประวัติล่าสุดจาก API เพราะ
   * - มี event ค้างรออยู่ (เป็น true จนกว่าจะหมด) หรือ
   * - รอบนี้ใช้ event ที่ seq กระโดด ประวัติระหว่างทางจึงขาด (เป็น true เฉพาะรอบนี้)
   */
  readonly needsResync: boolean;
};

export const MAX_DEFERRED = 20;

/** รับ event หนึ่งตัวและคืน state ใหม่ โดยไม่แก้ state เดิม */
export function applyOrderEvent(
  state: OrderSyncState,
  event: OrderEvent,
): ApplyOrderEventResult {
  const warnings: OrderWarning[] = [];
  const applied: OrderEvent[] = [];
  let current = state;
  let skippedSeq = false;

  const warn = (code: OrderWarningCode, target: OrderEvent) => {
    warnings.push({
      code,
      orderId: current.orderId,
      seq: target.seq,
      from: current.status,
      to: target.status,
    });
  };
  const finish = (outcome: EventOutcome): ApplyOrderEventResult => ({
    ...outcome,
    state: current,
    applied,
    warnings,
    needsResync: skippedSeq || current.deferred.length > 0,
  });
  /** ขยับ lastSeq และล้าง event ที่ค้างรออยู่ซึ่งเก่ากว่าหรือเท่ากับ seq ใหม่ */
  const advance = (seq: number, status: OrderStatus) => {
    current = {
      ...current,
      status,
      lastSeq: seq,
      deferred: current.deferred.filter((item) => item.seq > seq),
    };
  };
  const tryConsume = (target: OrderEvent): "applied" | "rejected" | null => {
    if (canTransition(current.status, target.status)) {
      // เชื่อ seq ที่สูงกว่า จึงใช้ได้แม้เลขจะกระโดด
      if (target.seq !== current.lastSeq + 1) skippedSeq = true;
      advance(target.seq, target.status);
      applied.push(target);
      return "applied";
    }
    if (target.seq === current.lastSeq + 1) {
      // ไม่มี event ก่อนหน้าให้รอแล้ว จึงผิดกฎแน่นอน
      warn("ILLEGAL_TRANSITION", target);
      advance(target.seq, current.status);
      return "rejected";
    }
    return null;
  };

  if (event.orderId !== state.orderId) {
    return finish({ outcome: "ignored", ignoredReason: "WRONG_ORDER" });
  }
  if (!Number.isSafeInteger(event.seq) || event.seq < 0) {
    warn("INVALID_SEQ", event);
    return finish({ outcome: "ignored", ignoredReason: "INVALID_SEQ" });
  }
  if (
    event.seq === state.lastSeq ||
    state.deferred.some((item) => item.seq === event.seq)
  ) {
    return finish({ outcome: "ignored", ignoredReason: "DUPLICATE" });
  }
  if (event.seq < state.lastSeq) {
    return finish({ outcome: "ignored", ignoredReason: "OUT_OF_ORDER" });
  }

  const outcome = tryConsume(event);
  if (outcome) {
    // ทุกครั้งที่ใช้ event ได้หนึ่งตัว ให้เริ่มไล่ตัวที่ค้างใหม่จาก seq ต่ำสุด
    while (current.deferred.some((item) => tryConsume(item) !== null));
    return finish({ outcome });
  }

  // seq กระโดดและ transition ยังผิด: อาจมี event กลางทางที่ยังมาไม่ถึง
  warn("TRANSITION_DEFERRED", event);
  const deferred = [...current.deferred, event].sort((a, b) => a.seq - b.seq);
  if (deferred.length > MAX_DEFERRED) {
    // ทิ้งตัวที่เก่าที่สุด เพราะ seq ที่สูงกว่าน่าเชื่อถือกว่า
    const [oldest, ...rest] = deferred;
    warn("DEFERRED_OVERFLOW", oldest);
    current = { ...current, deferred: rest };
  } else {
    current = { ...current, deferred };
  }
  return finish({ outcome: "deferred" });
}
