"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { flushSync } from "react-dom";
import type { CheckoutSelection } from "@/lib/checkout-item";
import { isOrderId, type OrderDetail } from "@/lib/order";
import { CheckoutFlow } from "./checkout-flow";
import { CheckoutUnavailable } from "./checkout-unavailable";
import { OrderPayment } from "./order-payment";
import { rememberCreatedOrder } from "./use-order-status";

interface CheckoutRootProps {
  readonly accountId: string;
  readonly selection: CheckoutSelection;
}

/** `?order=` คือออเดอร์ที่สร้างแล้ว นอกนั้นคือกำลังกรอกข้อมูลของแพ็กเกจที่เลือก */
export function CheckoutRoot({ accountId, selection }: CheckoutRootProps) {
  const orderParam = useSearchParams().get("order");
  const [created, setCreated] = useState<string | null>(null);
  // useSearchParams อัปเดตช้ากว่า URL เล็กน้อย ระหว่างนั้นใช้ค่านี้เพื่อไม่ให้ฟอร์มว่างแวบขึ้นมา
  if (created !== null && created === orderParam) setCreated(null);
  const orderId = created ?? orderParam;

  const showOrder = (order: OrderDetail) => {
    rememberCreatedOrder(order);
    // แทนที่ประวัติเดิม กด Back แล้วจะไม่กลับมาที่ปุ่มชำระเงินของออเดอร์นี้
    window.history.replaceState(null, "", `${window.location.pathname}?${new URLSearchParams({ order: order.id })}`);
    // ต้องเปลี่ยนหน้าให้เสร็จก่อนที่ draft จะถูกลบ ไม่อย่างนั้นฟอร์มว่างจะแวบขึ้นมา
    flushSync(() => setCreated(order.id));
  };

  if (isOrderId(orderId)) return <OrderPayment key={orderId} orderId={orderId} />;
  if (selection.type === "available") {
    const { item } = selection;
    return (
      <CheckoutFlow
        key={`${item.gameSlug}/${item.packageId}`}
        accountId={accountId}
        item={item}
        onCreated={showOrder}
      />
    );
  }
  return <CheckoutUnavailable gameSlug={selection.type === "soldOut" ? selection.gameSlug : undefined} />;
}
