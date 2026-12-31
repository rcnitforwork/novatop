"use client";

import { Tag, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { FieldError, inputClass } from "@/components/ui/field-error";
import { SubmitButton } from "@/components/ui/submit-button";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatBaht } from "@/i18n/format";
import { useCheckoutText } from "./checkout-text";
import { cardClass } from "./layout";
import type { QuoteState } from "./use-quote";

export function CouponField({ quoteState }: { quoteState: QuoteState }) {
  const { locale } = useI18n();
  const { checkout, couponError: messages } = useCheckoutText();
  const t = checkout.coupon;
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const submittedRef = useRef(false);
  const [empty, setEmpty] = useState(false);
  const { quote, couponError, applying } = quoteState;
  const applied = quote?.couponCode ? { code: quote.couponCode, discount: quote.price.discount } : null;
  const appliedCode = applied?.code;
  const error = empty ? t.empty : couponError && messages[couponError];

  useEffect(() => {
    if (applying || !submittedRef.current) return;
    submittedRef.current = false;
    if (couponError) inputRef.current?.focus();
    else if (appliedCode && inputRef.current) inputRef.current.value = "";
  }, [applying, couponError, appliedCode]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (applying) return;
    const value = inputRef.current?.value.trim().toUpperCase();
    if (!value) {
      setEmpty(true);
      inputRef.current?.focus();
      return;
    }
    submittedRef.current = true;
    quoteState.applyCoupon(value);
  };

  return (
    <form noValidate onSubmit={submit} className={cardClass}>
      <h3 className="text-h3 font-semibold">{t.title}</h3>
      <label htmlFor={`${id}-code`} className="mt-3 block text-small font-semibold">
        {t.label}
      </label>
      <div className="mt-1 flex items-start gap-3">
        <input
          ref={inputRef}
          id={`${id}-code`}
          type="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={32}
          placeholder={t.placeholder}
          onChange={() => {
            setEmpty(false);
            quoteState.clearCouponError();
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${inputClass} min-w-0 flex-1 not-placeholder-shown:uppercase`}
        />
        <SubmitButton variant="secondary" pending={applying} pendingLabel={t.applying} className="shrink-0 px-4!">
          {t.apply}
        </SubmitButton>
      </div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
      <div role="status">
        {applied && (
          <div className="mt-4 flex items-center gap-3 rounded-md bg-status-completed-bg py-2 pr-1 pl-4 text-status-completed-fg">
            <Tag aria-hidden className="size-5 shrink-0" />
            <div className="min-w-0 flex-1 text-small">
              <p className="font-mono font-semibold">{applied.code}</p>
              <p>{t.applied}</p>
            </div>
            <span className="price font-medium">{formatBaht(-applied.discount, locale)}</span>
            <button
              type="button"
              aria-label={fillTemplate(t.remove, { code: applied.code })}
              onClick={() => {
                quoteState.removeCoupon();
                inputRef.current?.focus();
              }}
              className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-surface"
            >
              <X aria-hidden className="size-5" />
            </button>
          </div>
        )}
      </div>
    </form>
  );
}
