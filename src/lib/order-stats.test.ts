import { expect, it } from "vitest";
import { moneyTicks } from "./order-stats";

it.each([
  [0, [0, 100]],
  [350, [0, 100, 200, 300, 400]],
  [97273, [0, 50000, 100000]],
  [4_123_456, [0, 2_000_000, 4_000_000, 6_000_000]],
  [100_000, [0, 50_000, 100_000]],
])("สูงสุด %i สตางค์ -> %j", (max, ticks) => expect(moneyTicks(max)).toEqual(ticks));

it("ครอบค่าสูงสุดและมีไม่เกิน 5 ขีดเสมอ", () => {
  for (let max = 1; max < 1e10; max = Math.ceil(max * 1.37)) {
    const ticks = moneyTicks(max);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(max);
    expect(ticks.length).toBeLessThanOrEqual(5);
  }
});
