import type { OrderHistoryEntry } from "@/lib/order";
import {
  calculatePrice,
  formatOrderId,
  type PaymentMethod,
  type PriceBreakdown,
} from "@/lib/pricing";
import type { OrderStatus } from "@/lib/state-machine";
import type { StoredOrder } from "../order-record";
import { findSeedGame, seedGames } from "./games";
import { knownPlayerIds, nicknameFor } from "./players";
import { createRandom, type SeededRandom } from "./random";

export const SEED_ORDER_COUNT = 10_000;

const RANDOM_SEED = 20261106;
const DAY_MS = 86_400_000;
const HISTORY_DAYS = 90;
/** ออเดอร์ที่ยังไม่จบให้อยู่ในช่วงท้าย จะได้ไม่มีรายการรอชำระค้างหลายเดือน */
const ACTIVE_DAYS = 10;
/** เวลาคงที่ (เริ่มวันที่ 31/12/2026 ตามเวลาไทย) ทุก instance จึงได้ข้อมูลเหมือนกัน */
const SEED_END_MS = Date.parse("2026-12-30T17:00:00.000Z");

interface Step {
  readonly status: OrderStatus;
  /** วินาทีนับจากขั้นก่อนหน้า */
  readonly afterSeconds: number;
  readonly reason?: string;
}

interface OrderSeed {
  readonly id: string;
  readonly gameSlug: string;
  readonly packageId: string;
  readonly playerId: string;
  readonly paymentMethod: PaymentMethod;
  readonly couponCode: string | null;
  readonly createdAtMs: number;
  /** ขั้นหลังจาก PENDING_PAYMENT */
  readonly steps: readonly Step[];
  readonly topupCode: string;
}

function buildHistory(createdAtMs: number, steps: readonly Step[]): OrderHistoryEntry[] {
  let atMs = createdAtMs;
  let from: OrderStatus = "PENDING_PAYMENT";
  const history: OrderHistoryEntry[] = [
    { from: null, to: from, seq: 1, at: new Date(atMs).toISOString() },
  ];
  for (const step of steps) {
    atMs += step.afterSeconds * 1000;
    history.push({
      from,
      to: step.status,
      seq: history.length + 1,
      at: new Date(atMs).toISOString(),
      ...(step.reason ? { reason: step.reason } : {}),
    });
    from = step.status;
  }
  return history;
}

function priceOf(
  subtotal: number,
  paymentMethod: PaymentMethod,
  couponCode: string | null,
): PriceBreakdown | null {
  const result = calculatePrice({
    subtotal,
    paymentMethod,
    couponCode: couponCode ?? undefined,
  });
  return result.ok ? result.breakdown : null;
}

function buildOrder(seed: OrderSeed): StoredOrder {
  const game = findSeedGame(seed.gameSlug);
  const gamePackage = game?.packages.find((item) => item.id === seed.packageId);
  if (!game || !gamePackage) {
    throw new Error(`Unknown seed package: ${seed.gameSlug}/${seed.packageId}`);
  }
  const price = priceOf(gamePackage.price, seed.paymentMethod, seed.couponCode);
  if (!price) throw new Error(`Seed coupon does not apply: ${seed.id}`);

  const history = buildHistory(seed.createdAtMs, seed.steps);
  const latest = history[history.length - 1];
  return {
    id: seed.id,
    ownerId: null,
    gameSlug: game.slug,
    gameName: game.name,
    packageId: gamePackage.id,
    packageName: gamePackage.name,
    playerId: seed.playerId,
    nickname: nicknameFor(seed.playerId),
    paymentMethod: seed.paymentMethod,
    couponCode: seed.couponCode,
    price,
    status: latest.to,
    seq: latest.seq,
    history,
    createdAt: history[0].at,
    // วันที่ของ seed คงที่ ถ้ามีกำหนดหมดอายุ ออเดอร์รอชำระจะหมดอายุทันทีทั้งหมด
    paymentExpiresAt: null,
    nextStatusAt: null,
    topupCode: latest.to === "COMPLETED" ? seed.topupCode : null,
  };
}

const paid: Step = { status: "PAID", afterSeconds: 43 };
const processing: Step = { status: "PROCESSING", afterSeconds: 2 };
const completed: Step = { status: "COMPLETED", afterSeconds: 17 };

function designOrder(
  id: string,
  createdAt: string,
  playerId: string,
  gameSlug: string,
  packageId: string,
  paymentMethod: PaymentMethod,
  couponCode: string | null,
  steps: readonly Step[],
): OrderSeed {
  return {
    id,
    createdAtMs: Date.parse(createdAt),
    playerId,
    gameSlug,
    packageId,
    paymentMethod,
    couponCode,
    steps,
    topupCode: "7KQ4-M2XD-91TB",
  };
}

