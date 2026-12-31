import { Redis } from "@upstash/redis";
import type { RedisConfig } from "../env";
import type { StoredOrder } from "../order-record";
import {
  creationEvent,
  DUE_BATCH_SIZE,
  EMPTY_CURSOR,
  EVENT_BATCH_SIZE,
  MAX_STREAM_EVENTS,
  type MockStore,
  type StreamEvent,
  type UpdateOrderResult,
} from "./types";

/** key เดิมคืนออเดอร์เดิมได้ 30 วันหลังสร้าง ส่วนออเดอร์นับใหม่ทุกครั้งที่แก้ จึงอยู่นานกว่า key เสมอ */
const ORDER_TTL_SECONDS = 30 * 24 * 60 * 60;

/*
 * Redis รัน Lua script ทีละตัวจนจบ คำสั่งใน script จึงไม่มีคำสั่งของ instance อื่นมาแทรก
 */

const CREATE_ORDER = `
local existing = redis.call('GET', KEYS[1])
if existing then return {'replayed', existing} end
if redis.call('EXISTS', KEYS[2]) == 1 then return {'idTaken'} end
if (redis.call('GET', KEYS[3]) or '0') ~= ARGV[4] then return {'priceChanged'} end
if ARGV[5] ~= '' and redis.call('SADD', KEYS[4], ARGV[5]) == 0 then return {'couponUsed'} end

redis.call('SET', KEYS[2], ARGV[2], 'EX', ARGV[3])
redis.call('SET', KEYS[1], ARGV[1], 'EX', ARGV[3])
redis.call('SADD', KEYS[5], ARGV[1])
if ARGV[6] ~= '' then redis.call('ZADD', KEYS[6], ARGV[6], ARGV[1]) end
redis.call('XADD', KEYS[7], 'MAXLEN', '~', ARGV[8], '*', 'e', ARGV[7])
return {'created'}
`;

const UPDATE_ORDER = `
local current = redis.call('GET', KEYS[1])
if current then
  local order = cjson.decode(current)
  if order.seq ~= tonumber(ARGV[3]) then return 'conflict' end
  -- ใช้นาฬิกาของ Redis เพราะเวลาของแต่ละ instance อาจไม่ตรงกัน
  if ARGV[8] == '1' and type(order.nextStatusAt) == 'number' then
    local time = redis.call('TIME')
    if order.nextStatusAt <= time[1] * 1000 + math.floor(time[2] / 1000) then return 'due' end
  end
elseif ARGV[4] ~= '1' then
  return 'conflict'
end

redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[5])
redis.call('SADD', KEYS[2], ARGV[1])
if ARGV[6] == '' then
  redis.call('ZREM', KEYS[3], ARGV[1])
else
  redis.call('ZADD', KEYS[3], ARGV[6], ARGV[1])
end
for i = 9, #ARGV do
  redis.call('XADD', KEYS[4], 'MAXLEN', '~', ARGV[7], '*', 'e', ARGV[i])
end
return 'updated'
`;

/** รวมทุกอย่างที่ SSE ต้องอ่านในหนึ่งรอบไว้ใน request เดียว ARGV[3] ว่างคืออ่านเฉพาะ event */
const READ_EVENTS = `
local cursor = ARGV[1]
local payloads = {}
for _, entry in ipairs(redis.call('XRANGE', KEYS[1], '(' .. cursor, '+', 'COUNT', ARGV[4])) do
  cursor = entry[1]
  payloads[#payloads + 1] = entry[2][2]
end
if ARGV[3] == '' then return {cursor, payloads, {}, 0} end
local due = redis.call('ZRANGEBYSCORE', KEYS[2], '-inf', ARGV[2], 'LIMIT', 0, ARGV[5])
local simulate = 0
if redis.call('SET', KEYS[3], '1', 'NX', 'PX', ARGV[3]) then simulate = 1 end
return {cursor, payloads, due, simulate}
`;

const START_OTP = `
if not redis.call('SET', KEYS[2], '1', 'NX', 'EX', ARGV[2]) then
  return redis.call('PTTL', KEYS[2])
end
redis.call('SET', KEYS[1], '0', 'EX', ARGV[1])
return 0
`;

