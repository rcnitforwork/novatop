/** ตัวสุ่มที่ได้ผลเหมือนเดิมทุกครั้งเมื่อ seed เท่ากัน (mulberry32) ห้ามใช้กับงานด้านความปลอดภัย */

export interface SeededRandom {
  /** จำนวนเต็มตั้งแต่ min ถึง max รวมทั้งสองค่า */
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  weighted<T>(items: readonly (readonly [value: T, weight: number])[]): T;
}

export function createRandom(seed: number): SeededRandom {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
  const int = (min: number, max: number) =>
    min + Math.floor(next() * (max - min + 1));

  return {
    int,
    pick(items) {
      if (items.length === 0) throw new RangeError("Cannot pick from an empty list");
      return items[int(0, items.length - 1)];
    },
    weighted(items) {
      const total = items.reduce((sum, [, weight]) => sum + weight, 0);
      if (total <= 0) throw new RangeError("Total weight must be greater than 0");
      let remaining = int(1, total);
      for (const [value, weight] of items) {
        remaining -= weight;
        if (remaining <= 0) return value;
      }
      throw new RangeError("Weights must be non-negative integers");
    },
  };
}
