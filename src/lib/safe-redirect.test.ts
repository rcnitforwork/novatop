import { describe, expect, it } from "vitest";
import { loginHref, parseInternalPath, redirectAfterLogin } from "./safe-redirect";

describe("parseInternalPath", () => {
  it.each([
    "/th",
    "/en/orders",
    "/en/checkout?game=starfall-legends&package=starfall-legends-1200&step=2",
    "/th/orders?status=PAID&status=FAILED&from=2026-11-01#row-3",
    "/th/orders?q=https%3A%2F%2Fevil.com",
  ])("คง locale, query และ hash ของ %s", (path) => expect(parseInternalPath(path)).toBe(path));

  it.each([
    ["เว็บอื่น", "https://evil.com"],
    ["ไม่มี protocol", "//evil.com"],
    ["ไม่มี protocol และมี locale", "//evil.com/th"],
    ["backslash", "/\\evil.com"],
    ["backslash หลัง locale", "/th\\..\\..\\evil.com"],
    ["slash สองตัวหลัง normalize", "/.//evil.com/th"],
    ["ย้อน path ออกไป slash สองตัว", "/th/..//evil.com"],
    ["tab ที่เบราว์เซอร์ตัดทิ้ง", "/\t/evil.com"],
    ["CRLF", "/th\r\nLocation: https://evil.com"],
    ["LF", "/th\n"],
    ["NUL", "/th\0"],
    ["DEL", "/th\x7f"],
    ["อักขระควบคุม C1", "/th\u0085"],
    ["javascript:", "javascript:alert(1)"],
    ["path สัมพัทธ์", "th/orders"],
    ["userinfo", "/@evil.com"],
    ["API", "/api/auth/logout"],
    ["API ผ่าน ..", "/th/../api/auth/logout"],
    ["ไม่มี locale", "/orders"],
    ["หน้า Login เอง", "/th/login?next=/th"],
    ["ยาวเกินไป", `/th?q=${"a".repeat(2_000)}`],
    ["ว่าง", ""],
    ["ส่งมาหลายค่า", ["/th", "//evil.com"]],
    ["ไม่ได้ส่งมา", undefined],
  ])("ปฏิเสธ %s", (_, value) => expect(parseInternalPath(value)).toBeNull());
});

it("ค่าที่ใช้ไม่ได้จะไปหน้าแรกของภาษานั้น", () => {
  expect(redirectAfterLogin("//evil.com", "en")).toBe("/en");
  expect(redirectAfterLogin("/th/orders", "en")).toBe("/th/orders");
});

it.each([
  "/en/checkout?game=starfall-legends&package=starfall-legends-1200",
  "/th/orders?q=ORD-1&status=PAID&status=FAILED",
])("loginHref ใช้ภาษาเดิม และอ่านกลับมาได้ %s", (path) => {
  const url = new URL(loginHref(path), "http://localhost");
  expect(url.pathname).toBe(`${path.slice(0, 3)}/login`);
  expect(redirectAfterLogin(url.searchParams.get("next"), "th")).toBe(path);
});
