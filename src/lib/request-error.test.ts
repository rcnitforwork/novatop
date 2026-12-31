import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getJson,
  kindFromStatus,
  kindFromUnknown,
  parseRetryAfter,
  postJson,
  RequestError,
} from "./request-error";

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

describe("postJson", () => {
  it("ส่ง JSON พร้อม header และส่งชุดเดิมทุกครั้งที่ลองใหม่", async () => {
    const fetchMock = mockFetch(reply(500), reply(201));
    const options = { headers: { "Idempotency-Key": "k1" }, wait: async () => {} };
    await postJson("/x", { a: 1 }, options);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    for (const [, init] of fetchMock.mock.calls as unknown as [string, RequestInit][]) {
      expect(init).toMatchObject({
        method: "POST",
        body: '{"a":1}',
        headers: { "Content-Type": "application/json", "Idempotency-Key": "k1" },
      });
    }
  });

  it("retries: 0 ไม่ลองใหม่ให้เอง", async () => {
    const fetchMock = mockFetch(reply(500), reply(200));
    expect(await failure(postJson("/x", {}, { retries: 0 }))).toMatchObject({ kind: "server" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("แยกรหัสและ details ของ API ให้หน้าจอใช้ต่อ", async () => {
    mockFetch(Response.json({ error: { code: "PRICE_CHANGED", details: { n: 1 } } }, { status: 409 }));
    const error = await failure(postJson("/x", {}));
    expect(error).toMatchObject({ kind: "validation", apiCode: "PRICE_CHANGED", details: { n: 1 } });
  });

  it("ยกเลิกแล้ว throw AbortError ไม่ใช่ network error และไม่ลองต่อ", async () => {
    const controller = new AbortController();
    const fetchMock = mockFetch(reply(500), reply(200));
    const error = await failure(
      postJson("/x", {}, { signal: controller.signal, wait: async () => controller.abort() }),
    );
    expect(error).toMatchObject({ name: "AbortError" });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
});
