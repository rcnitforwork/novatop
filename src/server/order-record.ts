import type { OrderDetail } from "@/lib/order";

/**
 * ออเดอร์ที่เก็บฝั่ง server มี Player ID เต็ม
 * ห้ามส่งออกจาก API ตรงๆ ต้องแปลงเป็น OrderSummary หรือ OrderDetail ก่อน
 */
export interface StoredOrder
  extends Omit<OrderDetail, "playerIdMasked" | "total"> {
  /** null คือออเดอร์ seed ซึ่งทุกบัญชีเห็นร่วมกัน */
  readonly ownerId: string | null;
  readonly playerId: string;
  /** เวลา (epoch ms) ที่จะเปลี่ยนสถานะเองครั้งถัดไป null คือไม่เปลี่ยนเอง */
  readonly nextStatusAt: number | null;
  /** ผู้ตรวจเคยใช้ set-status กับออเดอร์นี้ ระบบจำลองจึงต้องไม่ไปขยับซ้อน */
  readonly manualControl?: true;
}
