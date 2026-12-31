"use client";

import clsx from "clsx";
import { Check, LoaderCircle, X } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { formatNumber } from "@/i18n/format";
import { checkoutSteps, type CheckoutStep } from "@/lib/checkout";
import { useCheckoutText } from "./checkout-text";

interface StepperProps {
  readonly current: CheckoutStep | "done";
  readonly state?: "default" | "loading" | "error";
  /** ไม่ส่งมาคือกลับไปแก้ขั้นก่อนหน้าไม่ได้ */
  readonly onSelect?: (step: CheckoutStep) => void;
}

export function Stepper({ current, state = "default", onSelect }: StepperProps) {
  const { locale } = useI18n();
  const { checkout: t } = useCheckoutText();
  const position = current === "done" ? checkoutSteps.length + 1 : current;
  const labels = { 1: t.step1, 2: t.step2, 3: t.step3 };

  return (
    <ol aria-label={t.steps} className="mt-4 grid grid-cols-3 md:mt-6">
      {checkoutSteps.map((step) => {
        const done = step < position;
        const active = step === position;
        const number = formatNumber(step, locale);
        const content = (
          <>
            <span
              className={clsx(
                "flex size-11 items-center justify-center rounded-full border-2 font-semibold",
                done && "border-brand-primary bg-brand-primary text-inverse group-hover:border-brand-primary-hover group-hover:bg-brand-primary-hover",
                active && state !== "error" && "border-brand-primary bg-brand-primary-subtle text-brand-primary",
                active && state === "error" && "border-status-failed-fg bg-status-failed-bg text-status-failed-fg",
                step > position && "border-default bg-subtle text-muted",
              )}
            >
              {done && <Check aria-hidden className="size-5" />}
              {active && state === "loading" && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
              {active && state === "error" && <X aria-hidden className="size-5" />}
              {!done && !(active && state !== "default") && <span aria-hidden>{number}</span>}
            </span>
            <span
              className={clsx(
                "mt-2 px-1 text-center text-caption md:text-small",
                active ? "font-semibold" : "group-hover:underline group-hover:underline-offset-4",
                active && state === "error" && "text-status-failed-fg",
                step > position && "text-muted",
              )}
            >
              {number}. {labels[step]}
              {done && <span className="sr-only"> ({t.stepDone})</span>}
            </span>
          </>
        );
        return (
          <li key={step} aria-current={active ? "step" : undefined} className="relative flex flex-col items-center">
            {step > 1 && (
              <span
                aria-hidden
                className={clsx(
                  "absolute top-5.25 right-[calc(50%+1.875rem)] left-[calc(-50%+1.875rem)] h-0.5",
                  step <= position ? "bg-brand-primary" : "bg-(--border-default)",
                )}
              />
            )}
            {done && onSelect ? (
              <button
                type="button"
                onClick={() => onSelect(step)}
                className="group flex cursor-pointer flex-col items-center rounded-md"
              >
                {content}
              </button>
            ) : (
              <span className="flex flex-col items-center">{content}</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
