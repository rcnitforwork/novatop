"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { RequestAlert, useRetryLock } from "@/components/ui/request-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatNumber } from "@/i18n/format";
import {
  currentQuote,
  editDraft,
  resolveStep,
  type CheckoutDraft,
  type CheckoutStep,
  type SubmitFailure,
} from "@/lib/checkout";
import { gamePackageHref, type CheckoutItem } from "@/lib/checkout-item";
import type { OrderDetail } from "@/lib/order";
import type { CouponErrorCode } from "@/lib/pricing";
import type { RequestError } from "@/lib/request-error";
import { loginHref } from "@/lib/safe-redirect";
import { CheckoutSkeleton } from "./checkout-skeleton";
import { useCheckoutText } from "./checkout-text";
import { CheckoutUnavailable } from "./checkout-unavailable";
import { checkoutGridClass } from "./layout";
import { OrderSummary } from "./order-summary";
import { PaymentStep } from "./payment-step";
import { PlayerStep, usePlayerCheck } from "./player-step";
import { PriceChangedDialog, type PriceChange } from "./price-changed-dialog";
import { ReviewStep } from "./review-step";
import { Stepper } from "./stepper";
import { useDraft, type DraftStore } from "./use-draft";
import { useQuote } from "./use-quote";
import { useSubmitOrder } from "./use-submit-order";

const STEP_PARAM = "step";

function urlWithStep(step: CheckoutStep): URL {
  const url = new URL(window.location.href);
  url.searchParams.set(STEP_PARAM, String(step));
  return url;
}

/** เพิ่มประวัติของเบราว์เซอร์ ปุ่ม Back จึงกลับไปขั้นก่อนหน้า และ refresh แล้วอยู่ขั้นเดิม */
function goToStep(step: CheckoutStep): void {
  window.history.pushState(null, "", urlWithStep(step));
}

interface CheckoutFlowProps {
  readonly accountId: string;
  readonly item: CheckoutItem;
  readonly onCreated: (order: OrderDetail) => void;
}

export function CheckoutFlow({ accountId, item, onCreated }: CheckoutFlowProps) {
  const { checkout } = useCheckoutText();
  const { draft, store } = useDraft(accountId, item.gameSlug, item.packageId);
  if (!draft) return <CheckoutSkeleton label={checkout.loading} />;
  return <CheckoutSteps item={item} draft={draft} store={store} onCreated={onCreated} />;
}

interface StepProps {
  readonly item: CheckoutItem;
  readonly draft: CheckoutDraft;
  readonly store: DraftStore;
}

