"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/i18n/client";
import { formatBaht } from "@/i18n/format";
import type { CheckoutItem } from "@/lib/checkout-item";
import type { Quote } from "@/lib/quote";
import { useCheckoutText } from "./checkout-text";
import { cardClass } from "./layout";
import { PriceRows } from "./price-rows";

export function ItemHeader({ gameSlug, gameName, packageName }: Omit<CheckoutItem, "packageId" | "price">) {
  return (
    <div className="mt-3 flex items-center gap-3">
      <Image
        src={`/games/${gameSlug}.svg`}
        alt=""
        width={80}
        height={50}
        className="h-12.5 w-20 shrink-0 rounded-md object-cover"
      />
      <div className="min-w-0">
        <p className="font-semibold wrap-anywhere">{packageName}</p>
        <p className="line-clamp-2 text-small leading-[1.75] text-secondary wrap-anywhere">{gameName}</p>
      </div>
    </div>
  );
}

interface OrderSummaryProps {
  readonly item: CheckoutItem;
  /** "package" คือยังไม่ถึงขั้นเลือกวิธีชำระ จึงมีแค่ราคาแพ็กเกจ */
  readonly price: Quote | "package" | "loading" | "failed";
  readonly note?: string;
  /** แสดงทั้งในการ์ด (Desktop) และแถบล่างจอ (Mobile) */
  readonly action: ReactNode;
}

export function OrderSummary({ item, price, note, action }: OrderSummaryProps) {
  const { locale } = useI18n();
  const { summary } = useCheckoutText().checkout;
  const label = price === "package" ? summary.packagePrice : summary.total;
  const amount = price === "package" ? item.price : typeof price === "object" ? price.price.total : null;
  const amountText = amount === null ? null : formatBaht(amount, locale);

  return (
    <>
      <aside aria-label={summary.title} aria-busy={price === "loading"} className={`${cardClass} md:sticky md:top-6`}>
        <h2 className="text-h3 font-semibold">{summary.title}</h2>
        <ItemHeader {...item} />
        {price === "package" && (
          <p className="mt-4 flex flex-wrap items-baseline justify-between gap-x-4 border-t border-default pt-4">
            <span className="font-semibold">{label}</span>
            <span className="price ml-auto text-h2 font-semibold">{amountText}</span>
          </p>
        )}
        {typeof price === "object" && <PriceRows {...price} />}
        {price === "loading" && (
          <div className="mt-5 space-y-4">
            <Skeleton className="h-3.5" />
            <Skeleton className="h-3.5" />
            <Skeleton className="mt-6 h-8" />
            <Skeleton className="h-3.5" />
          </div>
        )}
        {price === "failed" && <p className="mt-4 text-small text-secondary">{summary.failed}</p>}
        <div className="mt-4 max-md:hidden">{action}</div>
        {note && <p className="mt-3 text-small text-secondary">{note}</p>}
      </aside>
      <p role="status" className="sr-only">
        {price === "loading" ? summary.loading : typeof price === "object" ? `${label} ${amountText}` : ""}
      </p>
      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-4 border-t border-default bg-surface px-4 py-3 shadow-[0_-4px_16px_rgb(0_0_0/0.08)] md:hidden">
        <p className="min-w-0">
          <span className="block text-caption text-secondary">{label}</span>
          <span className="price block text-h3 leading-normal font-semibold">{amountText ?? "–"}</span>
        </p>
        <div className="shrink-0">{action}</div>
      </div>
    </>
  );
}
