"use client";

import Link from "next/link";
import type { FormEvent, ReactNode, Ref } from "react";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatBaht } from "@/i18n/format";
import type { CheckoutDraft, CheckoutStep } from "@/lib/checkout";
import { gamePackageHref, type CheckoutItem } from "@/lib/checkout-item";
import { maskPlayerId } from "@/lib/pricing";
import { useCheckoutText } from "./checkout-text";
import { cardClass } from "./layout";
import { StepHeading } from "./step-heading";

const editClass =
  "shrink-0 cursor-pointer text-small font-semibold text-brand-primary underline underline-offset-4 min-h-6 disabled:cursor-not-allowed disabled:text-muted disabled:no-underline";

interface ReviewStepProps {
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly formId: string;
  readonly item: CheckoutItem;
  readonly draft: CheckoutDraft;
  /** ระหว่างส่งคำสั่งซื้อ หรือยังไม่รู้ผลของครั้งก่อน */
  readonly locked: boolean;
  readonly onEdit: (step: CheckoutStep) => void;
  readonly onSubmit: () => void;
  /** ข้อความแจ้งผลของการชำระ */
  readonly children?: ReactNode;
}

export function ReviewStep({ headingRef, formId, item, draft, locked, onEdit, onSubmit, children }: ReviewStepProps) {
  const { locale } = useI18n();
  const { checkout, paymentMethod } = useCheckoutText();
  const { review: t, player, coupon } = checkout;

  const editButton = (step: CheckoutStep, name: string) => (
    <button type="button" disabled={locked} onClick={() => onEdit(step)} className={editClass}>
      {t.edit}
      <span className="sr-only"> {name}</span>
    </button>
  );
  const rows = [
    {
      label: t.package,
      value: item.packageName,
      detail: item.gameName,
      action: locked ? (
        <button type="button" disabled className={editClass}>
          {t.edit}
          <span className="sr-only"> {t.package}</span>
        </button>
      ) : (
        <Link href={gamePackageHref(locale, item.gameSlug, item.packageId)} prefetch={false} className={editClass}>
          {t.edit}
          <span className="sr-only"> {t.package}</span>
        </Link>
      ),
    },
    {
      label: player.label,
      value: <span className="font-mono">{maskPlayerId(draft.playerId)}</span>,
      detail: draft.nickname,
      action: editButton(1, player.label),
    },
    { label: t.method, value: paymentMethod[draft.paymentMethod].name, action: editButton(2, t.method) },
    {
      label: t.coupon,
      value: draft.couponCode ? <span className="font-mono">{draft.couponCode}</span> : coupon.none,
      detail:
        draft.couponCode && draft.quote
          ? fillTemplate(coupon.discount, { amount: formatBaht(draft.quote.price.discount, locale) })
          : undefined,
      action: editButton(2, t.coupon),
    },
  ];

  return (
    <form
      id={formId}
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        onSubmit();
      }}
      className={cardClass}
    >
      <StepHeading ref={headingRef} step={3}>
        {t.title}
      </StepHeading>
      {children}
      <dl className="mt-1 divide-y divide-(--border-default)">
        {rows.map(({ label, value, detail, action }) => (
          <div key={label} className="flex items-center gap-4 py-3">
            <dt className="w-24 shrink-0 text-small text-secondary md:w-40">{label}</dt>
            <dd className="min-w-0 flex-1 wrap-anywhere">
              <span className="block font-semibold">{value}</span>
              {detail && <span className="block text-small text-secondary">{detail}</span>}
            </dd>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
    </form>
  );
}
