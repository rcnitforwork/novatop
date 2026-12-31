import { describe, expect, it } from "vitest";
import { en } from "@/i18n/dictionaries/en";
import {
  calculatePrice,
  couponErrorCodes,
  formatOrderId,
  maskPlayerId,
  mulDivHalfUp,
  parseBahtToSatang,
  paymentMethods,
  type PaymentMethod,
} from "./pricing";

type Row = [
  subtotal: string,
  coupon: string | undefined,
  method: PaymentMethod,
  discount: string,
  afterDiscount: string,
  fee: string,
  total: string,
  vat: string,
];

describe("calculatePrice: ตัวเลขที่คำนวณไว้ล่วงหน้า (บาท)", () => {
  it.each<Row>([
    ["999.00", "SAVE10", "CARD", "50.00", "949.00", "23.73", "972.73", "63.64"],
    ["999.00", "SAVE10", "PROMPTPAY", "50.00", "949.00", "0.00", "949.00", "62.08"],
    ["999.00", "SAVE10", "WALLET", "50.00", "949.00", "9.49", "958.49", "62.70"],
    ["84.60", undefined, "WALLET", "0.00", "84.60", "5.00", "89.60", "5.86"],
    ["349.00", undefined, "CARD", "0.00", "349.00", "8.73", "357.73", "23.40"],
    ["1049.00", "SAVE10", "CARD", "50.00", "999.00", "24.98", "1023.98", "66.99"],
    ["1048.95", "SAVE10", "CARD", "50.00", "998.95", "24.97", "1023.92", "66.99"],
    ["199.99", "SAVE10", "PROMPTPAY", "20.00", "179.99", "0.00", "179.99", "11.78"],
    ["100.00", "SAVE10", "PROMPTPAY", "10.00", "90.00", "0.00", "90.00", "5.89"],
    ["200.00", "FLAT30", "PROMPTPAY", "30.00", "170.00", "0.00", "170.00", "11.12"],
    ["84.60", "ONEUSE", "PROMPTPAY", "20.00", "64.60", "0.00", "64.60", "4.23"],
    // ส่วนลดมากกว่าราคา: ยอดหลังหักเป็น 0 แต่ Wallet ยังคิดขั้นต่ำ
    ["15.00", "ONEUSE", "PROMPTPAY", "15.00", "0.00", "0.00", "0.00", "0.00"],
    ["15.00", "ONEUSE", "CARD", "15.00", "0.00", "0.00", "0.00", "0.00"],
    ["15.00", "ONEUSE", "WALLET", "15.00", "0.00", "5.00", "5.00", "0.33"],
  ])("%s + %s + %s", (subtotal, couponCode, paymentMethod, discount, afterDiscount, fee, total, vat) => {
    expect(
      calculatePrice({ subtotal: parseBahtToSatang(subtotal), couponCode, paymentMethod }),
    ).toEqual({
      ok: true,
      breakdown: {
        subtotal: parseBahtToSatang(subtotal),
        discount: parseBahtToSatang(discount),
        afterDiscount: parseBahtToSatang(afterDiscount),
        fee: parseBahtToSatang(fee),
        total: parseBahtToSatang(total),
        vatIncluded: parseBahtToSatang(vat),
      },
    });
  });
});

describe("calculatePrice: คูปอง", () => {
  const discountOf = (subtotal: number, couponCode: string) => {
    const result = calculatePrice({ subtotal, couponCode, paymentMethod: "PROMPTPAY" });
    return result.ok ? result.breakdown.discount : result.error;
  };

  it.each([
    [9999, "SAVE10", "COUPON_MIN_NOT_MET"],
    [10000, "SAVE10", 1000],
    [19999, "FLAT30", "COUPON_MIN_NOT_MET"],
    [20000, "FLAT30", 3000],
  ])("ขอบยอดขั้นต่ำ: %s + %s = %s", (subtotal, coupon, expected) => {
    expect(discountOf(subtotal, coupon)).toBe(expected);
  });

  it.each([
    [10004, 1000],
    [10005, 1001],
    [49994, 4999],
    [49995, 5000],
    [50000, 5000],
    [50010, 5000],
  ])("SAVE10 ปัดเศษก่อนใช้เพดาน: %s ลด %s", (subtotal, expected) => {
    expect(discountOf(subtotal, "SAVE10")).toBe(expected);
  });

  it.each([1, 99900])("EXPIRED ตอบ error เสมอ (%s)", (subtotal) => {
    expect(discountOf(subtotal, "EXPIRED")).toBe("COUPON_EXPIRED");
  });

  it.each(["NOPE", "", "save10", "toString", "__proto__"])("ไม่รู้จักรหัส %j", (code) => {
    expect(discountOf(99900, code)).toBe("COUPON_NOT_FOUND");
  });

  it("ONEUSE ใช้ได้ครั้งเดียวต่อผู้ใช้", () => {
    const input = { subtotal: 8460, couponCode: "ONEUSE", paymentMethod: "PROMPTPAY" } as const;
    expect(calculatePrice({ ...input, couponUsedByUser: false }).ok).toBe(true);
    expect(calculatePrice({ ...input, couponUsedByUser: true })).toEqual({
      ok: false,
      error: "COUPON_ALREADY_USED",
    });
  });

  it("couponUsedByUser ไม่มีผลกับคูปองที่ใช้ซ้ำได้", () => {
    expect(
      calculatePrice({
        subtotal: 99900,
        couponCode: "SAVE10",
        paymentMethod: "CARD",
        couponUsedByUser: true,
      }).ok,
    ).toBe(true);
  });
});

