import { describe, expect, it } from "vitest";
import { categories, platforms } from "@/lib/game";
import { calculatePrice } from "@/lib/pricing";
import { canTransition, orderStatuses } from "@/lib/state-machine";
import { findSeedGame, seedGames } from "./games";
import { buildSeedOrders, findSeedOrder, getSeedOrders, SEED_ORDER_COUNT } from "./orders";
import { nicknameFor } from "./players";
import { createRandom } from "./random";

describe("createRandom", () => {
  it("seed เดิมได้ลำดับเดิม และอยู่ในช่วงที่กำหนด", () => {
    const draw = () => {
      const random = createRandom(7);
      return Array.from({ length: 500 }, () => random.int(1, 6));
    };
    expect(draw()).toEqual(draw());
    expect(new Set(draw())).toEqual(new Set([1, 2, 3, 4, 5, 6]));
  });

  it("weighted ไม่เลือกค่าที่น้ำหนักเป็น 0", () => {
    const random = createRandom(1);
    const picks = Array.from({ length: 200 }, () => random.weighted([["a", 0], ["b", 1]]));
    expect(new Set(picks)).toEqual(new Set(["b"]));
  });

  it("รายการว่างหรือน้ำหนักรวมเป็น 0 ต้อง throw", () => {
    const random = createRandom(1);
    expect(() => random.pick([])).toThrow(RangeError);
    expect(() => random.weighted([["a", 0]])).toThrow(RangeError);
  });
});

describe("เกม", () => {
  it("มีอย่างน้อย 30 เกม และ slug กับ package id ไม่ซ้ำ", () => {
    expect(seedGames.length).toBeGreaterThanOrEqual(30);
    expect(new Set(seedGames.map((game) => game.slug)).size).toBe(seedGames.length);
    for (const game of seedGames) {
      expect(new Set(game.packages.map((item) => item.id)).size).toBe(game.packages.length);
      expect(game.packages.every((item) => Number.isSafeInteger(item.price))).toBe(true);
    }
  });

  it("ทุกหมวดและทุกแพลตฟอร์มมีเกม", () => {
    expect(new Set(seedGames.map((game) => game.category))).toEqual(new Set(categories));
    expect(new Set(seedGames.flatMap((game) => game.platforms))).toEqual(new Set(platforms));
  });

  it("starfall-legends มีราคาตามโจทย์ และ 2,990.00 สินค้าหมด", () => {
    const packages = findSeedGame("starfall-legends")?.packages ?? [];
    expect(packages.map((item) => item.price)).toEqual([
      8460, 9999, 10000, 15000, 19999, 20000, 34900, 99900, 299000,
    ]);
    expect(packages.filter((item) => item.soldOut).map((item) => item.price)).toEqual([299000]);
  });

  it("pixel-kingdom ใช้ HTML ตามโจทย์ทุกตัวอักษร", () => {
    expect(findSeedGame("pixel-kingdom")?.descriptionHtml.th).toBe(
      "<p>สร้าง<b>อาณาจักร</b>ของคุณ</p><img src=x onerror=\"alert('xss')\"><a href=\"javascript:alert(1)\">โปรโมชัน</a>",
    );
  });

  it("มีชื่อภาษาไทยยาวมาก", () => {
    expect(seedGames.some((game) => /[ก-๙]/.test(game.name.th) && game.name.th.length > 80)).toBe(true);
  });
});

describe("ออเดอร์", () => {
  const orders = getSeedOrders();

  it("10,000 รายการ เลขไม่ซ้ำและรูปแบบถูกต้อง", () => {
    expect(orders).toHaveLength(SEED_ORDER_COUNT);
    expect(new Set(orders.map((order) => order.id)).size).toBe(SEED_ORDER_COUNT);
    expect(orders.every((order) => /^ORD-\d{13}-\d{3}$/.test(order.id))).toBe(true);
    expect(orders.every((order) => /^\d{6,12}$/.test(order.playerId))).toBe(true);
  });

  it("สร้างใหม่ได้ข้อมูลเหมือนเดิมทุกตัว", () => {
    expect(JSON.stringify(buildSeedOrders())).toBe(JSON.stringify(orders));
  });

  it("กระจายครบ 8 สถานะ", () => {
    for (const status of orderStatuses) {
      expect(orders.filter((order) => order.status === status).length).toBeGreaterThan(50);
    }
  });

  it("ประวัติเดินตาม state machine, seq ต่อเนื่อง, เวลาไม่ย้อน และไม่เกินวันสิ้นสุด", () => {
    const end = "2026-12-30T17:00:00.000Z";
    const broken = orders.filter((order) => {
      const [first, ...rest] = order.history;
      const last = order.history[order.history.length - 1];
      let previous = first;
      const validPath = rest.every((entry) => {
        const valid =
          entry.from === previous.to &&
          canTransition(previous.to, entry.to) &&
          entry.seq === previous.seq + 1 &&
          entry.at > previous.at;
        previous = entry;
        return valid;
      });
      return !(
        first.from === null &&
        first.to === "PENDING_PAYMENT" &&
        first.seq === 1 &&
        first.at === order.createdAt &&
        validPath &&
        last.to === order.status &&
        last.seq === order.seq &&
        last.at <= end
      );
    });
    expect(broken).toEqual([]);
  });

  it("ราคาทุกแถวตรงกับ calculatePrice", () => {
    const broken = orders.filter((order) => {
      const result = calculatePrice({
        subtotal: order.price.subtotal,
        paymentMethod: order.paymentMethod,
        couponCode: order.couponCode ?? undefined,
      });
      return !result.ok || JSON.stringify(result.breakdown) !== JSON.stringify(order.price);
    });
    expect(broken).toEqual([]);
  });

  it("มี nickname ขึ้นต้นด้วย = + - @ และตรงกับที่ verify จะตอบ", () => {
    for (const prefix of ["=", "+", "-", "@"]) {
      expect(orders.some((order) => order.nickname.startsWith(prefix))).toBe(true);
    }
    expect(orders.every((order) => order.nickname === nicknameFor(order.playerId))).toBe(true);
  });

  it("FAILED มีทั้งแบบยังไม่ตัดเงินและตัดเงินแล้ว", () => {
    const failedFrom = orders
      .filter((order) => order.status === "FAILED")
      .map((order) => order.history[order.history.length - 1].from);
    expect(new Set(failedFrom)).toEqual(new Set(["PENDING_PAYMENT", "PROCESSING"]));
  });

  it("มีรหัสเติมเกมเฉพาะออเดอร์ที่สำเร็จ", () => {
    expect(
      orders.every((order) => (order.topupCode !== null) === (order.status === "COMPLETED")),
    ).toBe(true);
  });

  it.each([
    ["ORD-2587965432159-458", "COMPLETED", 97273],
    ["ORD-2587965430871-204", "PENDING_PAYMENT", 94900],
    ["ORD-2587965429406-731", "PROCESSING", 15000],
    ["ORD-2587965427753-082", "PAID", 10000],
    ["ORD-2587965418820-617", "FAILED", 35773],
    ["ORD-2587965411398-945", "EXPIRED", 8460],
    ["ORD-2587965390264-310", "CANCELLED", 29900],
    ["ORD-2587965377541-669", "REFUNDED", 20000],
    ["ORD-2587965360127-153", "COMPLETED", 4500],
    ["ORD-2587965344980-526", "COMPLETED", 9999],
  ] as const)("%s ตรงกับภาพดีไซน์: %s %i สตางค์", (id, status, total) => {
    expect(findSeedOrder(id)).toMatchObject({ status, price: { total } });
  });
});
