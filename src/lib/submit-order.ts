import { orderDetailSchema } from "./api-schemas";
import {
  settleFailure,
  startAttempt,
  type CheckoutDraft,
  type OrderAttempt,
  type SubmitFailure,
} from "./checkout";
import type { OrderDetail } from "./order";
import { postJson, RequestError, type RequestOptions } from "./request-error";

/** การลองใหม่ให้เองปลอดภัย เพราะทุกครั้งใช้ key และ payload ชุดเดียวกัน */
async function placeOrder(attempt: OrderAttempt, options: RequestOptions): Promise<OrderDetail> {
  const body = await postJson("/api/orders", attempt.payload, {
    ...options,
    headers: { "Idempotency-Key": attempt.idempotencyKey },
  });
  const order = orderDetailSchema.safeParse(body);
  // ออเดอร์อาจถูกสร้างแล้วแต่อ่านคำตอบไม่ได้ ถือว่ายังไม่รู้ผล
  if (!order.success) throw new RequestError("server");
  return order.data;
}

export interface DraftAccess {
  readonly read: () => CheckoutDraft;
  readonly write: (draft: CheckoutDraft) => void;
}

export type SubmitResult = { readonly type: "created"; readonly order: OrderDetail } | SubmitFailure;

/**
 * บันทึก key ก่อนส่งเสมอ ถ้า refresh หรือเน็ตหลุดระหว่างรอ ครั้งต่อไปจะใช้ key เดิมและได้ออเดอร์เดิม
 * ผู้เรียกต้องกันการเรียกซ้อนกัน และลบ draft เมื่อได้ออเดอร์แล้ว
 */
export async function submitOrder(
  draft: DraftAccess,
  createKey: () => string = () => crypto.randomUUID(),
  options: RequestOptions = {},
): Promise<SubmitResult> {
  for (let renewed = false; ; renewed = true) {
    const attempt = startAttempt(draft.read(), createKey);
    if (!attempt) return { type: "quoteRejected" };
    draft.write({ ...draft.read(), attempt });
    try {
      return { type: "created", order: await placeOrder(attempt, options) };
    } catch (caught) {
      const error = caught instanceof RequestError ? caught : new RequestError("server");
      const settled = settleFailure(draft.read(), error);
      draft.write(settled.draft);
      if (settled.failure.type !== "quoteRenewed") return settled.failure;
      // ต่ออายุให้ครั้งเดียว กันการวนไม่จบ
      if (renewed) return { type: "quoteRejected" };
    }
  }
}