describe("calculatePrice: ค่าธรรมเนียมและขอบเขต", () => {
  it.each([
    [50000, 500],
    [50049, 500],
    [50050, 501],
  ])("Wallet ยอด %s คิด %s", (subtotal, fee) => {
    expect(calculatePrice({ subtotal, paymentMethod: "WALLET" })).toMatchObject({
      breakdown: { fee },
    });
  });

  it.each([-1, 0.5, NaN, Infinity, 2 ** 53])("ปฏิเสธ subtotal %s", (subtotal) => {
    expect(() => calculatePrice({ subtotal, paymentMethod: "PROMPTPAY" })).toThrow(RangeError);
  });

  it("ปฏิเสธเมื่อยอดรวมเกิน safe integer", () => {
    expect(() =>
      calculatePrice({ subtotal: Number.MAX_SAFE_INTEGER, paymentMethod: "CARD" }),
    ).toThrow(RangeError);
  });
});

describe("mulDivHalfUp", () => {
  it.each([
    [1, 1, 2, 1],
    [1, 49, 100, 0],
    [3, 1, 2, 2],
    [0, 7, 107, 0],
    // ราคาขึ้น 5% จาก 999.00 ได้ 1,048.95
    [99900, 105, 100, 104895],
  ])("%s × %s ÷ %s = %s", (value, multiplier, divisor, expected) => {
    expect(mulDivHalfUp(value, multiplier, divisor)).toBe(expected);
  });

  it("แม่นยำแม้ผลคูณระหว่างทางเกิน safe integer", () => {
    expect(mulDivHalfUp(Number.MAX_SAFE_INTEGER, 1000, 1000)).toBe(Number.MAX_SAFE_INTEGER);
  });

  it.each([
    [-1, 1, 1],
    [1, -1, 1],
    [1, 1, 0],
    [1, 1, -1],
    [1.5, 1, 1],
    [Number.MAX_SAFE_INTEGER, 2, 1],
  ])("ปฏิเสธ %s, %s, %s", (value, multiplier, divisor) => {
    expect(() => mulDivHalfUp(value, multiplier, divisor)).toThrow(RangeError);
  });
});

describe("parseBahtToSatang", () => {
  it.each([
    ["84.60", 8460],
    ["99.99", 9999],
    ["1.1", 110],
    ["999", 99900],
    ["0.07", 7],
  ])("%s = %s", (baht, satang) => {
    expect(parseBahtToSatang(baht)).toBe(satang);
  });

  it.each(["", "1,000.00", "1.005", "-1", ".5", "1.", " 1", "1e3", "99999999999999999"])(
    "ปฏิเสธ %j",
    (baht) => {
      expect(() => parseBahtToSatang(baht)).toThrow(RangeError);
    },
  );
});

describe("maskPlayerId", () => {
  it.each([
    ["12345689", "12****89"],
    ["123456", "12****56"],
    ["123456789012", "12****12"],
    ["12345", "****"],
    ["1234567890123", "****"],
    ["12345a89", "****"],
    ["", "****"],
  ])("%j = %s", (playerId, expected) => {
    expect(maskPlayerId(playerId)).toBe(expected);
  });
});

describe("formatOrderId", () => {
  it.each([
    [2587965432159, 458, "ORD-2587965432159-458"],
    [1, 2, "ORD-0000000000001-002"],
  ])("%s, %s = %s", (main, suffix, expected) => {
    expect(formatOrderId(main, suffix)).toBe(expected);
  });

  it.each([
    [10_000_000_000_000, 1],
    [1, 1000],
    [-1, 1],
    [1, 1.5],
  ])("ปฏิเสธ %s, %s", (main, suffix) => {
    expect(() => formatOrderId(main, suffix)).toThrow(RangeError);
  });
});

it("พจนานุกรมมีข้อความครบทุกวิธีชำระและทุก error คูปอง", () => {
  expect(Object.keys(en.paymentMethod)).toEqual([...paymentMethods]);
  expect(Object.keys(en.couponError)).toEqual([...couponErrorCodes]);
});
