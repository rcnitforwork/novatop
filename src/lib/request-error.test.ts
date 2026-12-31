import { afterEach, describe, expect, it, vi } from "vitest";
import { getJson, kindFromStatus, kindFromUnknown, parseRetryAfter, RequestError } from "./request-error";

const reply = (status: number, code = "X", headers: Record<string, string> = {}) =>
  Response.json(status < 400 ? { ok: true } : { error: { code } }, { status, headers });

function mockFetch(...replies: (Response | Error)[]) {
  const fetchMock = vi.fn(async () => {
    const next = replies.shift();
    if (!next || next instanceof Error) throw next ?? new Error("unexpected request");
    return next;
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

const failure = (promise: Promise<unknown>) =>
  promise.then(
    () => null,
    (error: unknown) => error as RequestError,
  );

afterEach(() => vi.unstubAllGlobals());

describe("แยกชนิด error", () => {
  it.each([[429, "rateLimit"], [500, "server"], [503, "server"], [404, "validation"], [422, "validation"]] as const)(
    "%i -> %s",
    (status, kind) => expect(kindFromStatus(status)).toBe(kind),
  );

  it("ออฟไลน์เป็น network เสมอ และ error ที่ไม่รู้จักเป็น server", () => {
    expect(kindFromUnknown(new Error("x"), false)).toBe("network");
    expect(kindFromUnknown(new Error("x"), true)).toBe("server");
    expect(kindFromUnknown(new RequestError("rateLimit"), true)).toBe("rateLimit");
  });

  it("Retry-After เป็นวินาที, วันที่ หรือค่าที่ใช้ไม่ได้", () => {
    const now = Date.parse("2026-11-06T08:42:00Z");
    expect(parseRetryAfter("3", now)).toBe(3);
    expect(parseRetryAfter("Fri, 06 Nov 2026 08:42:10 GMT", now)).toBe(10);
    expect(parseRetryAfter("Fri, 06 Nov 2026 08:41:00 GMT", now)).toBe(0);
    expect(parseRetryAfter("soon", now)).toBeUndefined();
    expect(parseRetryAfter(null, now)).toBeUndefined();
  });
});

describe("getJson", () => {
  it("500 ลองใหม่ให้เองโดยรอนานขึ้น", async () => {
    mockFetch(reply(500), reply(500), reply(200));
    const wait = vi.fn(async () => {});
    expect(await getJson("/x", wait)).toEqual({ ok: true });
    expect(wait.mock.calls).toEqual([[500], [1000]]);
  });

  it("ลองครบแล้วยังไม่ผ่าน ส่ง error ออกมา", async () => {
    const fetchMock = mockFetch(reply(500, "INTERNAL_SERVER_ERROR"), reply(500), reply(500, "LAST"));
    const error = await failure(getJson("/x", async () => {}));
    expect(error).toMatchObject({ kind: "server", code: "500 LAST" });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("429 รอตาม Retry-After ไม่ยิงซ้ำก่อนเวลา", async () => {
    mockFetch(reply(429, "RATE_LIMITED", { "Retry-After": "4" }), reply(200));
    const wait = vi.fn(async () => {});
    await getJson("/x", wait);
    expect(wait.mock.calls).toEqual([[4000]]);
  });

  it("429 ที่ต้องรอนานไม่ลองเอง แต่บอกเวลาให้หน้าจอนับถอยหลัง", async () => {
    const fetchMock = mockFetch(reply(429, "RATE_LIMITED", { "Retry-After": "60" }));
    const error = await failure(getJson("/x", async () => {}));
    expect(error).toMatchObject({ kind: "rateLimit", retryAfterSeconds: 60, code: "429 RATE_LIMITED" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("ต่อไม่ได้และข้อมูลผิดไม่ลองซ้ำ", async () => {
    const fetchMock = mockFetch(new TypeError("Failed to fetch"), reply(422, "INVALID_CURSOR"));
    expect(await failure(getJson("/x", async () => {}))).toMatchObject({ kind: "network" });
    expect(await failure(getJson("/x", async () => {}))).toMatchObject({ kind: "validation" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("server ตอบ error ที่ไม่ใช่ JSON ก็ยังแยกชนิดได้", async () => {
    mockFetch(new Response("<html>", { status: 404 }));
    expect(await failure(getJson("/x", async () => {}))).toMatchObject({ kind: "validation", code: "404" });
  });
});
