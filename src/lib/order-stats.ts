import type { OrderStatus } from "./state-machine";

/** ข้อมูลของกราฟสรุป 30 วัน จาก GET /api/orders/summary */

export const SUMMARY_DAYS = 30;

export interface DailyTopup {
  /** วันที่ตามเวลาไทย "YYYY-MM-DD" */
  readonly date: string;
  /** สตางค์ รวมเฉพาะ COMPLETED */
  readonly total: number;
  /** จำนวนออเดอร์ COMPLETED */
  readonly count: number;
}

export interface OrderStats {
  /** วันแรกและวันสุดท้ายของช่วง (รวมทั้งสองวัน) วันสุดท้ายคือวันของออเดอร์ล่าสุด */
  readonly from: string;
  readonly to: string;
  readonly timeZone: "Asia/Bangkok";
  /** ครบทุกวันในช่วงแม้วันนั้นไม่มียอด เรียงจากเก่าไปใหม่ */
  readonly days: readonly DailyTopup[];
  /** สตางค์ รวมเฉพาะ COMPLETED */
  readonly completedTotal: number;
  /** ทุกสถานะในช่วงเดียวกัน เรียงตาม State Machine */
  readonly statuses: readonly { readonly status: OrderStatus; readonly count: number }[];
  readonly orderCount: number;
}

const TARGET_TICKS = 4;

/** ขีดบนแกนเงินเป็นเลขกลมๆ (1, 2, 5 × 10ⁿ บาท) หน่วยสตางค์ ขีดบนสุดไม่ต่ำกว่าค่าสูงสุด */
export function moneyTicks(max: number): number[] {
  let unit = 100;
  while (unit * 10 * TARGET_TICKS <= max) unit *= 10;
  const step = [unit, unit * 2, unit * 5, unit * 10].find((size) => size * TARGET_TICKS >= max) ?? unit * 10;
  const ticks = [0];
  while (ticks[ticks.length - 1] < max || ticks.length === 1) ticks.push(ticks.length * step);
  return ticks;
}
