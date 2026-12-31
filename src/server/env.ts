import { z } from "zod";

/** อ่าน env ตอนใช้งานจริง ไม่ใช่ตอน import เพื่อให้ build ได้โดยไม่ต้องมี secret */

export class ConfigError extends Error {
  override readonly name = "ConfigError";
}

export interface RedisConfig {
  readonly url: string;
  readonly token: string;
}

const redisSchema = z.object({ url: z.url(), token: z.string().min(1) });

/** null คือไม่ได้ตั้งค่า Redis ไว้ ถ้าตั้งไว้ไม่ครบหรือผิดรูปแบบจะ throw */
export function getRedisConfig(env: NodeJS.ProcessEnv = process.env): RedisConfig | null {
  // Vercel Marketplace ใช้ชื่อ KV_REST_API_* ส่วน Upstash ใช้ UPSTASH_REDIS_REST_*
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  if (!url && !token) return null;

  const parsed = redisSchema.safeParse({ url, token });
  if (!parsed.success) {
    // ไม่ใส่ค่าจริงในข้อความ เพราะอาจหลุดไปอยู่ใน log
    throw new ConfigError("Redis URL and token must both be set and valid");
  }
  return parsed.data;
}

const MIN_SECRET_LENGTH = 32;

/** ใช้เซ็น session และ quote ไม่มีค่าสำรอง เพราะถ้าเดาค่าได้ ใครก็ปลอม session ได้ */
export function getSessionSecret(env: NodeJS.ProcessEnv = process.env): string {
  const secret = env.SESSION_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new ConfigError(`SESSION_SECRET must be at least ${MIN_SECRET_LENGTH} characters`);
  }
  return secret;
}

/** null คือไม่ได้ตั้งค่าไว้ ซึ่งต้องปิด dev endpoint ทั้งหมด */
export function getDevReviewKey(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.DEV_REVIEW_KEY || null;
}

/** บน Serverless แต่ละ request อาจไปคนละ instance จึงเก็บ state ใน memory ไม่ได้ */
export function isServerless(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.VERCEL || env.AWS_LAMBDA_FUNCTION_NAME);
}
