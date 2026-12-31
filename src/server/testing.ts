import { NextRequest } from "next/server";
import { afterEach, beforeEach, vi } from "vitest";
import { createSession, SESSION_COOKIE } from "./session";
import { signToken } from "./signing";
import { getStore } from "./store";

/** ใช้ในเทสต์เท่านั้น: เรียก Route Handler ตรงๆ กับ memory store ที่ว่างเปล่าทุกข้อ */
export function setupApiTest(): void {
  beforeEach(async () => {
    vi.stubEnv("SESSION_SECRET", "test-secret-".repeat(4));
    vi.stubEnv("DEV_REVIEW_KEY", "test-review-key");
    // ต้องใช้ memory เสมอ แม้เครื่องจะตั้ง env ของ Redis ไว้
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
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
}

interface RequestOptions {
  readonly body?: unknown;
  readonly headers?: Record<string, string>;
  /** Login ด้วยอีเมลนี้ */
  readonly as?: string;
}

export function apiRequest(
  method: "GET" | "POST",
  path: string,
  { body, headers = {}, as }: RequestOptions = {},
): NextRequest {
  const cookie = as
    ? { cookie: `${SESSION_COOKIE}=${signToken("session", createSession(as), Date.now() + 60_000)}` }
    : undefined;
  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: { ...headers, ...cookie },
    body: body === undefined || typeof body === "string" ? body : JSON.stringify(body),
  });
}

export async function errorCode(response: Response): Promise<string> {
  return (await response.json()).error.code;
}
