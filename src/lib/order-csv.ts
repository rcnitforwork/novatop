import type { Locale } from "@/i18n/config";
import { formatDateTime, satangToDecimal } from "@/i18n/format";
import type { OrderSummary } from "./order";
import type { OrderStatus } from "./state-machine";

/** Excel จะอ่านภาษาไทยผิดถ้าไม่มี BOM */
const UTF8_BOM = "\uFEFF";
const LINE_BREAK = "\r\n";

/**
 * Excel และ Google Sheets มองข้อความที่ขึ้นต้นด้วยอักขระเหล่านี้เป็นสูตร
 * รวมกรณีที่มีช่องว่างหรืออักขระที่มองไม่เห็น (\p{Cf}) นำหน้า และตัวเต็มความกว้างแบบญี่ปุ่น
 */
const FORMULA_START = /^(?:[\t\r\n]|[\s\p{Cf}]*[=+\-@＝＋－＠])/u;

/** ช่องข้อความ: กันสูตรด้วย ' นำหน้า แล้วใส่เครื่องหมายคำพูดตาม RFC 4180 */
export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  // ; ไม่จำเป็นตาม RFC แต่ Excel บางประเทศใช้แยกคอลัมน์ ส่วนหลัง ; จึงอาจกลายเป็นสูตรได้
  return /[",;\r\n]|^\s|\s$/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export interface OrderCsvText {
  readonly columns: Readonly<
    Record<"id" | "createdAt" | "game" | "package" | "player" | "nickname" | "total" | "status", string>
  >;
  readonly status: Readonly<Record<OrderStatus, string>>;
}

const row = (cells: readonly string[]) => cells.join(",") + LINE_BREAK;

export function orderCsvHeader({ columns }: OrderCsvText): string {
  const { id, createdAt, game, package: packageName, player, nickname, total, status } = columns;
  return UTF8_BOM + row([id, createdAt, game, packageName, player, nickname, total, status].map(csvCell));
}

export function orderCsvRow(order: OrderSummary, text: OrderCsvText, locale: Locale): string {
  const time = formatDateTime(order.createdAt, locale);
  return row([
    csvCell(order.id),
    // ต้องมีตัวอักษรต่อท้าย ไม่อย่างนั้น Excel แบบอเมริกันจะสลับวันกับเดือน
    csvCell(locale === "th" ? time : `${time} ICT`),
    csvCell(order.gameName[locale]),
    csvCell(order.packageName),
    csvCell(order.playerIdMasked),
    csvCell(order.nickname),
    // เป็นตัวเลขล้วนเพื่อให้รวมยอดต่อได้
    satangToDecimal(order.total),
    csvCell(text.status[order.status]),
  ]);
}

/** "novatop-orders-20261231-1542.csv" ตามเวลาไทย */
export function orderCsvFileName(now: Date): string {
  const [day, month, year, hour, minute] = formatDateTime(now, "en").split(/\D/);
  return `novatop-orders-${year}${month}${day}-${hour}${minute}.csv`;
}
