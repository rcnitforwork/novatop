import { describe, expect, it } from "vitest";
import {
  emptyOrderFilters,
  nextSort,
  parseOrderFilters,
  parseOrderSearch,
  toOrderParams,
} from "./order-query";

const parse = (query: string) => parseOrderFilters(new URLSearchParams(query));

describe("parseOrderSearch", () => {
  it.each(["123456", "12345689", "123456789012", " 1234 5689 ", "12345689-"])(
    "ไม่รับ %j เพราะอาจเป็น Player ID",
    (input) => expect(parseOrderSearch(input)).toEqual({ ok: false, reason: "playerId" }),
  );

  it.each([
    ["", ""],
    ["458", "458"],
    ["12345", "12345"],
    ["ord-12345689", "ORD-12345689"],
    ["2587965432159", "2587965432159"],
    ["5432159-458", "5432159-458"],
    [" ORD-2587965432159-458 ", "ORD-2587965432159-458"],
  ])("รับ %j", (input, q) => expect(parseOrderSearch(input)).toEqual({ ok: true, q }));

  it.each(["mint@example.com", "MintStar", "ORD-123-45", "12345678901234"])(
    "ไม่รับ %j เพราะไม่ใช่ส่วนของ Order ID",
    (input) => expect(parseOrderSearch(input)).toEqual({ ok: false, reason: "format" }),
  );
});

describe("ตัวกรองใน URL", () => {
  it("แปลงไปกลับแล้วได้ค่าเดิม", () => {
    const query = "q=ORD-25879&status=PENDING_PAYMENT&status=FAILED&from=2026-11-01&to=2026-11-06&sort=-total";
    expect(toOrderParams(parse(query)).toString()).toBe(query);
  });

  it("ค่าเริ่มต้นไม่อยู่ใน URL", () => {
    expect(toOrderParams(emptyOrderFilters).toString()).toBe("");
    expect(parse("")).toEqual(emptyOrderFilters);
  });

  it("Player ID หรืออีเมลใน URL ถูกทิ้ง", () => {
    expect(parse("q=12345689").q).toBe("");
    expect(parse("q=mint%40example.com").q).toBe("");
  });

  it("ข้ามค่าที่ไม่รู้จัก", () => {
    expect(parse("status=HACKED&from=2026-02-30&to=0202-01-01&sort=-password")).toEqual(emptyOrderFilters);
  });

  it("สลับช่วงวันที่ที่กลับด้าน", () => {
    expect(parse("from=2026-11-06&to=2026-11-01")).toMatchObject({ from: "2026-11-01", to: "2026-11-06" });
  });
});

it("กดหัวคอลัมน์ซ้ำคือกลับทิศ", () => {
  const total = nextSort(emptyOrderFilters.sort, "total");
  expect(total).toEqual({ column: "total", descending: true });
  expect(nextSort(total, "total").descending).toBe(false);
  expect(nextSort(total, "id").descending).toBe(false);
});
