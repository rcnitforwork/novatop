import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { redirectAfterLogin } from "./lib/safe-redirect";
import { proxy } from "./proxy";
import { createSession, SESSION_COOKIE } from "./server/session";
import { signToken } from "./server/signing";

function run(path: string) {
  const response = proxy(new NextRequest(`http://localhost${path}`));
  return response.headers.get("location") ?? response.headers.get("x-middleware-rewrite") ?? "next";
}

it.each([
  ["/", "http://localhost/th"],
  ["/games/pixel-kingdom?x=1", "http://localhost/th/games/pixel-kingdom?x=1"],
  ["/th", "next"],
  ["/en/games/pixel-kingdom", "next"],
  ["/en/games/unknown", "http://localhost/en/not-found"],
  ["/th/games/constructor", "http://localhost/th/not-found"],
])("%s -> %s", (path, expected) => expect(run(path)).toBe(expected));

describe("หน้าที่ต้อง Login", () => {
  beforeEach(() => vi.stubEnv("SESSION_SECRET", "test-secret-".repeat(4)));
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    "/en/checkout?game=starfall-legends&package=starfall-legends-1200&step=2",
    "/th/orders?status=PAID&status=FAILED&from=2026-11-01",
    "/en/orders/ORD-2587965432159-458",
    "/th/orders",
  ])("%s ไปหน้า Login ภาษาเดิม แล้วกลับมาที่เดิมครบทั้ง query", (path) => {
    const location = new URL(run(path));
    expect(location.origin).toBe("http://localhost");
    expect(location.pathname).toBe(`${path.slice(0, 3)}/login`);
    expect(redirectAfterLogin(location.searchParams.get("next"), "th")).toBe(path);
  });

  it("CRLF ที่ encode มาไม่กลายเป็น header ใหม่", () => {
    const location = run("/th/orders?q=%0d%0aSet-Cookie:%20a=b");
    expect(location).not.toMatch(/[\r\n]/);
  });

  it("path ที่ไม่มี locale ได้ภาษาไทยก่อนและไม่เสีย query", () => {
    expect(run("/checkout?game=a&package=b")).toBe("http://localhost/th/checkout?game=a&package=b");
  });

  const token = (expiresAt: number) => signToken("session", createSession("mint@example.com"), expiresAt);
  const withCookie = (value: string) =>
    proxy(
      new NextRequest("http://localhost/th/orders", { headers: { cookie: `${SESSION_COOKIE}=${value}` } }),
    ).headers.get("location");

  it("session ที่ใช้ได้ผ่าน ส่วนที่หมดอายุหรือปลอมต้อง Login ใหม่", () => {
    expect(withCookie(token(Date.now() + 60_000))).toBeNull();
    expect(withCookie(token(Date.now() - 1))).toContain("/th/login?next=%2Fth%2Forders");
    expect(withCookie("forged.token")).toContain("/th/login");
  });

  it.each(["/th/login", "/th/ordersx", "/th/games/pixel-kingdom"])("%s ไม่ต้อง Login", (path) =>
    expect(run(path)).toBe("next"),
  );
});
