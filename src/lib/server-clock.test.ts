import { afterEach, beforeEach, expect, it, vi } from "vitest";

const DEVICE_TIME = Date.parse("2026-11-06T08:42:00Z");
const httpDate = (ms: number) => new Date(ms).toUTCString();

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers({ now: DEVICE_TIME });
});
afterEach(() => vi.useRealTimers());

it("ยังไม่เคยได้ response ใช้เวลาของเครื่อง", async () => {
  const { serverNow } = await import("./server-clock");
  expect(serverNow()).toBe(DEVICE_TIME);
});

it("เครื่องที่ตั้งเวลาเร็วไป 10 นาทีได้เวลาของ server", async () => {
  const { recordServerTime, serverNow } = await import("./server-clock");
  recordServerTime(httpDate(DEVICE_TIME - 600_000));
  expect(serverNow()).toBe(DEVICE_TIME - 600_000);
});

it("ต่างกันเล็กน้อยไม่ขยับ และ header ที่ใช้ไม่ได้ไม่มีผล", async () => {
  const { recordServerTime, serverNow } = await import("./server-clock");
  recordServerTime(httpDate(DEVICE_TIME - 1_000));
  recordServerTime(null);
  recordServerTime("not a date");
  expect(serverNow()).toBe(DEVICE_TIME);
});
