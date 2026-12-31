/** การเรียก API จากเบราว์เซอร์: แยกชนิด error และลองใหม่ให้เองเมื่อเหมาะสม */

export const errorKinds = ["network", "server", "validation", "rateLimit"] as const;
export type ErrorKind = (typeof errorKinds)[number];

export class RequestError extends Error {
  override readonly name = "RequestError";

  constructor(
    readonly kind: ErrorKind,
    /** เช่น "429 RATE_LIMITED" ไม่มีเมื่อติดต่อ server ไม่ได้ */
    readonly code?: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(code ?? kind);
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
  const code =
    typeof body === "object" && body !== null && "error" in body &&
    typeof body.error === "object" && body.error !== null && "code" in body.error
      ? String(body.error.code)
      : "";
  return new RequestError(
    kindFromStatus(response.status),
    `${response.status} ${code}`.trim(),
    parseRetryAfter(response.headers.get("Retry-After"), Date.now()),
  );
}

const MAX_RETRIES = 2;
const BACKOFF_MS = 500;
/** นานกว่านี้ให้ผู้ใช้เห็นเวลาที่เหลือและกดเอง ดีกว่ารอเงียบๆ */
const MAX_AUTO_WAIT_SECONDS = 5;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * GET เท่านั้น เพราะลองใหม่ให้เองสูงสุด 2 ครั้ง
 * 500 รอเพิ่มขึ้นทีละเท่า ส่วน 429 รอตาม Retry-After
 */
export async function getJson(url: string, wait: (ms: number) => Promise<void> = sleep): Promise<unknown> {
  for (let attempt = 0; ; attempt += 1) {
    let error: RequestError;
    try {
      const response = await fetch(url);
      if (response.ok) return await response.json();
      error = await toRequestError(response);
    } catch {
      error = new RequestError("network");
    }

    const seconds = error.retryAfterSeconds ?? 0;
    const retryable = error.kind === "server" || (error.kind === "rateLimit" && seconds <= MAX_AUTO_WAIT_SECONDS);
    if (!retryable || attempt >= MAX_RETRIES) throw error;
    await wait(Math.max(seconds * 1000, BACKOFF_MS * 2 ** attempt));
  }
}
