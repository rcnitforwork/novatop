import type { OrderSummary } from "./order";

/** ออเดอร์ที่เลือกไว้ส่งออก เลือกทั้งหมดได้โดยไม่ต้องโหลดทุกแถวก่อน */
export type OrderSelection =
  /** เก็บข้อมูลตอนที่เลือกไว้ด้วย เพราะเปลี่ยนการเรียงแล้วแถวนั้นอาจยังไม่ถูกโหลด */
  | { readonly mode: "some"; readonly orders: ReadonlyMap<string, OrderSummary> }
  /** ทุกออเดอร์ที่ตรงกับตัวกรอง ยกเว้นที่เอาออก */
  | { readonly mode: "all"; readonly except: ReadonlySet<string> };

export const emptySelection: OrderSelection = { mode: "some", orders: new Map() };

export function isSelected(selection: OrderSelection, id: string): boolean {
  return selection.mode === "all" ? !selection.except.has(id) : selection.orders.has(id);
}

export function toggleOrder(selection: OrderSelection, order: OrderSummary): OrderSelection {
  if (selection.mode === "all") {
    const except = new Set(selection.except);
    if (!except.delete(order.id)) except.add(order.id);
    return { mode: "all", except };
  }
  const orders = new Map(selection.orders);
  if (!orders.delete(order.id)) orders.set(order.id, order);
  return { mode: "some", orders };
}

export function selectedCount(selection: OrderSelection, total: number): number {
  return selection.mode === "all" ? Math.max(0, total - selection.except.size) : selection.orders.size;
}

/** สถานะของช่อง "เลือกทั้งหมด" */
export function selectionState(selection: OrderSelection, total: number): "none" | "some" | "all" {
  const count = selectedCount(selection, total);
  if (count === 0) return "none";
  return count >= total ? "all" : "some";
}

/** เลือกบางส่วนอยู่แล้วกดซ้ำคือเลือกทั้งหมด */
export function toggleAll(selection: OrderSelection, total: number): OrderSelection {
  return selectionState(selection, total) === "all" ? emptySelection : { mode: "all", except: new Set() };
}