function CheckoutSteps({ onCreated, ...props }: StepProps & Pick<CheckoutFlowProps, "onCreated">) {
  const requested = useSearchParams().get(STEP_PARAM);
  const step = resolveStep(props.draft, requested);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);
  /** เหตุผลที่ถูกส่งกลับจากขั้นที่ 3 */
  const [rejection, setRejection] = useState<SubmitFailure | null>(null);

  useEffect(() => {
    // ถูกส่งกลับมาขั้นก่อนหน้า URL ต้องตามมาด้วย ไม่อย่างนั้นพอข้อมูลครบอีกครั้งจะข้ามไปขั้น 3 เอง
    if (Number(requested) > step) window.history.replaceState(null, "", urlWithStep(step));
  }, [requested, step]);

  useEffect(() => {
    // ไม่ย้าย focus ตอนเปิดหน้าครั้งแรก
    if (previousStep.current === step) return;
    previousStep.current = step;
    headingRef.current?.focus();
  }, [step]);

  if (rejection?.type === "packageUnavailable") return <CheckoutUnavailable gameSlug={props.item.gameSlug} />;

  switch (step) {
    case 1:
      return <PlayerScreen {...props} headingRef={headingRef} />;
    case 2:
      return (
        <PaymentScreen
          {...props}
          headingRef={headingRef}
          couponError={rejection?.type === "couponRejected" ? rejection.code : null}
          quoteRejected={rejection?.type === "quoteRejected"}
          onRejectionSeen={() => setRejection(null)}
          onNext={() => {
            setRejection(null);
            goToStep(3);
          }}
        />
      );
    case 3:
      return <ReviewScreen {...props} headingRef={headingRef} onCreated={onCreated} onRejected={setRejection} />;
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

interface PaymentScreenProps extends ScreenProps {
  readonly couponError: CouponErrorCode | null;
  readonly quoteRejected: boolean;
  readonly onRejectionSeen: () => void;
  readonly onNext: () => void;
}

function PaymentScreen(props: PaymentScreenProps) {
  const { item, draft, store, headingRef, couponError, quoteRejected, onRejectionSeen, onNext } = props;
  const formId = useId();
  const label = useNextLabel(3);
  const quoteState = useQuote({ draft, store, rejectedCoupon: couponError, onRejectionSeen });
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
          quoteRejected={quoteRejected}
          onNext={onNext}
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

interface ReviewScreenProps extends ScreenProps {
  readonly onCreated: (order: OrderDetail) => void;
  readonly onRejected: (failure: SubmitFailure) => void;
}

function ReviewScreen({ item, draft, store, headingRef, onCreated, onRejected }: ReviewScreenProps) {
  const { locale } = useI18n();
  const formId = useId();
  const { review: t } = useCheckoutText().checkout;
  const [error, setError] = useState<RequestError | null>(null);
  const [priceChange, setPriceChange] = useState<PriceChange | null>(null);
  const retryLocked = useRetryLock(error);

  const { pending, submit } = useSubmitOrder({
    draft: store,
    onCreated: (order) => {
      onCreated(order);
      store.remove();
    },
    onFailure: (failure) => {
      setError(failure.type === "unknown" ? failure.error : null);
      switch (failure.type) {
        case "unknown":
          break;
        case "priceChanged":
          setPriceChange(failure);
          break;
        case "loginRequired":
          // key ยังอยู่ใน draft กลับมาแล้วตรวจผลด้วย key เดิมได้
          window.location.assign(loginHref(`${window.location.pathname}${window.location.search}`));
          break;
        default:
          setPriceChange(null);
          onRejected(failure);
      }
    },
  });

  /** ส่งไปแล้วแต่ยังไม่รู้ผล รวมถึงกรณี refresh ระหว่างรอ */
  const unresolved = draft.attempt !== null && !pending;
  const pay = () => {
    if (!retryLocked) void submit();
  };

  return (
    <>
      <Stepper
        current={3}
        state={pending ? "loading" : unresolved ? "error" : "default"}
        onSelect={draft.attempt ? undefined : goToStep}
      />
      <div className={checkoutGridClass}>
        <ReviewStep
          headingRef={headingRef}
          formId={formId}
          item={item}
          draft={draft}
          locked={pending || draft.attempt !== null}
          onEdit={goToStep}
          onSubmit={pay}
        >
          {unresolved && (
            <div className="mt-3 space-y-3">
              {error && !priceChange && <RequestAlert key={error.serial} error={error} />}
              <div role="alert" className="rounded-md bg-status-pending-bg p-3 text-small text-status-pending-fg">
                <p className="font-semibold">{t.unknownTitle}</p>
                <p>{t.unknownBody}</p>
              </div>
            </div>
          )}
        </ReviewStep>
        <OrderSummary
          item={item}
          price={currentQuote(draft) ?? "failed"}
          note={t.lockNote}
          action={
            <SubmitButton
              form={formId}
              pending={pending}
              locked={retryLocked}
              pendingLabel={t.paying}
              className="md:w-full"
            >
              {unresolved ? t.checkResult : t.pay}
            </SubmitButton>
          }
        />
      </div>
      <PriceChangedDialog
        change={priceChange}
        pending={pending}
        error={error}
        packageHref={gamePackageHref(locale, item.gameSlug, item.packageId)}
        onAccept={() => {
          if (retryLocked || !priceChange) return;
          // ถ้าการยืนยันครั้งก่อนยังไม่รู้ผล draft จะไม่เปลี่ยน และส่งซ้ำด้วย key เดิม
          store.update((current) => editDraft(current, { quote: priceChange.quote }));
          void submit();
        }}
        onClose={() => setPriceChange(null)}
      />
    </>
  );
}
