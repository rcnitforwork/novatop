import { describe, expect, it } from "vitest";
import { en } from "@/i18n/dictionaries/en";
import {
  applyOrderEvent,
  canCancel,
  canTransition,
  isSseActive,
  isTerminal,
  MAX_DEFERRED,
  orderStatuses,
  type ApplyOrderEventResult,
  type OrderEvent,
  type OrderStatus,
  type OrderSyncState,
} from "./state-machine";

const ORDER_ID = "ORD-2587965432159-458";

/** freeze ทุกชั้น เพื่อให้เทสต์พังทันทีถ้าโค้ดแก้ state เดิม */
function stateOf(
  status: OrderStatus,
  lastSeq = 1,
  deferred: readonly OrderEvent[] = [],
): OrderSyncState {
  return Object.freeze({
    orderId: ORDER_ID,
    status,
    lastSeq,
    deferred: Object.freeze([...deferred]),
  });
}

function eventOf(status: OrderStatus, seq: number, extra: Partial<OrderEvent> = {}): OrderEvent {
  return Object.freeze({
    orderId: ORDER_ID,
    status,
    seq,
    at: "2026-11-06T08:42:00.000Z",
    ...extra,
  });
}

/** ป้อน event ทีละตัว และเก็บผลทุกรอบไว้ */
function run(start: OrderSyncState, events: readonly OrderEvent[]) {
  const results: ApplyOrderEventResult[] = [];
  let state = start;
  for (const event of events) {
    const result = applyOrderEvent(state, event);
    results.push(result);
    state = result.state;
  }
  return { state, results };
}

describe("ตาราง transition", () => {
  // เขียนจากโจทย์ข้อ 3.2 แยกจากตารางในโค้ด
  const allowed = new Set([
    "PENDING_PAYMENT>PAID",
    "PENDING_PAYMENT>EXPIRED",
    "PENDING_PAYMENT>CANCELLED",
    "PENDING_PAYMENT>FAILED",
    "PAID>PROCESSING",
    "PAID>REFUNDED",
    "PROCESSING>COMPLETED",
    "PROCESSING>FAILED",
    "COMPLETED>REFUNDED",
    "FAILED>REFUNDED",
  ]);
  const pairs = orderStatuses.flatMap((from) => orderStatuses.map((to) => [from, to] as const));

  it("มี 64 คู่ อนุญาต 10 ปฏิเสธ 54", () => {
    const count = pairs.filter(([from, to]) => canTransition(from, to)).length;
    expect([pairs.length, count, pairs.length - count]).toEqual([64, 10, 54]);
  });

  it.each(pairs)("%s -> %s", (from, to) => {
    expect(canTransition(from, to)).toBe(allowed.has(`${from}>${to}`));
  });

  it.each([
    ["PENDING_PAYMENT", true, false, true],
    ["PAID", false, false, true],
    ["PROCESSING", false, false, true],
    ["COMPLETED", false, false, true],
    ["FAILED", false, false, true],
    ["EXPIRED", false, true, false],
    ["CANCELLED", false, true, false],
    ["REFUNDED", false, true, false],
  ] as const)("%s: canCancel=%s isTerminal=%s isSseActive=%s", (status, cancel, terminal, sse) => {
    expect([canCancel(status), isTerminal(status), isSseActive(status)]).toEqual([
      cancel,
      terminal,
      sse,
    ]);
  });

  it("พจนานุกรมมีป้ายครบทุกสถานะ", () => {
    expect(Object.keys(en.orderStatus)).toEqual([...orderStatuses]);
  });
});

describe("applyOrderEvent: ใช้ event", () => {
  it("transition ถูกต้องและคง reason ไว้", () => {
    const event = eventOf("FAILED", 2, { reason: "PAYMENT_DECLINED" });
    expect(applyOrderEvent(stateOf("PENDING_PAYMENT"), event)).toEqual({
      outcome: "applied",
      state: { orderId: ORDER_ID, status: "FAILED", lastSeq: 2, deferred: [] },
      applied: [event],
      warnings: [],
      needsResync: false,
    });
  });

  it("ใช้ได้แม้ seq กระโดด ถ้า transition ถูก แต่ขอให้ resync", () => {
    const result = applyOrderEvent(stateOf("PENDING_PAYMENT"), eventOf("PAID", 7));
    expect(result).toMatchObject({
      outcome: "applied",
      state: { status: "PAID", lastSeq: 7 },
      needsResync: true,
    });
  });

  it("FAILED มาก่อน PAID และ PROCESSING: ขอให้ resync เพราะประวัติการตัดเงินขาด", () => {
    const { state, results } = run(stateOf("PENDING_PAYMENT"), [
      eventOf("FAILED", 4),
      eventOf("PAID", 2),
      eventOf("PROCESSING", 3),
    ]);
    expect(state).toMatchObject({ status: "FAILED", lastSeq: 4 });
    expect(results.map((result) => result.needsResync)).toEqual([true, false, false]);
  });
});

