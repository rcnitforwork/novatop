import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { OrderList, OrderSummary } from "./order";
import { collectOrders, EXPORT_PAGE_SIZE } from "./order-export";
import { RequestError } from "./request-error";

const ids = (count: number) => Array.from({ length: count }, (_, index) => `o${index}`);
const pageOf = (all: readonly string[], page: number): OrderList => ({
  items: all.slice((page - 1) * EXPORT_PAGE_SIZE, page * EXPORT_PAGE_SIZE).map((id) => ({ id }) as OrderSummary),
  total: all.length,
  page,
  limit: EXPORT_PAGE_SIZE,
  pageCount: Math.ceil(all.length / EXPORT_PAGE_SIZE),
});

const onProgress = vi.fn();
const onWait = vi.fn();
const controllerFor = () => new AbortController();
const collect = (load: (page: number) => Promise<OrderList>, except: string[] = [], signal = controllerFor().signal) =>
  collectOrders({ load, except: new Set(except), signal, onProgress, onWait });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

it("ดึงครบ 10,000 แถวตามลำดับ และขอพร้อมกันไม่เกิน 2 หน้า", async () => {
  const all = ids(10_000);
  let active = 0;
  let peak = 0;
  const load = vi.fn(async (page: number) => {
    peak = Math.max(peak, (active += 1));
    await new Promise((resolve) => setTimeout(resolve, page % 2 ? 300 : 50));
    active -= 1;
    return pageOf(all, page);
  });
  const result = collect(load);
  await vi.runAllTimersAsync();
  expect((await result).map(({ id }) => id)).toEqual(all);
  expect([load.mock.calls.length, peak]).toEqual([10, 2]);
  expect(onProgress).toHaveBeenLastCalledWith(10_000, 10_000);
});

it("ไม่เกิน 10,000 แถว แม้มีรายการที่เอาออก", async () => {
  const result = await collect(async (page) => pageOf(ids(10_500), page), ["o0", "o1"]);
  expect([result.length, result[0].id, result.at(-1)?.id]).toEqual([10_000, "o2", "o10001"]);
});

it("ออเดอร์ใหม่แทรกระหว่างดึง: ไม่มี ID ซ้ำและได้รายการใหม่ด้วย", async () => {
  let all = ids(2_500);
  const load = vi.fn(async (page: number) => {
    const list = pageOf(all, page);
    if (all.length === 2_500) all = ["new", ...all];
    return list;
  });
  const result = (await collect(load)).map(({ id }) => id);
  expect(new Set(result).size).toBe(result.length);
  expect(result).toEqual(["new", ...ids(2_500)]);
});

it("แถวหลุดจากตัวกรองระหว่างดึง: ดึงใหม่จึงไม่ขาดแถวที่เลื่อนข้ามหน้า", async () => {
  let all = ids(2_500);
  const result = await collect(async (page) => {
    const list = pageOf(all, page);
    all = all.filter((id) => id !== "o5");
    return list;
  });
  expect(result.map(({ id }) => id)).toEqual(ids(2_500).filter((id) => id !== "o5"));
});

it("ข้อมูลเปลี่ยนตลอดก็จบได้", async () => {
  let count = 2_500;
  const load = vi.fn(async (page: number) => pageOf(ids((count += 1)), page));
  await collect(load);
  expect(load.mock.calls.length).toBeLessThanOrEqual(9);
});

it("429 หยุดทุก request ตาม Retry-After แล้วทำต่อ", async () => {
  const start = Date.now();
  const times: number[] = [];
  let limited = false;
  const result = collect(async (page) => {
    times.push(Date.now() - start);
    if (page === 2 && !limited) {
      limited = true;
      throw new RequestError("rateLimit", "429 RATE_LIMITED", 30);
    }
    return pageOf(ids(5_000), page);
  });
  await vi.runAllTimersAsync();
  expect(await result).toHaveLength(5_000);
  expect(onWait).toHaveBeenCalledExactlyOnceWith(30);
  expect(times.filter((time) => time > 0 && time < 30_000)).toEqual([]);
});

it("500 ลองใหม่เอง แต่ไม่วนไม่จบ", async () => {
  const load = vi.fn(async (): Promise<OrderList> => Promise.reject(new RequestError("server", "500 X")));
  const result = expect(collect(load)).rejects.toMatchObject({ kind: "server" });
  await vi.runAllTimersAsync();
  await result;
  expect(load).toHaveBeenCalledTimes(6);
});

it("หมดเซสชันไม่ลองใหม่", async () => {
  const load = vi.fn(async (): Promise<OrderList> => Promise.reject(new RequestError("validation", "401 UNAUTHENTICATED")));
  await expect(collect(load)).rejects.toMatchObject({ apiCode: "UNAUTHENTICATED" });
  expect(load).toHaveBeenCalledTimes(1);
});

it("ยกเลิกระหว่างรอ 429 หยุดทันทีและไม่ขอเพิ่ม", async () => {
  const controller = controllerFor();
  const load = vi.fn(async (): Promise<OrderList> => Promise.reject(new RequestError("rateLimit", "429 X", 60)));
  const result = expect(collect(load, [], controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  await vi.advanceTimersByTimeAsync(1_000);
  controller.abort();
  await result;
  await vi.runAllTimersAsync();
  expect(load).toHaveBeenCalledTimes(1);
});
