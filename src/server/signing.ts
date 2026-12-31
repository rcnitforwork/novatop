import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { getSessionSecret } from "./env";

/**
 * token ที่เซ็นด้วย HMAC ตรวจได้จากทุก instance โดยไม่ต้องเก็บใน store
 * ข้อมูลข้างในถูกเซ็นแต่ไม่ได้เข้ารหัส ใครถือ token ก็อ่านได้ จึงห้ามใส่ความลับ
 */

/** แยกตามงาน เพื่อไม่ให้เอา token ของงานหนึ่งไปใช้กับอีกงาน */
export type TokenPurpose = "session" | "quote";

function hmac(purpose: string, value: string): Buffer {
  return createHmac("sha256", getSessionSecret()).update(`${purpose}\n${value}`).digest();
}

/** เทียบแบบใช้เวลาเท่ากันเสมอ เพื่อไม่ให้เดาค่าจากเวลาที่ตอบ */
export function safeEqual(a: string, b: string): boolean {
  // แปลงเป็น digest ก่อน เพราะ timingSafeEqual ต้องการความยาวเท่ากัน
  return timingSafeEqual(hmac("compare", a), hmac("compare", b));
}

/** รหัสแทนข้อมูลส่วนตัว ค่าเดิมได้รหัสเดิม แต่ย้อนกลับหรือเดาไม่ได้ถ้าไม่มี secret */
export function pseudonymize(value: string): string {
  return hmac("pseudonym", value).toString("base64url").slice(0, 22);
}

const envelopeSchema = z.object({ expiresAt: z.number(), data: z.unknown() });

export function signToken(purpose: TokenPurpose, data: unknown, expiresAt: number): string {
  const body = Buffer.from(JSON.stringify({ expiresAt, data })).toString("base64url");
  return `${body}.${hmac(purpose, body).toString("base64url")}`;
}

export type VerifyResult<T> =
  | { readonly ok: true; readonly data: T; readonly expired: boolean }
  | { readonly ok: false };

/** token ที่หมดอายุยังคืนข้อมูลให้ ผู้เรียกต้องดู `expired` เองเสมอ */
export function verifyToken<T>(
  purpose: TokenPurpose,
  token: string,
  schema: z.ZodType<T>,
  now: number = Date.now(),
): VerifyResult<T> {
  const [body, signature, ...rest] = token.split(".");
  if (!body || !signature || rest.length > 0) return { ok: false };
  if (!safeEqual(signature, hmac(purpose, body).toString("base64url"))) return { ok: false };

  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return { ok: false };
  }
  const envelope = envelopeSchema.safeParse(json);
  if (!envelope.success) return { ok: false };
  // ลายเซ็นถูกต้องแต่ข้อมูลอาจเป็นรูปแบบเก่าจาก deploy ก่อนหน้า
  const data = schema.safeParse(envelope.data.data);
  if (!data.success) return { ok: false };
  return { ok: true, data: data.data, expired: envelope.data.expiresAt <= now };
}