describe("applyOrderEvent: ไม่สนใจ event", () => {
  it("ออเดอร์อื่น", () => {
    const state = stateOf("PAID");
    const result = applyOrderEvent(state, eventOf("PROCESSING", 2, { orderId: "ORD-other" }));
    expect(result).toMatchObject({ outcome: "ignored", ignoredReason: "WRONG_ORDER" });
    expect(result.state).toBe(state);
  });

  it.each([-1, 1.5, NaN, Infinity, 2 ** 53])("seq ใช้ไม่ได้: %s", (seq) => {
    const state = stateOf("PAID");
    const result = applyOrderEvent(state, eventOf("PROCESSING", seq));
    expect(result).toMatchObject({
      outcome: "ignored",
      ignoredReason: "INVALID_SEQ",
      warnings: [{ code: "INVALID_SEQ" }],
    });
    expect(result.state).toBe(state);
  });

  it("seq 0 ใช้ได้เมื่อยังไม่เคยรับ event", () => {
    expect(applyOrderEvent(stateOf("PENDING_PAYMENT", -1), eventOf("PAID", 0)).outcome).toBe(
      "applied",
    );
  });

  it("event ซ้ำไม่ถูกใช้หรือแจ้งเตือนซ้ำ", () => {
    const event = eventOf("PAID", 2);
    const { results } = run(stateOf("PENDING_PAYMENT"), [event, event]);
    expect(results[1]).toMatchObject({
      outcome: "ignored",
      ignoredReason: "DUPLICATE",
      applied: [],
      warnings: [],
    });
    expect(results[1].state).toBe(results[0].state);
  });

  it("event ที่เก่ากว่าล่าสุด", () => {
    const state = stateOf("PROCESSING", 5);
    const result = applyOrderEvent(state, eventOf("FAILED", 3));
    expect(result).toMatchObject({ outcome: "ignored", ignoredReason: "OUT_OF_ORDER" });
    expect(result.state).toBe(state);
  });
});

describe("applyOrderEvent: transition ผิดกฎ", () => {
  it("seq ถัดไปพอดี: คงสถานะเดิม บันทึก warning และขยับ lastSeq", () => {
    expect(applyOrderEvent(stateOf("PENDING_PAYMENT"), eventOf("COMPLETED", 2))).toEqual({
      outcome: "rejected",
      state: { orderId: ORDER_ID, status: "PENDING_PAYMENT", lastSeq: 2, deferred: [] },
      applied: [],
      warnings: [
        {
          code: "ILLEGAL_TRANSITION",
          orderId: ORDER_ID,
          seq: 2,
          from: "PENDING_PAYMENT",
          to: "COMPLETED",
        },
      ],
      needsResync: false,
    });
  });

  it("ผิดกฎติดกันหลายตัว แล้วยังรับ event ที่ถูกต่อได้", () => {
    const { state, results } = run(stateOf("PENDING_PAYMENT"), [
      eventOf("COMPLETED", 2),
      eventOf("PROCESSING", 3),
      eventOf("PAID", 4),
    ]);
    expect(results.map((result) => result.outcome)).toEqual(["rejected", "rejected", "applied"]);
    expect(state).toMatchObject({ status: "PAID", lastSeq: 4 });
  });

  it("สถานะสุดท้ายไม่เปลี่ยนอีก", () => {
    const { state } = run(stateOf("REFUNDED", 5), [eventOf("PAID", 6), eventOf("COMPLETED", 7)]);
    expect(state).toMatchObject({ status: "REFUNDED", lastSeq: 7 });
  });
});

