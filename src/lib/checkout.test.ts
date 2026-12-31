import { describe, expect, it } from "vitest";
import {
  checkoutDraftSchema,
  createDraft,
  currentQuote,
  editDraft,
  furthestStep,
  isValidPlayerId,
  resolveStep,
  settleFailure,
  startAttempt,
  type CheckoutDraft,
} from "./checkout";
import type { Quote } from "./quote";
import { RequestError } from "./request-error";

const price = { subtotal: 99900, discount: 0, afterDiscount: 99900, fee: 0, total: 99900, vatIncluded: 6536 };
const quote: Quote = {
  quoteId: "q1",
  expiresAt: "2026-11-06T08:42:00.000Z",
  gameSlug: "g",
  packageId: "p",
  paymentMethod: "PROMPTPAY",
  couponCode: null,
  price,
};
const ready: CheckoutDraft = { ...createDraft("g", "p"), playerId: "12345689", nickname: "MintStar", quote };
const attempt = startAttempt(ready, () => "key-1");
const sent: CheckoutDraft = { ...ready, attempt };

it.each([
  ["12345", false],
  ["123456", true],
  ["123456789012", true],
  ["1234567890123", false],
  ["12345a", false],
  ["๑๒๓๔๕๖", false],
])("Player ID %s -> %s", (id, valid) => expect(isValidPlayerId(id)).toBe(valid));

describe("ขั้นตอน", () => {
  it("ข้ามขั้นที่ยังไม่ผ่านด้วย URL ไม่ได้", () => {
    expect(resolveStep(createDraft("g", "p"), "3")).toBe(1);
    expect(resolveStep({ ...ready, quote: null }, "3")).toBe(2);
    expect(resolveStep(ready, "3")).toBe(3);
  });

  it("กลับไปขั้นก่อนหน้าได้ และค่าที่ไม่รู้จักเริ่มที่ขั้น 1", () => {
    expect(resolveStep(ready, "1")).toBe(1);
    for (const value of [null, "0", "4", "02", "x"]) expect(resolveStep(ready, value)).toBe(1);
  });

  it("ระหว่างรอผลการชำระอยู่ขั้น 3 เสมอแม้กด Back", () => expect(resolveStep(sent, "1")).toBe(3));
});

describe("แก้ข้อมูล", () => {
  it("เปลี่ยน Player ID แล้วต้องยืนยันชื่อใหม่ แต่พิมพ์ค่าเดิมไม่ต้อง", () => {
    expect(furthestStep(editDraft(ready, { playerId: "12345698" }))).toBe(1);
    expect(editDraft(ready, { playerId: ready.playerId }).nickname).toBe("MintStar");
  });

  it("เปลี่ยนวิธีชำระหรือคูปองแล้ว quote เดิมใช้ไม่ได้", () => {
    expect(currentQuote(editDraft(ready, { paymentMethod: "WALLET" }))).toBeNull();
    expect(currentQuote(editDraft(ready, { couponCode: "SAVE10" }))).toBeNull();
    expect(currentQuote(ready)).toBe(quote);
  });

  it("แก้ไม่ได้ระหว่างที่ยังไม่รู้ผลการชำระ", () => {
    expect(editDraft(sent, { playerId: "99999999", paymentMethod: "CARD" })).toBe(sent);
  });

  it("เก็บเป็น JSON แล้วอ่านกลับได้เหมือนเดิม", () => {
    expect(checkoutDraftSchema.parse(JSON.parse(JSON.stringify(sent)))).toEqual(sent);
  });
});

describe("Idempotency-Key", () => {
  it("ส่งซ้ำตอนยังไม่รู้ผลใช้ key และ payload เดิม", () => {
    expect(startAttempt(sent, () => "key-2")).toBe(attempt);
  });

  it("ข้อมูลไม่ครบยังส่งไม่ได้", () => {
    expect(startAttempt({ ...ready, nickname: null }, () => "k")).toBeNull();
    expect(startAttempt({ ...ready, quote: null }, () => "k")).toBeNull();
  });

  it.each([
    new RequestError("network"),
    new RequestError("server", "500 INTERNAL_SERVER_ERROR"),
    new RequestError("rateLimit", "429 RATE_LIMITED", 3),
  ])("$kind: ยังไม่รู้ผล เก็บ key ไว้", (error) => {
    expect(settleFailure(sent, error)).toEqual({ draft: sent, failure: { type: "unknown", error } });
  });

  it("session หมดอายุ: เก็บ key ไว้ใช้ต่อหลัง Login", () => {
    const result = settleFailure(sent, new RequestError("validation", "401 UNAUTHENTICATED"));
    expect(result).toEqual({ draft: sent, failure: { type: "loginRequired" } });
  });
});

describe("server ปฏิเสธ: ทิ้ง key และพาไปแก้ให้ถูกขั้น", () => {
  const reject = (code: string, details?: unknown) =>
    settleFailure(sent, new RequestError("validation", code, undefined, details));
  const newQuote = { ...quote, quoteId: "q2", price: { ...price, total: 104895 } };

  it("PRICE_CHANGED ยังไม่ใช้ราคาใหม่จนกว่าผู้ใช้จะยืนยัน", () => {
    const { draft, failure } = reject("409 PRICE_CHANGED", {
      oldPrice: price,
      newPrice: newQuote.price,
      quote: newQuote,
    });
    expect(failure).toEqual({ type: "priceChanged", oldPrice: price, newPrice: newQuote.price, quote: newQuote });
    expect(draft).toEqual(ready);
    const confirmed = startAttempt(editDraft(draft, { quote: newQuote }), () => "key-2");
    expect(confirmed).toMatchObject({ idempotencyKey: "key-2", payload: { quoteId: "q2" } });
  });

  it("QUOTE_EXPIRED ยอดเท่าเดิมใช้ quote ใหม่ได้เลย แต่ยอดต่างกันต้องถามก่อน", () => {
    const same = { ...quote, quoteId: "q2" };
    expect(reject("409 QUOTE_EXPIRED", { quote: same })).toEqual({
      draft: { ...ready, quote: same },
      failure: { type: "quoteRenewed" },
    });
    expect(reject("409 QUOTE_EXPIRED", { quote: newQuote })).toMatchObject({
      draft: { quote, attempt: null },
      failure: { type: "priceChanged", oldPrice: price },
    });
  });

  it("คูปองใช้ไม่ได้: เอาคูปองออกและกลับขั้น 2", () => {
    const { draft, failure } = reject("422 COUPON_ALREADY_USED");
    expect(failure).toEqual({ type: "couponRejected", code: "COUPON_ALREADY_USED" });
    expect(resolveStep(draft, "3")).toBe(2);
  });

  it("ไม่พบผู้เล่น: กลับขั้น 1", () => {
    const { draft, failure } = reject("404 PLAYER_NOT_FOUND");
    expect(failure.type).toBe("playerRejected");
    expect(resolveStep(draft, "3")).toBe(1);
  });

  it.each([
    ["409 PACKAGE_SOLD_OUT", "packageUnavailable"],
    ["422 QUOTE_INVALID", "quoteRejected"],
    ["422 QUOTE_MISMATCH", "quoteRejected"],
    ["409 PRICE_CHANGED", "quoteRejected"],
    ["409 QUOTE_EXPIRED", "quoteRejected"],
  ])("%s ที่ไม่มี details -> %s", (code, type) => {
    const { draft, failure } = reject(code);
    expect(failure.type).toBe(type);
    expect(draft).toMatchObject({ attempt: null, quote: null, playerId: "12345689" });
  });
});