const MINT = "12345689";
const PIM = "90123412";
const REEF = "56781230";

/** 10 แถวตามภาพ Order Center (เวลาในภาพเป็นเวลาไทย) */
const designSeeds: readonly OrderSeed[] = [
  designOrder("ORD-2587965432159-458", "2026-11-06T15:42:08+07:00", MINT, "starfall-legends", "1200-crystals", "CARD", "SAVE10", [paid, processing, completed]),
  designOrder("ORD-2587965430871-204", "2026-11-06T15:38:20+07:00", MINT, "starfall-legends", "1200-crystals", "PROMPTPAY", "SAVE10", []),
  designOrder("ORD-2587965429406-731", "2026-11-06T15:31:00+07:00", PIM, "pixel-kingdom", "160-gems", "PROMPTPAY", null, [paid, processing]),
  designOrder("ORD-2587965427753-082", "2026-11-06T15:29:00+07:00", MINT, "starfall-legends", "weekly-pass", "PROMPTPAY", null, [paid]),
  designOrder("ORD-2587965418820-617", "2026-11-06T14:05:12+07:00", MINT, "starfall-legends", "400-crystals", "CARD", null, [
    { status: "FAILED", afterSeconds: 28, reason: "PAYMENT_DECLINED" },
  ]),
  designOrder("ORD-2587965411398-945", "2026-11-06T11:17:00+07:00", REEF, "blockreef", "80-pearls", "PROMPTPAY", null, [
    { status: "EXPIRED", afterSeconds: 900 },
  ]),
  designOrder("ORD-2587965390264-310", "2026-11-05T20:54:00+07:00", PIM, "pixel-kingdom", "320-gems", "PROMPTPAY", null, [
    { status: "CANCELLED", afterSeconds: 120 },
  ]),
  designOrder("ORD-2587965377541-669", "2026-11-05T18:22:00+07:00", MINT, "starfall-legends", "monthly-pass", "PROMPTPAY", null, [
    paid,
    processing,
    completed,
    { status: "REFUNDED", afterSeconds: 7200 },
  ]),
  designOrder("ORD-2587965360127-153", "2026-11-04T09:36:00+07:00", REEF, "blockreef", "40-pearls", "PROMPTPAY", null, [paid, processing, completed]),
  designOrder("ORD-2587965344980-526", "2026-11-03T21:08:00+07:00", MINT, "starfall-legends", "100-crystals", "PROMPTPAY", null, [paid, processing, completed]),
];

const NEWEST_DESIGN_MAIN = 2587965432159;
const OLDEST_DESIGN_MAIN = 2587965344980;
const NEWEST_DESIGN_MS = designSeeds[0].createdAtMs;
/** ระยะห่างของเลขออเดอร์ มากกว่าส่วนที่สุ่มบวกเข้าไป เลขจึงไม่ซ้ำกัน */
const ID_STEP = 1327;

const statusWeights: readonly (readonly [OrderStatus, number])[] = [
  ["COMPLETED", 680],
  ["REFUNDED", 70],
  ["FAILED", 80],
  ["EXPIRED", 60],
  ["CANCELLED", 65],
  ["PENDING_PAYMENT", 15],
  ["PAID", 15],
  ["PROCESSING", 15],
];

function randomSteps(status: OrderStatus, random: SeededRandom): Step[] {
  const toPaid: Step = { status: "PAID", afterSeconds: random.int(5, 600) };
  const toProcessing: Step = { status: "PROCESSING", afterSeconds: random.int(1, 10) };
  const toCompleted: Step = { status: "COMPLETED", afterSeconds: random.int(5, 120) };
  const topupFailed: Step = {
    status: "FAILED",
    afterSeconds: random.int(5, 120),
    reason: "TOPUP_FAILED",
  };
  const refunded: Step = { status: "REFUNDED", afterSeconds: random.int(600, 172_800) };

  switch (status) {
    case "PENDING_PAYMENT":
      return [];
    case "PAID":
      return [toPaid];
    case "PROCESSING":
      return [toPaid, toProcessing];
    case "COMPLETED":
      return [toPaid, toProcessing, toCompleted];
    case "FAILED":
      // มีทั้งแบบยังไม่ตัดเงินและตัดเงินแล้ว เพราะหน้ารายละเอียดต้องแสดงต่างกัน
      return random.pick([
        [{ status, afterSeconds: random.int(5, 120), reason: "PAYMENT_DECLINED" }],
        [toPaid, toProcessing, topupFailed],
      ]);
    case "EXPIRED":
      return [{ status, afterSeconds: 900 }];
    case "CANCELLED":
      return [{ status, afterSeconds: random.int(30, 800) }];
    case "REFUNDED":
      return random.pick([
        [toPaid, refunded],
        [toPaid, toProcessing, toCompleted, refunded],
        [toPaid, toProcessing, topupFailed, refunded],
      ]);
  }
}