describe("applyOrderEvent: event สลับลำดับ", () => {
  it("PROCESSING (3) มาก่อน PAID (2) แล้วจบที่ PROCESSING", () => {
    const processing = eventOf("PROCESSING", 3);
    const paid = eventOf("PAID", 2);
    const { results } = run(stateOf("PENDING_PAYMENT"), [processing, paid]);

    expect(results[0]).toMatchObject({
      outcome: "deferred",
      state: { status: "PENDING_PAYMENT", lastSeq: 1 },
      applied: [],
      warnings: [{ code: "TRANSITION_DEFERRED", seq: 3 }],
      needsResync: true,
    });
    expect(results[1]).toMatchObject({
      outcome: "applied",
      state: { status: "PROCESSING", lastSeq: 3, deferred: [] },
      warnings: [],
      needsResync: false,
    });
    expect(results[1].applied).toEqual([paid, processing]);
  });

  it("event ที่ค้างอยู่แล้วส่งมาซ้ำนับเป็น DUPLICATE", () => {
    const { results } = run(stateOf("PENDING_PAYMENT"), [
      eventOf("PROCESSING", 3),
      eventOf("PROCESSING", 3),
    ]);
    expect(results[1]).toMatchObject({
      outcome: "ignored",
      ignoredReason: "DUPLICATE",
      warnings: [],
      needsResync: true,
    });
    expect(results[1].state.deferred).toHaveLength(1);
  });

  it("ล้าง event ที่ค้างเมื่อมี seq สูงกว่าใช้ได้แล้ว", () => {
    const { state, results } = run(stateOf("PENDING_PAYMENT"), [
      eventOf("COMPLETED", 3),
      eventOf("EXPIRED", 5),
    ]);
    expect(state).toMatchObject({ status: "EXPIRED", lastSeq: 5, deferred: [] });
    // ไม่มี event ค้างแล้ว แต่ seq 2-4 ไม่เคยถูกใช้
    expect(results[1].needsResync).toBe(true);
  });

  it("event ที่ค้างกลายเป็นผิดกฎแน่นอนเมื่อ seq มาต่อกัน", () => {
    const { state, results } = run(stateOf("PENDING_PAYMENT"), [
      eventOf("COMPLETED", 3),
      eventOf("PAID", 2),
    ]);
    expect(results[1]).toMatchObject({
      outcome: "applied",
      warnings: [{ code: "ILLEGAL_TRANSITION", seq: 3, from: "PAID", to: "COMPLETED" }],
    });
    expect(state).toMatchObject({ status: "PAID", lastSeq: 3, deferred: [] });
  });

  it("ยังค้างต่อถ้า event กลางทางยังขาดอยู่", () => {
    const { state, results } = run(stateOf("PENDING_PAYMENT"), [
      eventOf("COMPLETED", 4),
      eventOf("PAID", 2),
    ]);
    expect(results[1].needsResync).toBe(true);
    expect(state).toMatchObject({ status: "PAID", lastSeq: 2, deferred: [{ seq: 4 }] });
  });

  it("ขอให้ resync เมื่อ event ที่ค้างถูกใช้แบบข้าม seq", () => {
    const { state, results } = run(stateOf("PENDING_PAYMENT"), [
      eventOf("REFUNDED", 5),
      eventOf("PAID", 2),
    ]);
    expect(state).toMatchObject({ status: "REFUNDED", lastSeq: 5, deferred: [] });
    expect(results[1].applied).toHaveLength(2);
    expect(results[1].needsResync).toBe(true);
  });

  it("เก็บไม่เกิน MAX_DEFERRED และทิ้ง seq ต่ำสุดก่อน", () => {
    const start = stateOf(
      "PENDING_PAYMENT",
      1,
      Array.from({ length: MAX_DEFERRED }, (_, index) => eventOf("COMPLETED", 10 + index)),
    );
    const result = applyOrderEvent(start, eventOf("COMPLETED", 100));
    expect(result.warnings).toEqual([
      expect.objectContaining({ code: "TRANSITION_DEFERRED", seq: 100 }),
      expect.objectContaining({ code: "DEFERRED_OVERFLOW", seq: 10 }),
    ]);
    expect(result.state.deferred).toHaveLength(MAX_DEFERRED);
    expect(result.state.deferred[0].seq).toBe(11);
    expect(result.state.deferred.at(-1)?.seq).toBe(100);
  });

  it("ทุกเส้นทางที่ถูกกฎจบที่สถานะเดียวกัน ไม่ว่า event จะมาลำดับใด", () => {
    const walks: OrderStatus[][] = [];
    const extend = (walk: OrderStatus[]) => {
      if (walk.length > 1) walks.push(walk);
      const last = walk[walk.length - 1];
      for (const next of orderStatuses) {
        if (canTransition(last, next)) extend([...walk, next]);
      }
    };
    extend(["PENDING_PAYMENT"]);

    const permute = <T>(items: readonly T[]): T[][] =>
      items.length === 0
        ? [[]]
        : items.flatMap((item, index) =>
            permute(items.filter((_, other) => other !== index)).map((rest) => [item, ...rest]),
          );

    expect(walks.length).toBeGreaterThan(5);
    for (const walk of walks) {
      const events = walk.slice(1).map((status, index) => eventOf(status, index + 2));
      for (const order of permute(events)) {
        const { state } = run(stateOf("PENDING_PAYMENT"), order);
        expect(state, order.map((event) => event.status).join(" > ")).toEqual({
          orderId: ORDER_ID,
          status: walk.at(-1),
          lastSeq: walk.length,
          deferred: [],
        });
      }
    }
  });
});
