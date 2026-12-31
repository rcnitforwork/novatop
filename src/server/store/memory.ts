import type { StoredOrder } from "../order-record";
import {
  creationEvent,
  DUE_BATCH_SIZE,
  EMPTY_CURSOR,
  EVENT_BATCH_SIZE,
  MAX_STREAM_EVENTS,
  type MockStore,
  type StreamEvent,
} from "./types";

interface StreamEntry {
  readonly id: string;
  readonly json: string;
}

function createState() {
  return {
    chaos: false,
    priceBumps: 0,
    /** เก็บเป็น JSON เหมือน Redis เพื่อไม่ให้ผู้เรียกแก้ข้อมูลใน store โดยตรง */
    orders: new Map<string, string>(),
    idempotency: new Map<string, string>(),
    usedCoupons: new Set<string>(),
    due: new Map<string, number>(),
    stream: [] as StreamEntry[],
    simulateAfter: 0,
    otp: new Map<string, { attempts: number; expiresAt: number }>(),
    otpCooldown: new Map<string, number>(),
  };
}

function parseCursor(cursor: string): readonly [ms: number, sequence: number] {
  const [ms, sequence] = cursor.split("-").map(Number);
  return [ms, sequence];
}

function isAfter(id: string, cursor: string): boolean {
  const [ms, sequence] = parseCursor(id);
  const [cursorMs, cursorSequence] = parseCursor(cursor);
  return ms > cursorMs || (ms === cursorMs && sequence > cursorSequence);
}

/** ใช้ JSON.stringify เพื่อไม่ให้ค่าที่มีตัวคั่นอยู่ข้างในไปชนกับคู่อื่น */
function pairKey(ownerId: string, value: string): string {
  return JSON.stringify([ownerId, value]);
}

/**
 * ใช้ในเครื่อง, unit test และ CI ซึ่งมี process เดียว
 * แต่ละฟังก์ชันไม่มี await ระหว่างทาง จึง atomic โดยธรรมชาติของ event loop
 */
