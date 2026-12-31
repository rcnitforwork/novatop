import { SUMMARY_DAYS, type OrderStats } from "@/lib/order-stats";
import { orderStatuses } from "@/lib/state-machine";
import type { StoredOrder } from "../order-record";
import type { Session } from "../session";
import { allOrdersOf } from "./orders";

const DAY_MS = 86_400_000;
/** ไทยไม่มี daylight saving จึงบวกคงที่ได้ */
const BANGKOK_OFFSET_MS = 7 * 3_600_000;

/** ลำดับวันตามเวลาไทย นับจาก 1970-01-01 */
const bangkokDay = (at: number) => Math.floor((at + BANGKOK_OFFSET_MS) / DAY_MS);
const dateOf = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

function toSatang(total: bigint): number {
  const value = Number(total);
  if (!Number.isSafeInteger(value)) throw new RangeError("Order total is too large");
  return value;
}

type Counted = Pick<StoredOrder, "createdAt" | "status" | "price">;

/** ช่วงจบที่ออเดอร์ล่าสุด ไม่ใช่วันนี้ เพราะข้อมูลจำลองมีวันที่คงที่ กราฟจึงไม่ว่างเมื่อเวลาผ่านไป */
export function summarizeOrders(orders: readonly Counted[], now: number): OrderStats {
  const dated = orders.map((order) => ({ order, day: bangkokDay(Date.parse(order.createdAt)) }));
  const lastDay = dated.length === 0 ? bangkokDay(now) : dated.reduce((last, { day }) => Math.max(last, day), -Infinity);
  const firstDay = lastDay - SUMMARY_DAYS + 1;

  const totals = Array.from({ length: SUMMARY_DAYS }, () => ({ total: BigInt(0), count: 0 }));
  const counts = new Map(orderStatuses.map((status) => [status, 0]));
  let completedTotal = BigInt(0);
  let orderCount = 0;
  for (const { order, day } of dated) {
    if (day < firstDay) continue;
    orderCount += 1;
    counts.set(order.status, (counts.get(order.status) ?? 0) + 1);
    if (order.status !== "COMPLETED") continue;
    const amount = BigInt(order.price.total);
    const slot = totals[day - firstDay];
    slot.total += amount;
    slot.count += 1;
    completedTotal += amount;
  }

  return {
    from: dateOf(firstDay),
    to: dateOf(lastDay),
    timeZone: "Asia/Bangkok",
    days: totals.map(({ total, count }, index) => ({
      date: dateOf(firstDay + index),
      total: toSatang(total),
      count,
    })),
    completedTotal: toSatang(completedTotal),
    statuses: orderStatuses.map((status) => ({ status, count: counts.get(status) ?? 0 })),
    orderCount,
  };
}

export async function getOrderSummary(session: Session): Promise<OrderStats> {
  return summarizeOrders(await allOrdersOf(session), Date.now());
}
