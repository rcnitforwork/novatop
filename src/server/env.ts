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

/**
 * URL หลักของเว็บ ใช้กับ canonical, sitemap และ Open Graph ไม่มี / ต่อท้าย
 * บน Vercel ใช้โดเมนของ Production เสมอ ทำให้ canonical ของ Preview ชี้ไปที่ Production ด้วย
 */
export function getSiteUrl(env: NodeJS.ProcessEnv = process.env): string {
  const vercelHost = env.VERCEL_PROJECT_PRODUCTION_URL;
  const value = env.SITE_URL || (vercelHost ? `https://${vercelHost}` : "http://localhost:3000");
  const parsed = z.url({ protocol: /^https?$/ }).safeParse(value);
  if (!parsed.success) throw new ConfigError("SITE_URL must be a full http(s) URL");
  return new URL(parsed.data).origin;
}

export function isPreviewDeployment(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.VERCEL_ENV === "preview";
}
