import { afterEach, describe, expect, it } from "vitest";
import { hasLocale } from "./config";
import { en } from "./dictionaries/en";
import { th } from "./dictionaries/th";
import { fillTemplate, formatBaht, formatCountdown, formatDateTime, formatNumber } from "./format";
import { getLocaleFromPathname, localizePath, stripLocale } from "./routing";

describe("hasLocale", () => {
  it.each(["th", "en"])("ยอมรับ %s", (value) => {
    expect(hasLocale(value)).toBe(true);
  });

  it.each(["fr", "TH", "", "toString", undefined])("ปฏิเสธ %s", (value) => {
    expect(hasLocale(value)).toBe(false);
  });
});

describe("routing", () => {
  it.each([
    ["/th", "th"],
    ["/en/games/starfall-legends", "en"],
    ["/en?q=star", "en"],
    ["/th#top", "th"],
    ["/", undefined],
    ["/thailand", undefined],
    ["/games/th", undefined],
  ])("getLocaleFromPathname(%s) = %s", (path, expected) => {
    expect(getLocaleFromPathname(path)).toBe(expected);
  });

  it.each([
    ["/th", "/"],
    ["/th/", "/"],
    ["/th?q=star", "/?q=star"],
    ["/en/orders?status=PAID#row", "/orders?status=PAID#row"],
    ["/orders", "/orders"],
    ["/thailand", "/thailand"],
  ])("stripLocale(%s) = %s", (path, expected) => {
    expect(stripLocale(path)).toBe(expected);
  });

  it.each([
    ["/", "/en"],
    ["/?q=star", "/en?q=star"],
    ["/orders", "/en/orders"],
    ["/thailand", "/en/thailand"],
    ["/th", "/en"],
    ["/th/orders?status=PAID&status=FAILED#row", "/en/orders?status=PAID&status=FAILED#row"],
    ["/en/orders", "/en/orders"],
  ])("localizePath(%s, en) = %s", (path, expected) => {
    expect(localizePath(path, "en")).toBe(expected);
  });
});

describe("dictionaries", () => {
  function leaves(value: object, prefix = ""): [string, unknown][] {
    return Object.entries(value).flatMap(([key, child]) =>
      typeof child === "object" && child !== null
        ? leaves(child, `${prefix}${key}.`)
        : [[`${prefix}${key}`, child] as [string, unknown]],
    );
  }

  it("ทั้งสองภาษามี key เดียวกันและไม่มีข้อความว่าง", () => {
    expect(leaves(en).map(([key]) => key)).toEqual(leaves(th).map(([key]) => key));
    for (const [key, text] of [...leaves(th), ...leaves(en)]) {
      expect(text, key).toEqual(expect.stringMatching(/\S/));
    }
  });

  it("ป้ายเมนูหน้าแรกแยกตามภาษา", () => {
    expect(th.nav.home).toBe("หน้าแรก");
    expect(en.nav.home).toBe("Catalog");
  });
});

it.each([
  [900, "15:00"],
  [899, "14:59"],
  [9, "00:09"],
  [0, "00:00"],
])("formatCountdown(%i) = %s", (seconds, expected) => expect(formatCountdown(seconds)).toBe(expected));

describe("formatBaht", () => {
  it.each([
    [0, "฿0.00"],
    [-0, "฿0.00"],
    [5, "฿0.05"],
    [8460, "฿84.60"],
    [102398, "฿1,023.98"],
    [-5000, "-฿50.00"],
    [-102398, "-฿1,023.98"],
    [Number.MAX_SAFE_INTEGER, "฿90,071,992,547,409.91"],
  ])("%s สตางค์ = %s ทั้งสองภาษา", (satang, expected) => {
    expect(formatBaht(satang, "th")).toBe(expected);
    expect(formatBaht(satang, "en")).toBe(expected);
  });

  it.each([0.5, NaN, Infinity, 2 ** 53])("ปฏิเสธ %s", (satang) => {
    expect(() => formatBaht(satang, "th")).toThrow(RangeError);
  });
});

it("formatNumber คั่นหลักพัน", () => {
  expect([formatNumber(10000, "th"), formatNumber(32, "en")]).toEqual(["10,000", "32"]);
});

it("fillTemplate แทนค่าตามชื่อ และคงตัวแปรที่ไม่รู้จักไว้", () => {
  const values = { shown: "12", total: "$& 32" };
  expect(fillTemplate("{shown} จาก {total} {toString} {x}", values)).toBe("12 จาก $& 32 {toString} {x}");
});

describe("formatDateTime", () => {
  const originalTimeZone = process.env.TZ;

  afterEach(() => {
    if (originalTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = originalTimeZone;
  });

  it("แสดงตามรูปแบบของแต่ละภาษา", () => {
    expect(formatDateTime("2026-11-06T08:42:07Z", "th")).toBe("06/11/2026 15:42 น.");
    expect(formatDateTime("2026-11-06T08:42:07Z", "en")).toBe("06/11/2026 15:42");
  });

  it("แสดงวินาทีได้", () => {
    expect(formatDateTime("2026-11-06T08:42:07Z", "th", { withSeconds: true })).toBe(
      "06/11/2026 15:42:07 น.",
    );
  });

  it("หลังเที่ยงคืนเป็น 00 และข้ามไปวันถัดไป", () => {
    expect(formatDateTime("2026-11-05T17:05:00Z", "th")).toBe("06/11/2026 00:05 น.");
  });

  it("ข้ามปีตามเวลาไทย", () => {
    expect(formatDateTime(new Date("2026-12-31T17:00:00Z"), "en")).toBe("01/01/2027 00:00");
  });

  it.each([
    ["America/Los_Angeles", 480],
    ["Pacific/Auckland", -780],
  ])("ไม่เปลี่ยนตาม timezone ของเครื่อง (%s)", (timeZone, offset) => {
    process.env.TZ = timeZone;
    const date = new Date("2026-11-06T08:42:00Z");
    // ยืนยันว่า timezone ของเครื่องเปลี่ยนจริง ไม่ใช่ผ่านเพราะ TZ ไม่มีผล
    expect(date.getTimezoneOffset()).toBe(offset);
    expect(formatDateTime(date, "th")).toBe("06/11/2026 15:42 น.");
  });

  it("ปฏิเสธวันที่ที่อ่านไม่ได้", () => {
    expect(() => formatDateTime("not-a-date", "th")).toThrow(RangeError);
  });
});