export function createMemoryStore(): MockStore {
  let state = createState();
  // ไม่ล้างตอน reset เพื่อให้ ID ของ event เพิ่มขึ้นเสมอ
  let lastEventId = EMPTY_CURSOR;

  const parseOrder = (json: string): StoredOrder => JSON.parse(json);

  const appendEvent = (item: StreamEvent) => {
    const [lastMs, lastSequence] = parseCursor(lastEventId);
    const now = Date.now();
    lastEventId = now > lastMs ? `${now}-0` : `${lastMs}-${lastSequence + 1}`;
    state.stream.push({ id: lastEventId, json: JSON.stringify(item) });
    if (state.stream.length > MAX_STREAM_EVENTS) state.stream.shift();
  };

  const saveOrder = (order: StoredOrder) => {
    state.orders.set(order.id, JSON.stringify(order));
    if (order.nextStatusAt === null) state.due.delete(order.id);
    else state.due.set(order.id, order.nextStatusAt);
  };

  return {
    async getSettings() {
      return { chaos: state.chaos, priceBumps: state.priceBumps };
    },
    async setChaos(enabled) {
      state.chaos = enabled;
    },
    async bumpPrices() {
      state.priceBumps += 1;
      return state.priceBumps;
    },

    async getOrder(id) {
      const json = state.orders.get(id);
      return json === undefined ? null : parseOrder(json);
    },
    async listOrders(ownerId) {
      return [...state.orders.values()]
        .map(parseOrder)
        .filter((order) => order.ownerId === null || order.ownerId === ownerId);
    },
    async findOrderIdByKey(ownerId, idempotencyKey) {
      return state.idempotency.get(pairKey(ownerId, idempotencyKey)) ?? null;
    },
    async isCouponUsed(ownerId, couponCode) {
      return state.usedCoupons.has(pairKey(ownerId, couponCode));
    },

    async createOrder(input) {
      const { order, singleUseCoupon } = input;
      const key = pairKey(order.ownerId, input.idempotencyKey);

      const existing = state.idempotency.get(key);
      if (existing !== undefined) return { outcome: "replayed", orderId: existing };
      if (state.orders.has(order.id)) return { outcome: "idTaken" };
      if (state.priceBumps !== input.expectedPriceBumps) return { outcome: "priceChanged" };
      if (singleUseCoupon !== null) {
        const couponKey = pairKey(order.ownerId, singleUseCoupon);
        if (state.usedCoupons.has(couponKey)) return { outcome: "couponUsed" };
        state.usedCoupons.add(couponKey);
      }

      saveOrder(order);
      state.idempotency.set(key, order.id);
      appendEvent({ event: creationEvent(order), ownerId: order.ownerId, fromDev: false });
      return { outcome: "created" };
    },

    async updateOrder({ order, expectedSeq, events, fromDev = false, rejectIfDue = false }) {
      const json = state.orders.get(order.id);
      if (json === undefined) {
        // ออเดอร์ seed ที่ยังไม่เคยถูกแก้จะไม่มีใน store แต่ออเดอร์ของผู้ใช้ต้องมี
        if (order.ownerId !== null) return "conflict";
      } else {
        const current = parseOrder(json);
        if (current.seq !== expectedSeq) return "conflict";
        if (rejectIfDue && current.nextStatusAt !== null && current.nextStatusAt <= Date.now()) {
          return "due";
        }
      }

      saveOrder(order);
      for (const event of events) appendEvent({ event, ownerId: order.ownerId, fromDev });
      return "updated";
    },
    async clearDue(orderId) {
      state.due.delete(orderId);
    },

    async openEvents(requestedId) {
      if (requestedId === null) {
        // เหมือน Redis: หลัง reset ต้องเริ่มจาก 0-0 ไม่ใช่ ID ที่ถูกลบไปแล้ว
        return { cursor: state.stream.at(-1)?.id ?? EMPTY_CURSOR, missedEvents: false };
      }
      const known =
        requestedId === EMPTY_CURSOR || state.stream.some((entry) => entry.id === requestedId);
      return { cursor: requestedId, missedEvents: !known };
    },
    async readEvents(cursor, now, simulateEveryMs) {
      const entries = state.stream
        .filter((entry) => isAfter(entry.id, cursor))
        .slice(0, EVENT_BATCH_SIZE);
      const page = {
        cursor: entries.at(-1)?.id ?? cursor,
        events: entries.map((entry): StreamEvent => JSON.parse(entry.json)),
      };
      if (simulateEveryMs === null) return { ...page, dueOrderIds: [], shouldSimulate: false };

      const dueOrderIds = [...state.due]
        .filter(([, dueAt]) => dueAt <= now)
        .sort(([, a], [, b]) => a - b)
        .slice(0, DUE_BATCH_SIZE)
        .map(([orderId]) => orderId);
      const shouldSimulate = Date.now() >= state.simulateAfter;
      if (shouldSimulate) state.simulateAfter = Date.now() + simulateEveryMs;

      return { ...page, dueOrderIds, shouldSimulate };
    },

    async startOtp(userKey, ttlSeconds, cooldownSeconds) {
      const now = Date.now();
      const remainingMs = (state.otpCooldown.get(userKey) ?? 0) - now;
      if (remainingMs > 0) {
        return { ok: false, retryAfterSeconds: Math.ceil(remainingMs / 1000) };
      }
      state.otpCooldown.set(userKey, now + cooldownSeconds * 1000);
      state.otp.set(userKey, { attempts: 0, expiresAt: now + ttlSeconds * 1000 });
      return { ok: true };
    },
    async attemptOtp(userKey, isCorrect, maxAttempts) {
      const otp = state.otp.get(userKey);
      if (!otp || otp.expiresAt <= Date.now()) return { outcome: "missing" };
      if (otp.attempts >= maxAttempts) return { outcome: "locked" };
      if (isCorrect) {
        state.otp.delete(userKey);
        state.otpCooldown.delete(userKey);
        return { outcome: "accepted" };
      }
      otp.attempts += 1;
      return { outcome: "wrong", attemptsLeft: maxAttempts - otp.attempts };
    },

    async reset() {
      state = createState();
    },
  };
}
