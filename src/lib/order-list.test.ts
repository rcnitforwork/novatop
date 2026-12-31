import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { CancelResult } from "./cancel-order";
import type { OrderDetail, OrderList, OrderSummary } from "./order";
import { createOrderList, orderAt } from "./order-list";
import { RequestError } from "./request-error";
import type { OrderEvent, OrderStatus, OrderWarning } from "./state-machine";

const at = "2026-11-06T08:42:00.000Z";

function summary(id: string, status: OrderStatus = "PENDING_PAYMENT", seq = 1): OrderSummary {
  return {
    id,
    gameSlug: "g",
    gameName: { th: "g", en: "g" },
    packageId: "p",
    packageName: "p",
    playerIdMasked: "12****89",
    nickname: "MintStar",
    total: 100,
    status,
    seq,
    createdAt: at,
  };
}
const event = (orderId: string, status: OrderStatus, seq: number): OrderEvent => ({ orderId, status, seq, at });
const list = (page: number, items: OrderSummary[], total = 10_000): OrderList => ({
  items,
  total,
  page,
  limit: 100,
  pageCount: Math.ceil(total / 100),
});

interface PendingLoad {
  readonly page: number;
  readonly signal: AbortSignal;
  readonly resolve: (value: OrderList) => void;
  readonly reject: (error: unknown) => void;
}

