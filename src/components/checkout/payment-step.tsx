"use client";

import clsx from "clsx";
import { Check, CreditCard, QrCode, Wallet, type LucideIcon } from "lucide-react";
import { useId, type FormEvent, type Ref } from "react";
import { buttonClass } from "@/components/ui/button";
import { RequestAlert, useRetryLock } from "@/components/ui/request-alert";
import { useI18n } from "@/i18n/client";
import { editDraft, type CheckoutDraft } from "@/lib/checkout";
import { paymentMethods, type PaymentMethod } from "@/lib/pricing";
import { useCheckoutText } from "./checkout-text";
import { CouponField } from "./coupon-field";
import { cardClass } from "./layout";
import { StepHeading } from "./step-heading";
import type { DraftStore } from "./use-draft";
import type { QuoteState } from "./use-quote";

const icons: Record<PaymentMethod, LucideIcon> = { PROMPTPAY: QrCode, CARD: CreditCard, WALLET: Wallet };

interface PaymentStepProps {
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly formId: string;
  readonly draft: CheckoutDraft;
  readonly store: DraftStore;
  readonly quoteState: QuoteState;
  /** ราคาเดิมใช้ไม่ได้ตอนชำระเงิน จึงถูกส่งกลับมาขั้นนี้ */
  readonly quoteRejected: boolean;
  readonly onNext: () => void;
}

export function PaymentStep(props: PaymentStepProps) {
  const { headingRef, formId, draft, store, quoteState, quoteRejected, onNext } = props;
  const { t } = useI18n();
  const { checkout, paymentMethod: names } = useCheckoutText();
  const id = useId();
  const { quote, loading, error, retry } = quoteState;
  const locked = useRetryLock(error);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (quote && !loading && !error) onNext();
  };

  return (
    <div className="min-w-0 space-y-5 md:space-y-6">
      <form id={formId} onSubmit={submit} className={cardClass}>
        <StepHeading ref={headingRef} step={2}>
          {checkout.step2}
        </StepHeading>
        {quoteRejected && (
          <p role="alert" className="mt-3 rounded-md bg-status-pending-bg p-3 text-small text-status-pending-fg">
            {checkout.review.quoteRejected}
          </p>
        )}
        <fieldset className="mt-3 min-w-0 space-y-3">
          <legend className="sr-only">{checkout.method}</legend>
          {paymentMethods.map((method) => {
            const Icon = icons[method];
            const selected = method === draft.paymentMethod;
            return (
              <label
                key={method}
                className={clsx(
                  "relative flex cursor-pointer items-center gap-3 rounded-md border px-4 py-3",
                  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring-focus",
                  selected
                    ? "border-brand-primary bg-brand-primary-subtle ring-1 ring-brand-primary"
                    : "border-strong hover:border-focus",
                )}
              >
                <input
                  type="radio"
                  name={`${id}-method`}
                  value={method}
                  checked={selected}
                  onChange={() => store.update((current) => editDraft(current, { paymentMethod: method }))}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
                <Icon aria-hidden className={clsx("size-6 shrink-0", selected ? "text-brand-primary" : "text-secondary")} />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{names[method].name}</span>
                  <span className="block text-small text-secondary">{names[method].fee}</span>
                </span>
                <span
                  aria-hidden
                  className={clsx(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border",
                    selected ? "border-brand-primary bg-brand-primary text-inverse" : "border-strong",
                  )}
                >
                  {selected && <Check className="size-3.5" strokeWidth={3} />}
                </span>
              </label>
            );
          })}
        </fieldset>
        {error && (
          <div className="mt-4 space-y-3">
            <RequestAlert key={error.serial} error={error} />
            <button type="button" disabled={locked} onClick={retry} className={buttonClass("secondary", "sm")}>
              {t.common.retry}
            </button>
          </div>
        )}
      </form>
      <CouponField quoteState={quoteState} />
    </div>
  );
}
