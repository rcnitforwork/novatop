import { ConfigError, getRedisConfig, isServerless } from "../env";
import { createMemoryStore } from "./memory";
import { createRedisStore } from "./redis";
import type { MockStore } from "./types";

export type * from "./types";

/**
 * แยกข้อมูลตามที่รัน เพื่อให้เครื่อง dev ใช้ฐานข้อมูลเดียวกับ Live Demo ได้โดยไม่แตะข้อมูลกัน
 * ต้องดู VERCEL_ENV ไม่ใช่ NODE_ENV เพราะ next start ในเครื่องก็มี NODE_ENV เป็น production
 */
export function getStorePrefix(env: NodeJS.ProcessEnv = process.env): string {
  switch (env.VERCEL_ENV) {
    case "production":
      return "novatop:production";
    case "preview":
      return "novatop:preview";
    default:
      return "novatop:local";
  }
}

export function createStore(env: NodeJS.ProcessEnv = process.env): MockStore {
  const redisConfig = getRedisConfig(env);
  if (redisConfig) return createRedisStore(redisConfig, getStorePrefix(env));
  if (isServerless(env)) {
    // ห้ามใช้ memory แทน เพราะการกดชำระซ้ำที่ไปคนละ instance จะได้หลายออเดอร์
    throw new ConfigError("Redis is required on serverless. Set UPSTASH_REDIS_REST_URL and _TOKEN");
  }
  return createMemoryStore();
}

// Next อาจโหลดไฟล์นี้แยกกันในแต่ละ route จึงเก็บไว้ที่ globalThis ให้ทุก route ใช้ตัวเดียวกัน
const globalStore = globalThis as typeof globalThis & { __novatopStore?: MockStore };

export function getStore(): MockStore {
  return (globalStore.__novatopStore ??= createStore());
}