function setup() {
  const loads: PendingLoad[] = [];
  const changes: OrderSummary[] = [];
  const warnings: OrderWarning[] = [];
  const finishCancel: { current: (result: CancelResult) => void } = { current: () => {} };
  const store = createOrderList({
    load: (page, signal) =>
      new Promise((resolve, reject) => {
        loads.push({ page, signal, resolve, reject });
      }),
    cancel: () =>
      new Promise((resolve) => {
        finishCancel.current = resolve;
      }),
    onWarning: (warning) => warnings.push(warning),
  });
  store.subscribeToChanges((items) => changes.push(...items));
  const settle = () => vi.advanceTimersByTimeAsync(0);
  return {
    store,
    loads,
    changes,
    warnings,
    finishCancel,
    settle,
    first: () => orderAt(store.getView(), 0),
    async start(...items: OrderSummary[]) {
      store.ensure(0, 10);
      loads[0].resolve(list(1, items));
      await settle();
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("โหลดเฉพาะหน้าที่ดูอยู่ และไม่โหลดซ้ำ", async () => {
  const { store, loads, start, settle } = setup();
  await start(summary("A"));
  store.ensure(0, 20);
  expect(loads.map(({ page }) => page)).toEqual([1]);
  store.ensure(9_950, 9_999);
  expect(loads.map(({ page }) => page)).toEqual([1, 100]);
  loads[1].resolve(list(100, [summary("Z")]));
  await settle();
  expect(orderAt(store.getView(), 9_900)?.id).toBe("Z");
  expect(orderAt(store.getView(), 5_000)).toBeUndefined();
});

it("เลื่อนผ่านไปแล้วยกเลิก request ของหน้าที่ไม่ต้องใช้", () => {
  const { store, loads } = setup();
  store.ensure(0, 10);
  store.ensure(500, 520);
  expect(loads[0].signal.aborted).toBe(true);
  expect(loads[1].page).toBe(6);
});

it("event ซ้ำไม่แจ้งซ้ำ และ event เก่าที่มาทีหลังไม่ทำให้ถอยหลัง", async () => {
  const { store, changes, start, first } = setup();
  await start(summary("A"));
  store.receive(event("A", "PAID", 2));
  store.receive(event("A", "PAID", 2));
  store.receive(event("A", "PROCESSING", 3));
  store.receive(event("A", "PAID", 2));
  expect(first()).toMatchObject({ status: "PROCESSING", seq: 3 });
  expect(changes.map(({ status }) => status)).toEqual(["PAID", "PROCESSING"]);
});

it("event สลับลำดับถูกเรียงกลับ โดยไม่ต้องโหลดใหม่", async () => {
  const { store, loads, start, first } = setup();
  await start(summary("A"));
  store.receive(event("A", "PROCESSING", 3));
  expect(first()?.status).toBe("PENDING_PAYMENT");
  store.receive(event("A", "PAID", 2));
  expect(first()).toMatchObject({ status: "PROCESSING", seq: 3 });
  await vi.advanceTimersByTimeAsync(1_000);
  expect(loads).toHaveLength(1);
});

it("event ก่อนหน้าหายไป จึงโหลดหน้านั้นใหม่", async () => {
  const { store, loads, start, settle, first } = setup();
  await start(summary("A"));
  store.receive(event("A", "PROCESSING", 3));
  await vi.advanceTimersByTimeAsync(500);
  expect(loads).toHaveLength(2);
  loads[1].resolve(list(1, [summary("A", "PROCESSING", 3)]));
  await settle();
  expect(first()?.status).toBe("PROCESSING");
});

it("event ผิดกฎไม่ถูกใช้ มี warning และยังปฏิเสธเมื่อโหลดใหม่", async () => {
  const { store, loads, warnings, changes, start, settle, first } = setup();
  await start(summary("A"));
  store.receive(event("A", "COMPLETED", 2));
  store.refresh();
  loads[1].resolve(list(1, [summary("A", "COMPLETED", 2)]));
  await settle();
  expect(first()).toMatchObject({ status: "PENDING_PAYMENT", seq: 2 });
  expect(changes).toEqual([]);
  expect(warnings).toMatchObject([{ code: "ILLEGAL_TRANSITION" }]);
});

it("โหลดใหม่แล้วพบสถานะที่ไปถึงไม่ได้ ไม่นำไปใช้และเตือนครั้งเดียว", async () => {
  const { store, loads, warnings, start, settle, first } = setup();
  await start(summary("A", "CANCELLED", 2));
  for (const index of [1, 2]) {
    store.refresh();
    loads[index].resolve(list(1, [summary("A", "PAID", 5)]));
    await settle();
  }
  expect(first()?.status).toBe("CANCELLED");
  expect(warnings).toHaveLength(1);
});

it("คำตอบที่อ่านข้อมูลก่อนเกิด event ไม่ทำให้สถานะเก่า", async () => {
  const { store, loads, settle, first } = setup();
  store.ensure(0, 10);
  store.receive(event("A", "PAID", 2));
  loads[0].resolve(list(1, [summary("A")]));
  await settle();
  expect(first()?.status).toBe("PAID");

  store.refresh();
  store.receive(event("A", "PROCESSING", 3));
  loads[1].resolve(list(1, [summary("A", "PAID", 2)]));
  await settle();
  expect(first()?.status).toBe("PROCESSING");
});

it("refresh ระหว่างที่ยังโหลดอยู่ แสดงผลรอบแรกก่อนแล้วโหลดซ้ำ", async () => {
  const { store, loads, settle, first } = setup();
  store.ensure(0, 10);
  store.refresh();
  expect(loads).toHaveLength(1);
  loads[0].resolve(list(1, [summary("A")]));
  await settle();
  expect(first()?.id).toBe("A");
  expect(loads).toHaveLength(2);
});

it("โหลดใหม่ได้สถานะล่าสุดก่อน event ก็ยังแจ้ง และแจ้งครั้งเดียว", async () => {
  const { store, loads, changes, start, settle } = setup();
  await start(summary("A"));
  store.refresh();
  loads[1].resolve(list(1, [summary("A", "PAID", 2)]));
  await settle();
  store.receive(event("A", "PAID", 2));
  expect(changes.map(({ status }) => status)).toEqual(["PAID"]);
});

it("นับออเดอร์ใหม่จนกว่าจะโหลดใหม่", async () => {
  const { store, start } = setup();
  await start(summary("A"));
  store.receive(event("NEW", "PENDING_PAYMENT", 1));
  store.receive(event("NEW", "PENDING_PAYMENT", 1));
  expect(store.getView().newOrders).toBe(1);
  store.refresh();
  expect(store.getView().newOrders).toBe(0);
});

it("ผิดพลาดแล้วข้อมูลเดิมยังอยู่ และไม่โหลดก่อน Retry-After", async () => {
  const { store, loads, start, settle, first } = setup();
  await start(summary("A"));
  store.refresh();
  loads[1].reject(new RequestError("rateLimit", "429 RATE_LIMITED", 5));
  await settle();
  expect(store.getView().error?.kind).toBe("rateLimit");
  expect(first()?.id).toBe("A");
  store.refresh();
  await vi.advanceTimersByTimeAsync(4_900);
  expect(loads).toHaveLength(2);
  await vi.advanceTimersByTimeAsync(200);
  expect(loads).toHaveLength(3);
});

it("session หมดอายุแล้วหยุดโหลด", async () => {
  const { store, loads, settle } = setup();
  store.ensure(0, 150);
  loads[0].reject(new RequestError("validation", "401 UNAUTHENTICATED"));
  await settle();
  expect(store.getView().loginRequired).toBe(true);
  expect(loads[1].signal.aborted).toBe(true);
  store.ensure(300, 310);
  expect(loads).toHaveLength(2);
});

/** store ใช้เฉพาะช่องของ OrderSummary */
const detail = (status: OrderStatus, seq: number) => summary("A", status, seq) as OrderDetail;

it("ยกเลิกแสดงผลทันที และไม่แจ้งซ้ำเมื่อ SSE มาก่อนคำตอบ", async () => {
  const { store, changes, finishCancel, start, first } = setup();
  await start(summary("A"));
  const cancelling = store.cancel("A");
  expect(first()?.status).toBe("CANCELLED");
  expect(await store.cancel("A")).toBeNull();
  store.receive(event("A", "CANCELLED", 2));
  finishCancel.current({ type: "cancelled", order: detail("CANCELLED", 2) });
  await cancelling;
  expect(first()).toMatchObject({ status: "CANCELLED", seq: 2 });
  expect(changes).toEqual([]);
});

it("server ปฏิเสธการยกเลิก ย้อนกลับเป็นสถานะจริง", async () => {
  const { store, finishCancel, start, first } = setup();
  await start(summary("A"));
  const cancelling = store.cancel("A");
  finishCancel.current({ type: "changed", order: detail("PAID", 2) });
  await cancelling;
  expect(first()).toMatchObject({ status: "PAID", seq: 2 });
});

it("ยกเลิกไม่สำเร็จและไม่รู้สถานะจริง ย้อนกลับเป็นรอชำระเงิน", async () => {
  const { store, finishCancel, start, first } = setup();
  await start(summary("A"));
  const cancelling = store.cancel("A");
  finishCancel.current({ type: "failed", error: new RequestError("network"), order: null });
  await cancelling;
  expect(first()).toMatchObject({ status: "PENDING_PAYMENT", seq: 1 });
});

it("SSE บอกว่าจ่ายแล้วระหว่างรอผลยกเลิก แสดงสถานะจริงทันที", async () => {
  const { store, start, first } = setup();
  await start(summary("A"));
  void store.cancel("A");
  store.receive(event("A", "PAID", 2));
  expect(first()?.status).toBe("PAID");
});

it("ออเดอร์ที่ไม่ได้รอชำระยกเลิกไม่ได้", async () => {
  const { store, start } = setup();
  await start(summary("A", "PAID", 2));
  expect(await store.cancel("A")).toBeNull();
});
