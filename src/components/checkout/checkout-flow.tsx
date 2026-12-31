"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef } from "react";
import { buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatNumber } from "@/i18n/format";
import { currentQuote, resolveStep, type CheckoutDraft, type CheckoutStep } from "@/lib/checkout";
import type { CheckoutItem } from "@/lib/checkout-item";
import { CheckoutSkeleton } from "./checkout-skeleton";
import { useCheckoutText } from "./checkout-text";
import { checkoutGridClass } from "./layout";
import { OrderSummary } from "./order-summary";
import { PaymentStep } from "./payment-step";
import { PlayerStep, usePlayerCheck } from "./player-step";
import { ReviewStep } from "./review-step";
import { Stepper } from "./stepper";
import { useDraft, type DraftStore } from "./use-draft";
import { useQuote } from "./use-quote";

const STEP_PARAM = "step";

/** เพิ่มประวัติของเบราว์เซอร์ ปุ่ม Back จึงกลับไปขั้นก่อนหน้า และ refresh แล้วอยู่ขั้นเดิม */
function goToStep(step: CheckoutStep): void {
  const url = new URL(window.location.href);
  url.searchParams.set(STEP_PARAM, String(step));
  window.history.pushState(null, "", url);
}

interface CheckoutFlowProps {
  readonly accountId: string;
  readonly item: CheckoutItem;
}

export function CheckoutFlow({ accountId, item }: CheckoutFlowProps) {
  const { checkout } = useCheckoutText();
  const { draft, store } = useDraft(accountId, item.gameSlug, item.packageId);
  if (!draft) return <CheckoutSkeleton label={checkout.loading} />;
  return <CheckoutSteps item={item} draft={draft} store={store} />;
}

interface StepProps {
  readonly item: CheckoutItem;
  readonly draft: CheckoutDraft;
  readonly store: DraftStore;
}

function CheckoutSteps(props: StepProps) {
  const step = resolveStep(props.draft, useSearchParams().get(STEP_PARAM));
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);

  useEffect(() => {
    // ไม่ย้าย focus ตอนเปิดหน้าครั้งแรก
    if (previousStep.current === step) return;
    previousStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  switch (step) {
    case 1:
      return <PlayerScreen {...props} headingRef={headingRef} />;
    case 2:
      return <PaymentScreen {...props} headingRef={headingRef} />;
    case 3:
      return <ReviewScreen {...props} headingRef={headingRef} />;
  }
}

type ScreenProps = StepProps & { readonly headingRef: React.RefObject<HTMLHeadingElement | null> };

function useNextLabel(step: CheckoutStep): string {
  const { locale } = useI18n();
  return fillTemplate(useCheckoutText().checkout.goToStep, { step: formatNumber(step, locale) });
}

function PlayerScreen({ item, draft, store, headingRef }: ScreenProps) {
  const formId = useId();
  const label = useNextLabel(2);
  const { check, checkNow } = usePlayerCheck(draft, store);
  const failed = check.status === "notFound" || check.status === "failed";
  return (
    <>
      <Stepper current={1} state={failed ? "error" : "default"} />
      <div className={checkoutGridClass}>
        <PlayerStep
          headingRef={headingRef}
          formId={formId}
          draft={draft}
          store={store}
          check={check}
          checkNow={checkNow}
          onNext={() => goToStep(2)}
        />
        <OrderSummary
          item={item}
          price="package"
          action={
            // กดได้เสมอ เพื่อบอกได้ว่าขาดอะไรและย้าย focus ไปช่องที่ผิด
            <button type="submit" form={formId} className={buttonClass("primary", "md", "md:w-full")}>
              {label}
            </button>
          }
        />
      </div>
    </>
  );
}

function PaymentScreen({ item, draft, store, headingRef }: ScreenProps) {
  const formId = useId();
  const label = useNextLabel(3);
  const quoteState = useQuote({ draft, store, initialCouponError: null });
  const { quote, loading, error } = quoteState;
  return (
    <>
      <Stepper current={2} state={error ? "error" : "default"} onSelect={goToStep} />
      <div className={checkoutGridClass}>
        <PaymentStep
          headingRef={headingRef}
          formId={formId}
          draft={draft}
          store={store}
          quoteState={quoteState}
          onNext={() => goToStep(3)}
        />
        <OrderSummary
          item={item}
          price={quote ?? (error ? "failed" : "loading")}
          action={
            <button
              type="submit"
              form={formId}
              disabled={loading || error !== null}
              className={buttonClass("primary", "md", "md:w-full")}
            >
              {label}
            </button>
          }
        />
      </div>
    </>
  );
}

function ReviewScreen({ item, draft, headingRef }: ScreenProps) {
  const formId = useId();
  const { review } = useCheckoutText().checkout;
  return (
    <>
      <Stepper current={3} onSelect={goToStep} />
      <div className={checkoutGridClass}>
        <ReviewStep
          headingRef={headingRef}
          formId={formId}
          item={item}
          draft={draft}
          locked={false}
          onEdit={goToStep}
          onSubmit={() => {}}
        />
        <OrderSummary item={item} price={currentQuote(draft) ?? "failed"} note={review.lockNote} action={null} />
      </div>
    </>
  );
}
