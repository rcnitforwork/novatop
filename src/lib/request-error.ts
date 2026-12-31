/** การเรียก API จากเบราว์เซอร์: แยกชนิด error และลองใหม่ให้เองเมื่อเหมาะสม */

import { recordServerTime } from "./server-clock";

export const errorKinds = ["network", "server", "validation", "rateLimit"] as const;
export type ErrorKind = (typeof errorKinds)[number];

let lastSerial = 0;

export class RequestError extends Error {
  override readonly name = "RequestError";
  /** ไม่ซ้ำกันทุกครั้ง ใช้เป็น key เพื่อให้หน้าจอเริ่มนับถอยหลังใหม่แม้เป็น error ชนิดเดิม */
  readonly serial = (lastSerial += 1);

  constructor(
    readonly kind: ErrorKind,
    /** เช่น "429 RATE_LIMITED" ไม่มีเมื่อติดต่อ server ไม่ได้ */
    readonly code?: string,
    readonly retryAfterSeconds?: number,
    /** รูปแบบขึ้นกับ code ผู้ใช้ต้องตรวจด้วย schema เอง */
    readonly details?: unknown,
  ) {
    super(code ?? kind);
  }

  /** รหัสจาก API ที่ไม่มีเลขสถานะนำหน้า เช่น "RATE_LIMITED" */
  get apiCode(): string | undefined {
    return this.code?.split(" ")[1];
  }
}

export function kindFromStatus(status: number): ErrorKind {
  if (status === 429) return "rateLimit";
  return status >= 500 ? "server" : "validation";
}

/** error ที่ไม่รู้ที่มา เช่นที่ error.tsx ได้รับ */
export function kindFromUnknown(error: unknown, online: boolean): ErrorKind {
  if (!online) return "network";
  return error instanceof RequestError ? error.kind : "server";
}

/** Retry-After เป็นได้ทั้งจำนวนวินาทีและวันที่ */
export function parseRetryAfter(value: string | null, now: number): number | undefined {
  if (!value) return undefined;
  if (/^\d+$/.test(value)) return Number(value);
  const at = Date.parse(value);
  return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - now) / 1000));
}

async function toRequestError(response: Response): Promise<RequestError> {
  const body: unknown = await response.json().catch(() => null);
  let code = "";
  let details: unknown;
  if (typeof body === "object" && body !== null && "error" in body) {
    const { error } = body;
    if (typeof error === "object" && error !== null) {
      if ("code" in error) code = String(error.code);
      if ("details" in error) details = error.details;
    }
  }
  return new RequestError(
    kindFromStatus(response.status),
    `${response.status} ${code}`.trim(),
    parseRetryAfter(response.headers.get("Retry-After"), Date.now()),
    details,
  );
}

const MAX_RETRIES = 2;
const BACKOFF_MS = 500;
/** นานกว่านี้ให้ผู้ใช้เห็นเวลาที่เหลือและกดเอง ดีกว่ารอเงียบๆ */
const MAX_AUTO_WAIT_SECONDS = 5;
/** ถ้าไม่จำกัด เน็ตที่ค้างจะทำให้ปุ่มหมุนไม่จบ */
const TIMEOUT_MS = 20_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface RequestOptions {
  /** เมื่อถูกยกเลิกจะ throw AbortError ผู้เรียกควรดู `signal.aborted` แล้วไม่ทำอะไรต่อ */
  readonly signal?: AbortSignal;
  /** จำนวนครั้งที่ลองใหม่ให้เอง */
  readonly retries?: number;
  readonly wait?: (ms: number) => Promise<void>;
}

/** 500 รอเพิ่มขึ้นทีละเท่า ส่วน 429 รอตาม Retry-After */
async function requestJson(
  url: string,
  init: RequestInit | undefined,
  { signal, retries = MAX_RETRIES, wait = sleep }: RequestOptions,
): Promise<unknown> {
  for (let attempt = 0; ; attempt += 1) {
    signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    let error: RequestError;
    try {
      const response = await fetch(url, {
        ...init,
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      recordServerTime(response.headers.get("Date"));
      if (response.ok) return await response.json();
      error = await toRequestError(response);
    } catch {
      signal?.throwIfAborted();
      error = new RequestError("network");
    }

    const seconds = error.retryAfterSeconds ?? 0;
    const retryable = error.kind === "server" || (error.kind === "rateLimit" && seconds <= MAX_AUTO_WAIT_SECONDS);
    if (!retryable || attempt >= retries) throw error;
    await wait(Math.max(seconds * 1000, BACKOFF_MS * 2 ** attempt));
  }
}

export function getJson(
  url: string,
  wait: (ms: number) => Promise<void> = sleep,
  options: Omit<RequestOptions, "wait"> = {},
): Promise<unknown> {
  return requestJson(url, undefined, { ...options, wait });
}

/**
 * ลองใหม่ให้เองเหมือน GET จึงใช้ได้กับ endpoint ที่เรียกซ้ำแล้วไม่มีผลเพิ่มเท่านั้น
 * endpoint อื่นต้องส่ง `retries: 0` หรือมี Idempotency-Key
 */
export function postJson(
  url: string,
  body: unknown,
  { headers, ...options }: RequestOptions & { readonly headers?: Record<string, string> } = {},
): Promise<unknown> {
  return requestJson(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
    },
    options,
  );
}
