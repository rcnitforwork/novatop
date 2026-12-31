import { describe, expect, it } from "vitest";
import type { OrderSummary } from "./order";
import { csvCell, orderCsvFileName, orderCsvHeader, orderCsvRow, type OrderCsvText } from "./order-csv";

const text: OrderCsvText = {
  columns: {
    id: "หมายเลข",
    createdAt: "เวลา",
    game: "เกม",
    package: "แพ็กเกจ",
    player: "Player ID",
    nickname: "ชื่อ",
    total: "ยอด",
    status: "สถานะ",
  },
  status: {
    PENDING_PAYMENT: "รอชำระเงิน",
    PAID: "ชำระเงินแล้ว",
    PROCESSING: "กำลังเติม",
    COMPLETED: "สำเร็จ",
    FAILED: "ล้มเหลว",
    EXPIRED: "หมดอายุ",
    CANCELLED: "ยกเลิกแล้ว",
    REFUNDED: "คืนเงินแล้ว",
  },
};
const order: OrderSummary = {
  id: "ORD-2587965432159-458",
  gameSlug: "g",
  gameName: { th: "สตาร์ฟอล", en: "Starfall Legends" },
  packageId: "p",
  packageName: "1,200 Crystals",
  playerIdMasked: "12****89",
  nickname: "MintStar",
  total: 97273,
  status: "COMPLETED",
  seq: 4,
  createdAt: "2026-11-06T08:42:08.000Z",
};

describe("csvCell กันสูตร", () => {
  it.each(["=1+1", "+1", "-1", "@SUM(A1)", " =1+1", "\u00A0=1", "\u200B=1", "\uFEFF@x", "＝1", "-"])("%j ถูกใส่ ' นำหน้า", (value) => {
    expect(csvCell(value).replace(/^"/, "").startsWith("'")).toBe(true);
  });

  it.each(["\t=1", "\tx", "\rx", "\nx"])("%j ถูกใส่ ' และอยู่ในเครื่องหมายคำพูดเมื่อมีการขึ้นบรรทัด", (value) => {
    expect(csvCell(value)).toMatch(/^"?'/);
  });

  it("สูตรที่มีเครื่องหมายคำพูดยังเป็นช่องเดียว", () => {
    expect(csvCell('=HYPERLINK("http://x","a")')).toBe('"\'=HYPERLINK(""http://x"",""a"")"');
  });

  it.each(["MintStar", "a=b", "ORD-2587965432159-458", "12****89", "น้ำใส"])("%j ไม่เปลี่ยน", (value) => {
    expect(csvCell(value)).toBe(value);
  });
});

describe("csvCell ตาม RFC 4180", () => {
  it.each([
    ["1,200 Crystals", '"1,200 Crystals"'],
    ['a"b', '"a""b"'],
    ["a\r\nb", '"a\r\nb"'],
    ["a;=1", '"a;=1"'],
    ["", ""],
  ])("%j -> %j", (value, expected) => expect(csvCell(value)).toBe(expected));
});

describe("ไฟล์ CSV", () => {
  it("หัวตารางขึ้นต้นด้วย BOM และจบด้วย CRLF", () => {
    expect(orderCsvHeader(text)).toBe("\uFEFFหมายเลข,เวลา,เกม,แพ็กเกจ,Player ID,ชื่อ,ยอด,สถานะ\r\n");
  });

  it("แถวใช้เวลาไทย ยอดเป็นบาท และ Player ID ที่ปิดบังแล้ว", () => {
    expect(orderCsvRow(order, text, "th")).toBe(
      'ORD-2587965432159-458,06/11/2026 15:42 น.,สตาร์ฟอล,"1,200 Crystals",12****89,MintStar,972.73,สำเร็จ\r\n',
    );
    expect(orderCsvRow(order, text, "en")).toContain(",06/11/2026 15:42 ICT,Starfall Legends,");
  });

  it("ชื่อไฟล์ใช้วันที่ไทย", () => {
    expect(orderCsvFileName(new Date("2026-12-31T17:05:00Z"))).toBe("novatop-orders-20270101-0005.csv");
  });
});
