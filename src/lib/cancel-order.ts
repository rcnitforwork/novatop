import { orderDetailSchema } from "./api-schemas";
import type { OrderDetail } from "./order";
import { getJson, postJson, RequestError, type RequestOptions } from "./request-error";

export type CancelResult =
  | { readonly type: "cancelled"; readonly order: OrderDetail }
  /** สถานะเปลี่ยนไปก่อน จึงยกเลิกไม่ได้แล้ว */
  | { readonly type: "changed"; readonly order: OrderDetail }
  | { readonly type: "loginRequired" }
  | {
      readonly type: "failed";
      readonly error: RequestError;
      /** สถานะจริงหลังผิดพลาด null คือยังไม่รู้ */
      readonly order: OrderDetail | null;
    };

function toError(caught: unknown): RequestError {
  return caught instanceof RequestError ? caught : new RequestError("server");
}

/** 409 แนบออเดอร์ล่าสุดมาด้วย */
export function orderFromConflict({ details }: RequestError): OrderDetail | null {
  if (typeof details !== "object" || details === null || !("order" in details)) return null;
  const result = orderDetailSchema.safeParse(details.order);
  return result.success ? result.data : null;
}

function settled(order: OrderDetail): CancelResult {
  return { type: order.status === "CANCELLED" ? "cancelled" : "changed", order };
}

/**
 * คำตอบอาจหายทั้งที่ server ยกเลิกไปแล้ว การลองซ้ำจะได้ 409 จึงต้องดูสถานะจริงก่อนบอกว่าไม่สำเร็จ
 * ถ้ายังไม่รู้ผลจะอ่านออเดอร์อีกครั้ง ออเดอร์ที่ยังรอชำระแปลว่ายังไม่ได้ยกเลิก
 */
export async function cancelOrder(
  orderId: string,
  { wait }: Pick<RequestOptions, "wait"> = {},
): Promise<CancelResult> {
  const url = `/api/orders/${orderId}`;
  let error: RequestError;
  try {
    return settled(orderDetailSchema.parse(await postJson(`${url}/cancel`, {}, { wait })));
  } catch (caught) {
    error = toError(caught);
  }
  if (error.apiCode === "UNAUTHENTICATED") return { type: "loginRequired" };
  const conflict = orderFromConflict(error);
  if (conflict) return settled(conflict);
  // server ตอบชัดเจนว่ายังไม่ได้ทำ จึงไม่ต้องถามซ้ำ
  if (error.kind === "rateLimit") return { type: "failed", error, order: null };
  try {
    const order = orderDetailSchema.parse(await getJson(url, wait));
    return order.status === "PENDING_PAYMENT" ? { type: "failed", error, order } : settled(order);
  } catch {
    return { type: "failed", error, order: null };
  }
}
