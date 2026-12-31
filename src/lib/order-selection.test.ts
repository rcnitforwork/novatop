import { expect, it } from "vitest";
import type { OrderSummary } from "./order";
import { emptySelection, isSelected, selectedCount, selectionState, toggleAll, toggleOrder } from "./order-selection";

const order = (id: string) => ({ id }) as OrderSummary;

it("เลือกและเอาออกทีละรายการ", () => {
  const one = toggleOrder(emptySelection, order("a"));
  expect([isSelected(one, "a"), isSelected(one, "b"), selectedCount(one, 10)]).toEqual([true, false, 1]);
  expect(selectionState(one, 10)).toBe("some");
  expect(selectionState(toggleOrder(one, order("a")), 10)).toBe("none");
});

it("เลือกทั้งหมดแล้วเอาบางรายการออก", () => {
  const all = toggleAll(emptySelection, 10_000);
  expect([selectionState(all, 10_000), selectedCount(all, 10_000), isSelected(all, "ยังไม่โหลด")]).toEqual(["all", 10_000, true]);
  const without = toggleOrder(all, order("a"));
  expect([selectionState(without, 10_000), selectedCount(without, 10_000), isSelected(without, "a")]).toEqual(["some", 9_999, false]);
  expect(selectionState(toggleOrder(without, order("a")), 10_000)).toBe("all");
});

it("กดช่องเลือกทั้งหมดซ้ำ: บางส่วน -> ทั้งหมด -> ไม่เลือก", () => {
  const all = toggleAll(toggleOrder(emptySelection, order("a")), 3);
  expect(selectionState(all, 3)).toBe("all");
  expect(selectionState(toggleAll(all, 3), 3)).toBe("none");
});

it("เลือกครบทุกแถวด้วยมือถือว่าเลือกทั้งหมด", () => {
  expect(selectionState(toggleOrder(emptySelection, order("a")), 1)).toBe("all");
});
