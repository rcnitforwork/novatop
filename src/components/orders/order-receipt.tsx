"use client";

import { useCheckoutText } from "@/components/checkout/checkout-text";
import { PriceRows } from "@/components/checkout/price-rows";
import { Logo } from "@/components/layout/logo";
import { useI18n } from "@/i18n/client";
import { formatDateTime } from "@/i18n/format";
import type { OrderDetail } from "@/lib/order";
import { useOrdersText } from "./orders-text";

/**
 * เห็นเฉพาะตอนพิมพ์ ไม่มีรหัสเติมเกม เพราะใบเสร็จมักถูกส่งต่อให้ผู้อื่น
 * ออเดอร์ที่ยังไม่สำเร็จพิมพ์ได้ แต่ห้ามเรียกว่าใบเสร็จ
 */
export function OrderReceipt({ order }: { order: OrderDetail }) {
  const { locale } = useI18n();
  const { orders, orderStatus } = useOrdersText();
  const { checkout, paymentMethod } = useCheckoutText();
  const { detail: t, exportCsv } = orders;
  const paidAt = order.history.find(({ to }) => to === "PAID")?.at;
  const rows: readonly (readonly [label: string, value: string])[] = [
    [orders.column.id, order.id],
    [orders.column.status, orderStatus[order.status]],
    [t.receipt.orderedAt, formatDateTime(order.createdAt, locale)],
    ...(paidAt ? [[t.receipt.paidAt, formatDateTime(paidAt, locale)] as const] : []),
    [t.method, paymentMethod[order.paymentMethod].name],
    [exportCsv.columns.game, order.gameName[locale]],
    [exportCsv.columns.package, order.packageName],
    [checkout.player.label, `${order.playerIdMasked} (${order.nickname})`],
  ];

  return (
    <article className="hidden print:block">
      <div className="flex items-center justify-between border-b-2 border-strong pb-4">
        <Logo />
        <h1 className="text-h2 font-bold">{order.status === "COMPLETED" ? t.receipt.title : t.title}</h1>
      </div>
      <dl className="mt-6">
        {rows.map(([label, value]) => (
          <div key={label} className="flex gap-6 border-b border-default py-2 break-inside-avoid">
            <dt className="w-44 shrink-0 text-secondary">{label}</dt>
            <dd className="min-w-0 font-medium wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>
      <section className="mt-8 ml-auto w-3/5 break-inside-avoid">
        <h2 className="text-h3 font-semibold">{t.payment}</h2>
        <PriceRows price={order.price} paymentMethod={order.paymentMethod} couponCode={order.couponCode} />
      </section>
      <p className="mt-10 border-t border-default pt-3 text-small text-secondary">{t.receipt.note}</p>
    </article>
  );
}
