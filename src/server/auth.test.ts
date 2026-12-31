import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { POST as logout } from "@/app/api/auth/logout/route";
import { POST as requestCode } from "@/app/api/auth/otp/request/route";
import { POST as verifyCode } from "@/app/api/auth/otp/verify/route";
import { ConfigError, getSessionSecret } from "./env";
import { apiRoute, pickChaosError, pickLatencyMs } from "./http";
import { parseSession, readSession, SESSION_COOKIE } from "./session";
import { pseudonymize, safeEqual, signToken, verifyToken } from "./signing";
import { getStore } from "./store";

const EMAIL = "mint@example.com";
const dataSchema = z.object({ value: z.string() });

function post(body: unknown, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest("http://localhost/api/test", {
    method: "POST",
    headers,
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

async function errorCode(response: Response): Promise<string> {
  return (await response.json()).error.code;
}

beforeEach(async () => {
  vi.stubEnv("SESSION_SECRET", "test-secret-".repeat(4));
  // เทสต์นี้ต้องใช้ memory เสมอ แม้เครื่องจะตั้ง env ของ Redis ไว้
  for (const name of [
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "KV_REST_API_URL",
    "KV_REST_API_TOKEN",
  ]) {
    vi.stubEnv(name, "");
  }
  // หน่วงขั้นต่ำ 200 ms เพื่อให้เทสต์เร็ว
  vi.spyOn(Math, "random").mockReturnValue(0);
  await getStore().reset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("token ที่เซ็นแล้ว", () => {
  const token = () => signToken("quote", { value: "ก" }, 1000);

  it("อ่านข้อมูลกลับได้ และบอกว่าหมดอายุเมื่อถึงเวลา", () => {
    expect(verifyToken("quote", token(), dataSchema, 999)).toEqual({
      ok: true,
      data: { value: "ก" },
      expired: false,
    });
    expect(verifyToken("quote", token(), dataSchema, 1000)).toMatchObject({ expired: true });
  });

  it("ปฏิเสธ token ที่ถูกแก้ ใช้ผิดงาน เซ็นด้วย secret อื่น หรือผิดรูปแบบ", () => {
    const [body, signature] = token().split(".");
    const forged = Buffer.from(
      JSON.stringify({ expiresAt: 9e15, data: { value: "x" } }),
    ).toString("base64url");
    for (const bad of [`${forged}.${signature}`, `${body}.AAAA`, body, "", ".", "a.b.c"]) {
      expect(verifyToken("quote", bad, dataSchema, 0)).toEqual({ ok: false });
    }
    expect(verifyToken("session", token(), dataSchema, 0)).toEqual({ ok: false });
    expect(verifyToken("quote", token(), z.object({ other: z.string() }), 0)).toEqual({
      ok: false,
    });

    const original = token();
    vi.stubEnv("SESSION_SECRET", "another-secret-".repeat(4));
    expect(verifyToken("quote", original, dataSchema, 0)).toEqual({ ok: false });
  });

  it("safeEqual และ pseudonymize", () => {
    expect([safeEqual("a", "a"), safeEqual("a", "b"), safeEqual("a", "aa")]).toEqual([
      true,
      false,
      false,
    ]);
    expect(pseudonymize(EMAIL)).toBe(pseudonymize(EMAIL));
    expect(pseudonymize(EMAIL)).not.toContain("mint");
  });

  it("ไม่มี SESSION_SECRET หรือสั้นเกินไปต้อง throw", () => {
    expect(() => getSessionSecret({ NODE_ENV: "test" })).toThrow(ConfigError);
    expect(() => getSessionSecret({ NODE_ENV: "test", SESSION_SECRET: "short" })).toThrow(
      ConfigError,
    );
  });
});

describe("latency และ chaos", () => {
  it("หน่วง 200–1,500 ms", () => {
    expect([pickLatencyMs(() => 0), pickLatencyMs(() => 0.999999)]).toEqual([200, 1500]);
  });

  it("500 ราว 15% และ 429 ราว 5% โดย 429 มีเวลารอเสมอ", () => {
    const count = 10_000;
    let index = 0;
    const errors = Array.from({ length: count }, (_, step) => {
      index = 0;
      // ค่าแรกไล่ให้ทั่วช่วง 0–1 ส่วนค่าถัดไปใช้เลือกเวลารอ
      return pickChaosError(() => (index++ === 0 ? step / count : 0.5));
    });
    expect(errors.filter((error) => error?.status === 500)).toHaveLength(1500);
    const limited = errors.filter((error) => error?.status === 429);
    expect(limited).toHaveLength(500);
    expect(limited.every((error) => (error?.options.retryAfterSeconds ?? 0) >= 1)).toBe(true);
  });

  it("เปิด chaos แล้ว handler ไม่ถูกเรียกเมื่อโดนสุ่ม แต่ route ที่ยกเว้นยังทำงาน", async () => {
    await getStore().setChaos(true);
    const handler = vi.fn(async () => NextResponse.json({ ok: true }));

    const failed = await apiRoute(handler)(post({}), undefined);
    expect([failed.status, handler.mock.calls.length]).toEqual([500, 0]);

    const exempt = await apiRoute(handler, { chaos: false })(post({}), undefined);
    expect([exempt.status, handler.mock.calls.length]).toEqual([200, 1]);
  });

  it("429 มี header Retry-After", async () => {
    await getStore().setChaos(true);
    vi.spyOn(Math, "random").mockReturnValue(0.17);
    const response = await apiRoute(async () => NextResponse.json({}))(post({}), undefined);
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
  });

  it("error ที่ไม่คาดคิดไม่เผยรายละเอียดให้ client และห้าม cache", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await apiRoute(async () => {
      throw new Error("redis password leaked");
    })(post({}), undefined);
    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.text()).not.toContain("password");
    expect(log).toHaveBeenCalledOnce();
  });
});

describe("Login ด้วย OTP", () => {
  async function login(headers: Record<string, string> = {}) {
    await requestCode(post({ email: EMAIL }), undefined);
    return verifyCode(post({ email: ` ${EMAIL.toUpperCase()} `, otp: "123456" }, headers), undefined);
  }

  it("สำเร็จแล้วได้ cookie แบบ httpOnly ที่อ่าน session กลับได้", async () => {
    const response = await login();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: { email: EMAIL } });

    const cookie = response.headers.get("Set-Cookie") ?? "";
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=lax/i);
    expect(cookie).not.toMatch(/Secure/i);

    const value = cookie.split(";")[0].slice(SESSION_COOKIE.length + 1);
    const request = post({}, { cookie: `${SESSION_COOKIE}=${value}` });
    expect(readSession(request)).toEqual({ userId: pseudonymize(EMAIL), email: EMAIL });
    expect(parseSession(`${value}x`)).toBeNull();
    expect(parseSession(undefined)).toBeNull();
  });

  it("บน HTTPS cookie เป็น Secure", async () => {
    const response = await login({ "x-forwarded-proto": "https" });
    expect(response.headers.get("Set-Cookie")).toMatch(/Secure/i);
  });

  it("session หมดอายุแล้วใช้ไม่ได้", () => {
    const expired = signToken("session", { userId: "u", email: EMAIL }, Date.now() - 1);
    expect(parseSession(expired)).toBeNull();
  });

  it("ขอรหัสซ้ำเร็วเกินไปได้ 429 พร้อม Retry-After", async () => {
    const first = await requestCode(post({ email: EMAIL }), undefined);
    expect(await first.json()).toEqual({ expiresInSeconds: 300, resendAfterSeconds: 30 });
    const second = await requestCode(post({ email: EMAIL }), undefined);
    expect(second.status).toBe(429);
    expect(Number(second.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(await errorCode(second)).toBe("OTP_COOLDOWN");
  });

  it("รหัสผิด 5 ครั้งแล้วล็อก", async () => {
    await requestCode(post({ email: EMAIL }), undefined);
    const attempt = (otp: string) => verifyCode(post({ email: EMAIL, otp }), undefined);
    const first = await attempt("123450");
    expect(first.status).toBe(401);
    expect(first.headers.get("Set-Cookie")).toBeNull();
    expect((await first.json()).error).toMatchObject({
      code: "OTP_INCORRECT",
      details: { attemptsLeft: 4 },
    });
    for (let count = 0; count < 4; count += 1) await attempt("000000");
    const locked = await attempt("123456");
    expect([locked.status, await errorCode(locked)]).toEqual([403, "OTP_LOCKED"]);
  });

  it("ยังไม่ได้ขอรหัส ใช้รหัสถูกก็ Login ไม่ได้", async () => {
    const response = await verifyCode(post({ email: EMAIL, otp: "123456" }), undefined);
    expect([response.status, await errorCode(response)]).toEqual([410, "OTP_EXPIRED"]);
  });

  it("ข้อมูลผิดรูปแบบ", async () => {
    const invalidEmail = await requestCode(post({ email: "mint@" }), undefined);
    expect(invalidEmail.status).toBe(422);
    expect((await invalidEmail.json()).error.details.fieldErrors).toHaveProperty("email");
    const shortOtp = await verifyCode(post({ email: EMAIL, otp: "12345" }), undefined);
    expect(shortOtp.status).toBe(422);
    const notJson = await requestCode(post("{"), undefined);
    expect([notJson.status, await errorCode(notJson)]).toEqual([400, "INVALID_JSON"]);
  });

  it("Logout ลบ cookie", async () => {
    const response = await logout(post({}), undefined);
    expect(response.status).toBe(204);
    expect(response.headers.get("Set-Cookie")).toMatch(new RegExp(`^${SESSION_COOKIE}=;.*Max-Age=0`, "i"));
  });
});
