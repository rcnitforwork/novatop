/**
 * เวลาของ server โดยประมาณ ใช้กับการนับถอยหลังที่ server เป็นผู้กำหนดเวลาสิ้นสุด
 * นาฬิกาของเครื่องผู้ใช้อาจผิดหลายนาที จึงเทียบกับ header Date ของทุก response
 */

/** header Date ละเอียดแค่วินาที และมีเวลาเดินทางของ response ต่างกันไม่เกินนี้จึงถือว่าตรง */
const TOLERANCE_MS = 2_000;

let offsetMs = 0;

export function recordServerTime(dateHeader: string | null, now: number = Date.now()): void {
  const serverTime = dateHeader === null ? NaN : Date.parse(dateHeader);
  if (Number.isNaN(serverTime)) return;
  const measured = serverTime - now;
  // ไม่ขยับทุก response เพื่อไม่ให้ตัวเลขนับถอยหลังกระโดดไปมา
  if (Math.abs(measured - offsetMs) > TOLERANCE_MS) offsetMs = measured;
}

export function serverNow(): number {
  return Date.now() + offsetMs;
}
