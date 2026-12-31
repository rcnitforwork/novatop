import type { LocalizedText } from "./game";
import type { PaymentMethod, PriceBreakdown } from "./pricing";
import type { OrderStatus } from "./state-machine";

export function isOrderId(value: unknown): value is string {
  return typeof value === "string" && /^ORD-\d{13}-\d{3}$/.test(value);
}

/** รูปแบบออเดอร์ที่ API ส่งให้ client จึงมีเฉพาะ Player ID ที่ปิดบังแล้ว */

export interface OrderHistoryEntry {
  /** null คือตอนสร้างออเดอร์ */
  readonly from: OrderStatus | null;
  readonly to: OrderStatus;
  readonly seq: number;
  /** ISO 8601 UTC */
  readonly at: string;
  readonly reason?: string;
}

export interface OrderSummary {
  readonly id: string;
  readonly gameSlug: string;
  readonly gameName: LocalizedText;
  readonly packageId: string;
  readonly packageName: string;
  readonly playerIdMasked: string;
  readonly nickname: string;
  /** สตางค์ */
  readonly total: number;
  readonly status: OrderStatus;
  /** seq ล่าสุดของออเดอร์ ใช้เป็นจุดเริ่มต้นของการรับ event จาก SSE */
  readonly seq: number;
  readonly createdAt: string;
}

export interface OrderDetail extends OrderSummary {
  readonly paymentMethod: PaymentMethod;
  readonly couponCode: string | null;
  readonly price: PriceBreakdown;
  readonly history: readonly OrderHistoryEntry[];
  /** null คือออเดอร์นี้ไม่มีกำหนดหมดอายุ */
  readonly paymentExpiresAt: string | null;
  /** มีเฉพาะเมื่อสถานะเป็น COMPLETED */
  readonly topupCode: string | null;
}

/** ล้มเหลวได้ทั้งก่อนและหลังตัดเงิน จึงต้องดูจากประวัติ ห้ามเดาจากสถานะล่าสุด */
export function wasCharged({ history }: Pick<OrderDetail, "history">): boolean {
  return history.some(({ to }) => to === "PAID");
}

export interface OrderList {
  readonly items: readonly OrderSummary[];
  /** จำนวนออเดอร์ทั้งหมดที่ตรงเงื่อนไข */
  readonly total: number;
  /** เริ่มจาก 1 */
  readonly page: number;
  readonly limit: number;
  readonly pageCount: number;
}
