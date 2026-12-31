"use client";

import type { ReactNode, Ref } from "react";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatNumber } from "@/i18n/format";
import { checkoutSteps, type CheckoutStep } from "@/lib/checkout";
import { useCheckoutText } from "./checkout-text";

interface StepHeadingProps {
  readonly ref: Ref<HTMLHeadingElement>;
  readonly step: CheckoutStep;
  readonly children: ReactNode;
}

/** รับ focus เมื่อเปลี่ยนขั้น Screen Reader จึงอ่าน "ขั้นที่ 2 จาก 3" ก่อนชื่อขั้น */
export function StepHeading({ ref, step, children }: StepHeadingProps) {
  const { locale } = useI18n();
  const { checkout } = useCheckoutText();
  return (
    <h2 ref={ref} tabIndex={-1} className="w-fit rounded-sm text-h3 font-semibold">
      <span className="sr-only">
        {fillTemplate(checkout.stepPosition, {
          step: formatNumber(step, locale),
          total: formatNumber(checkoutSteps.length, locale),
        })}
        :{" "}
      </span>
      {children}
    </h2>
  );
}
