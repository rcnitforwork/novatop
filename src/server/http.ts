import { connection, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getStore } from "./store";

const MIN_LATENCY_MS = 200;
const MAX_LATENCY_MS = 1500;
const CHAOS_SERVER_ERROR_RATE = 0.15;
const CHAOS_RATE_LIMIT_RATE = 0.05;

export interface ApiErrorBody {
  readonly error: {
    readonly code: string;
    /** สำหรับนักพัฒนา หน้าจอต้องเลือกข้อความจาก code เพื่อให้ตรงภาษา */
    readonly message: string;
    readonly details?: unknown;
  };
}

interface ApiErrorOptions {
  readonly details?: unknown;
  readonly retryAfterSeconds?: number;
}

export class ApiError extends Error {
  override readonly name = "ApiError";

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly options: ApiErrorOptions = {},
  ) {
    super(message);
  }
}

function errorResponse(error: ApiError): NextResponse<ApiErrorBody> {
  const { details, retryAfterSeconds } = error.options;
  return NextResponse.json(
    {
      error: {
        code: error.code,
        message: error.message,
        ...(details === undefined ? {} : { details }),
      },
    },
    {
      status: error.status,
      headers:
        retryAfterSeconds === undefined ? {} : { "Retry-After": String(retryAfterSeconds) },
    },
  );
}

export function validationError(error: z.ZodError): ApiError {
  return new ApiError(422, "VALIDATION_ERROR", "Request is invalid", {
    details: z.flattenError(error),
  });
}

/** อ่าน JSON และตรวจด้วย schema: ไม่ใช่ JSON ตอบ 400, ข้อมูลไม่ถูกต้องตอบ 422 */
export async function readJson<T>(request: NextRequest, schema: z.ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Request body must be valid JSON");
  }
  const result = schema.safeParse(body);
  if (!result.success) throw validationError(result.error);
  return result.data;
}

/** ค่าที่ส่งซ้ำได้ รองรับทั้ง `name=a&name=b` และ `name[]=a&name[]=b` */
export function readList(params: URLSearchParams, name: string): string[] {
  return [...params.getAll(name), ...params.getAll(`${name}[]`)].filter((value) => value !== "");
}

/** ตรวจ query string โดยถือว่าค่าว่างคือไม่ได้ส่งมา */
export function parseQuery<T>(
  params: URLSearchParams,
  schema: z.ZodType<T>,
  listNames: readonly string[] = [],
): T {
  const input: Record<string, unknown> = {};
  for (const [name, value] of params) if (value !== "") input[name] = value;
  for (const name of listNames) input[name] = readList(params, name);

  const result = schema.safeParse(input);
  if (!result.success) throw validationError(result.error);
  return result.data;
}

/** null คือ request นี้ไม่โดน Chaos Mode */
export function pickChaosError(random: () => number): ApiError | null {
  const roll = random();
  if (roll < CHAOS_SERVER_ERROR_RATE) {
    return new ApiError(500, "INTERNAL_SERVER_ERROR", "Simulated server error (chaos mode)");
  }
  if (roll < CHAOS_SERVER_ERROR_RATE + CHAOS_RATE_LIMIT_RATE) {
    return new ApiError(429, "RATE_LIMITED", "Simulated rate limit (chaos mode)", {
      retryAfterSeconds: 2 + Math.floor(random() * 4),
    });
  }
  return null;
}

export function pickLatencyMs(random: () => number): number {
  return MIN_LATENCY_MS + Math.floor(random() * (MAX_LATENCY_MS - MIN_LATENCY_MS + 1));
}

export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  // รายละเอียดอยู่ใน log ของ server เท่านั้น
  console.error("[api] Unexpected error", error);
  return new ApiError(500, "INTERNAL_SERVER_ERROR", "Unexpected server error");
}

type RouteHandler<Context> = (request: NextRequest, context: Context) => Promise<Response>;

interface ApiRouteOptions {
  /** dev endpoint ปิดไว้ ไม่อย่างนั้นคำสั่งปิด Chaos Mode อาจโดนสุ่มให้ล้มเหลวเอง */
  readonly chaos?: boolean;
}

/** ครอบทุก Route Handler: หน่วงเวลา, Chaos Mode, รูปแบบ error เดียวกัน และห้าม cache */
export function apiRoute<Context = unknown>(
  handler: RouteHandler<Context>,
  { chaos = true }: ApiRouteOptions = {},
): RouteHandler<Context> {
  return async (request, context) => {
    // อยู่นอก try เพราะตอน build Next ใช้จุดนี้หยุด prerender ห้ามจับเป็น error ของ API
    await connection();
    await new Promise((resolve) => setTimeout(resolve, pickLatencyMs(Math.random)));

    let response: Response;
    try {
      if (chaos && (await getStore().getSettings()).chaos) {
        // เกิดก่อน handler เสมอ request ที่โดนจึงยังไม่ได้เปลี่ยนข้อมูลใดๆ
        const chaosError = pickChaosError(Math.random);
        if (chaosError) throw chaosError;
      }
      response = await handler(request, context);
    } catch (error) {
      response = errorResponse(toApiError(error));
    }
    if (!response.headers.has("Cache-Control")) {
      response.headers.set("Cache-Control", "private, no-store");
    }
    return response;
  };
}