const ATTEMPT_OTP = `
local attempts = redis.call('GET', KEYS[1])
if not attempts then return {'missing', 0} end
if tonumber(attempts) >= tonumber(ARGV[2]) then return {'locked', 0} end
if ARGV[1] == '1' then
  redis.call('DEL', KEYS[1], KEYS[2])
  return {'accepted', 0}
end
return {'wrong', tonumber(ARGV[2]) - redis.call('INCR', KEYS[1])}
`;

/** ใช้บน Live Demo ทุก instance เห็น state ชุดเดียวกัน */
export function createRedisStore(config: RedisConfig, prefix: string): MockStore {
  const redis = new Redis({
    ...config,
    // แปลง JSON เอง เพราะการแปลงอัตโนมัติจะเปลี่ยนข้อความที่หน้าตาเหมือนตัวเลขด้วย
    automaticDeserialization: false,
    enableTelemetry: false,
  });

  const keys = {
    chaos: `${prefix}:chaos`,
    priceBumps: `${prefix}:price-bumps`,
    events: `${prefix}:events`,
    due: `${prefix}:due`,
    simulateLock: `${prefix}:simulate-lock`,
    seedOrders: `${prefix}:seed-orders`,
    order: (id: string) => `${prefix}:order:${id}`,
    userOrders: (ownerId: string) => `${prefix}:user-orders:${ownerId}`,
    idempotency: (ownerId: string, key: string) => `${prefix}:idempotency:${ownerId}:${key}`,
    usedCoupons: (ownerId: string) => `${prefix}:used-coupons:${ownerId}`,
    otp: (userKey: string) => `${prefix}:otp:${userKey}`,
    otpCooldown: (userKey: string) => `${prefix}:otp-cooldown:${userKey}`,
  };

  return {
    async getSettings() {
      const [chaos, priceBumps] = await redis.mget<(string | null)[]>(keys.chaos, keys.priceBumps);
      return { chaos: chaos === "1", priceBumps: Number(priceBumps ?? 0) };
    },
    async setChaos(enabled) {
      await redis.set(keys.chaos, enabled ? "1" : "0");
    },
    async bumpPrices() {
      return Number(await redis.incr(keys.priceBumps));
    },

    async getOrder(id) {
      const json = await redis.get<string>(keys.order(id));
      return json === null ? null : (JSON.parse(json) as StoredOrder);
    },
    async listOrders(ownerId) {
      const ids = (await redis.sunion(keys.seedOrders, keys.userOrders(ownerId))) as string[];
      if (ids.length === 0) return [];
      const rows = await redis.mget<(string | null)[]>(...ids.map(keys.order));
      // ดัชนีอาจยังชี้ไปที่ออเดอร์ที่หมดอายุแล้ว
      return rows.flatMap((json) => (json === null ? [] : [JSON.parse(json) as StoredOrder]));
    },
    async findOrderIdByKey(ownerId, idempotencyKey) {
      return redis.get<string>(keys.idempotency(ownerId, idempotencyKey));
    },
    async isCouponUsed(ownerId, couponCode) {
      return Number(await redis.sismember(keys.usedCoupons(ownerId), couponCode)) === 1;
    },

    async createOrder({ order, idempotencyKey, expectedPriceBumps, singleUseCoupon }) {
      const event: StreamEvent = {
        event: creationEvent(order),
        ownerId: order.ownerId,
        fromDev: false,
      };
      const [outcome, orderId] = await redis.eval<
        string[],
        ["replayed", string] | ["created" | "idTaken" | "priceChanged" | "couponUsed"]
      >(
        CREATE_ORDER,
        [
          keys.idempotency(order.ownerId, idempotencyKey),
          keys.order(order.id),
          keys.priceBumps,
          keys.usedCoupons(order.ownerId),
          keys.userOrders(order.ownerId),
          keys.due,
          keys.events,
        ],
        [
          order.id,
          JSON.stringify(order),
          String(ORDER_TTL_SECONDS),
          String(expectedPriceBumps),
          singleUseCoupon ?? "",
          order.nextStatusAt === null ? "" : String(order.nextStatusAt),
          JSON.stringify(event),
          String(MAX_STREAM_EVENTS),
        ],
      );
      return outcome === "replayed" ? { outcome, orderId } : { outcome };
    },

    async updateOrder({ order, expectedSeq, events, fromDev = false, rejectIfDue = false }) {
      const { ownerId } = order;
      const payloads = events.map((event): StreamEvent => ({ event, ownerId, fromDev }));
      return redis.eval<string[], UpdateOrderResult>(
        UPDATE_ORDER,
        [
          keys.order(order.id),
          ownerId === null ? keys.seedOrders : keys.userOrders(ownerId),
          keys.due,
          keys.events,
        ],
        [
          order.id,
          JSON.stringify(order),
          String(expectedSeq),
          ownerId === null ? "1" : "0",
          String(ORDER_TTL_SECONDS),
          order.nextStatusAt === null ? "" : String(order.nextStatusAt),
          String(MAX_STREAM_EVENTS),
          rejectIfDue ? "1" : "0",
          ...payloads.map((payload) => JSON.stringify(payload)),
        ],
      );
    },
    async clearDue(orderId) {
      await redis.zrem(keys.due, orderId);
    },

    async openEvents(lastEventId) {
      if (lastEventId === null) {
        const cursor = await redis.eval<string[], string>(
          `local last = redis.call('XREVRANGE', KEYS[1], '+', '-', 'COUNT', 1)
           return last[1] and last[1][1] or ARGV[1]`,
          [keys.events],
          [EMPTY_CURSOR],
        );
        return { cursor, missedEvents: false };
      }
      if (lastEventId === EMPTY_CURSOR) return { cursor: lastEventId, missedEvents: false };
      const found = await redis.eval<string[], number>(
        "return #redis.call('XRANGE', KEYS[1], ARGV[1], ARGV[1])",
        [keys.events],
        [lastEventId],
      );
      return { cursor: lastEventId, missedEvents: Number(found) === 0 };
    },
    async readEvents(cursor, now, simulateEveryMs) {
      const [nextCursor, payloads, dueOrderIds, simulate] = await redis.eval<
        string[],
        [string, string[], string[], number]
      >(
        READ_EVENTS,
        [keys.events, keys.due, keys.simulateLock],
        [
          cursor,
          String(now),
          simulateEveryMs === null ? "" : String(simulateEveryMs),
          String(EVENT_BATCH_SIZE),
          String(DUE_BATCH_SIZE),
        ],
      );
      return {
        cursor: nextCursor,
        events: payloads.map((json) => JSON.parse(json) as StreamEvent),
        dueOrderIds,
        shouldSimulate: Number(simulate) === 1,
      };
    },

    async startOtp(userKey, ttlSeconds, cooldownSeconds) {
      const remainingMs = Number(
        await redis.eval<string[], number>(
          START_OTP,
          [keys.otp(userKey), keys.otpCooldown(userKey)],
          [String(ttlSeconds), String(cooldownSeconds)],
        ),
      );
      return remainingMs > 0
        ? { ok: false, retryAfterSeconds: Math.ceil(remainingMs / 1000) }
        : { ok: true };
    },
    async attemptOtp(userKey, isCorrect, maxAttempts) {
      const [outcome, attemptsLeft] = await redis.eval<
        string[],
        ["accepted" | "wrong" | "locked" | "missing", number]
      >(
        ATTEMPT_OTP,
        [keys.otp(userKey), keys.otpCooldown(userKey)],
        [isCorrect ? "1" : "0", String(maxAttempts)],
      );
      return outcome === "wrong"
        ? { outcome, attemptsLeft: Number(attemptsLeft) }
        : { outcome };
    },

    async reset() {
      let cursor = "0";
      do {
        const [next, found] = await redis.scan(cursor, { match: `${prefix}:*`, count: 500 });
        if (found.length > 0) await redis.del(...found);
        cursor = String(next);
      } while (cursor !== "0");
    },
  };
}
