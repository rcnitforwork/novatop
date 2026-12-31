"use client";

import clsx from "clsx";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatBaht } from "@/i18n/format";
import type { PaymentMethod, PriceBreakdown } from "@/lib/pricing";
import { useCheckoutText } from "./checkout-text";

interface PriceRowsProps {
  /** ตัวเลขจาก server เท่านั้น ห้ามคำนวณในหน้านี้ */
  readonly price: PriceBreakdown;
  readonly paymentMethod: PaymentMethod;
  readonly couponCode: string | null;
}

export function PriceRows({ price, paymentMethod, couponCode }: PriceRowsProps) {
  const { locale } = useI18n();
  const { summary } = useCheckoutText().checkout;
  const rows = [
    { label: summary.packagePrice, amount: price.subtotal },
    ...(couponCode
      ? [
          {
            label: fillTemplate(summary.coupon, { code: couponCode }),
            amount: -price.discount,
            className: "text-status-completed-fg",
          },
          { label: summary.afterDiscount, amount: price.afterDiscount },
        ]
      : []),
    ...(paymentMethod === "PROMPTPAY" ? [] : [{ label: summary.fee[paymentMethod], amount: price.fee }]),
  ];

  return (
    <dl className="mt-4 space-y-2 text-small">
      {rows.map(({ label, amount, className }: { label: string; amount: number; className?: string }) => (
        <div key={label} className="flex items-baseline justify-between gap-4">
          <dt className="text-secondary">{label}</dt>
          <dd className={clsx("price font-medium", className)}>{formatBaht(amount, locale)}</dd>
        </div>
      ))}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 border-t border-default pt-4 text-body">
        <dt className="font-semibold">{summary.total}</dt>
        <dd className="price ml-auto text-h2 font-semibold">{formatBaht(price.total, locale)}</dd>
      </div>
      <div className="flex items-baseline justify-between gap-4">
        <dt className="text-secondary">{summary.vat}</dt>
        <dd className="price font-medium">{formatBaht(price.vatIncluded, locale)}</dd>
      </div>
    </dl>
  );
}