function randomPlayerId(random: SeededRandom): string {
  if (random.int(1, 10) <= 3) return random.pick(knownPlayerIds);
  const digits = random.int(6, 12);
  // เลข 000 ท้าย ID สงวนไว้ให้ verify API ตอบว่าไม่พบผู้เล่น
  return `${random.int(1, 9)}${Array.from({ length: digits - 2 }, () => random.int(0, 9)).join("")}${random.int(1, 9)}`;
}

function randomTopupCode(random: SeededRandom): string {
  const characters = [..."ABCDEFGHJKMNPQRSTVWXYZ23456789"];
  const group = () => Array.from({ length: 4 }, () => random.pick(characters)).join("");
  return `${group()}-${group()}-${group()}`;
}

function isActive(status: OrderStatus): boolean {
  return status === "PENDING_PAYMENT" || status === "PAID" || status === "PROCESSING";
}

function generateSeeds(count: number): OrderSeed[] {
  const random = createRandom(RANDOM_SEED);

  const drafts = Array.from({ length: count }, () => {
    const status = random.weighted(statusWeights);
    const steps = randomSteps(status, random);
    const days = isActive(status) ? ACTIVE_DAYS : HISTORY_DAYS;
    const durationMs = steps.reduce((sum, step) => sum + step.afterSeconds * 1000, 0);
    // เผื่อเวลาของทุกขั้น เพื่อไม่ให้ประวัติเลยเวลาสิ้นสุดของ seed
    const createdAtMs = Math.min(
      SEED_END_MS - random.int(0, days * (DAY_MS / 1000)) * 1000,
      SEED_END_MS - durationMs,
    );

    const game = random.pick(seedGames);
    const gamePackage = random.pick(game.packages.filter((item) => !item.soldOut));
    const paymentMethod: PaymentMethod =
      status === "EXPIRED" ? "PROMPTPAY" : random.pick(["PROMPTPAY", "CARD", "WALLET"] as const);
    const wantedCoupon = random.weighted<string | null>([
      [null, 7],
      ["SAVE10", 2],
      ["FLAT30", 1],
    ]);
    const couponCode = priceOf(gamePackage.price, paymentMethod, wantedCoupon) ? wantedCoupon : null;

    return {
      gameSlug: game.slug,
      packageId: gamePackage.id,
      playerId: randomPlayerId(random),
      paymentMethod,
      couponCode,
      createdAtMs,
      steps,
      topupCode: randomTopupCode(random),
    };
  }).sort((a, b) => b.createdAtMs - a.createdAtMs);

  // ออเดอร์ที่ใหม่กว่าได้เลขมากกว่า โดยไม่ชนกับ 10 เลขในภาพดีไซน์
  const newerCount = drafts.filter((draft) => draft.createdAtMs > NEWEST_DESIGN_MS).length;
  return drafts.map((draft, index) => {
    const jitter = random.int(1, ID_STEP - 1);
    const main =
      index < newerCount
        ? NEWEST_DESIGN_MAIN + (newerCount - 1 - index) * ID_STEP + jitter
        : OLDEST_DESIGN_MAIN - (index - newerCount) * ID_STEP - jitter;
    return { ...draft, id: formatOrderId(main, random.int(0, 999)) };
  });
}

export function buildSeedOrders(): readonly StoredOrder[] {
  return [...designSeeds, ...generateSeeds(SEED_ORDER_COUNT - designSeeds.length)]
    .map(buildOrder)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

let cache: { list: readonly StoredOrder[]; byId: ReadonlyMap<string, StoredOrder> } | undefined;

/** สร้างครั้งเดียวต่อ instance เมื่อมีการใช้งานครั้งแรก */
function getCache() {
  if (!cache) {
    const list = buildSeedOrders();
    cache = { list, byId: new Map(list.map((order) => [order.id, order])) };
  }
  return cache;
}

/** เรียงจากใหม่ไปเก่า */
export function getSeedOrders(): readonly StoredOrder[] {
  return getCache().list;
}

export function findSeedOrder(id: string): StoredOrder | undefined {
  return getCache().byId.get(id);
}
