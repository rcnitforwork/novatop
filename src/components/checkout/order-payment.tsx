"use client";

import { LogIn, SearchX } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { buttonClass } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { StateCard } from "@/components/ui/state-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { useCountdown } from "@/components/ui/use-countdown";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatDateTime } from "@/i18n/format";
import { gamePackageHref } from "@/lib/checkout-item";
import { orderHref } from "@/lib/order-query";
import { wasCharged, type OrderDetail } from "@/lib/order";
import { loginHref } from "@/lib/safe-redirect";
import { CheckoutSkeleton } from "./checkout-skeleton";
import { useCheckoutText, type CheckoutText } from "./checkout-text";
import { cardClass, checkoutGridClass } from "./layout";
import { ItemHeader } from "./order-summary";
import { PriceRows } from "./price-rows";
import { PromptPayPanel } from "./promptpay-panel";
import { Stepper } from "./stepper";
import { TopupCode } from "./topup-code";
import { useOrderStatus } from "./use-order-status";

/** หลังสร้างออเดอร์แล้ว URL มีแค่ Order ID จึง refresh ได้โดยไม่สร้างซ้ำ */
export function OrderPayment({ orderId }: { orderId: string }) {
  const { locale } = useI18n();
  const { payment: t, chooseGame } = useCheckoutText().checkout;
  const { order, error, stopped, refresh, accept } = useOrderStatus(orderId);

  if (stopped === "loginRequired") {
    return (
      <div className="mt-6 md:mt-10">
        <StateCard Icon={LogIn} tone="warning" title={t.loginTitle} body={t.loginBody}>
          <Link
            href={loginHref(`/${locale}/checkout?${new URLSearchParams({ order: orderId })}`)}
            prefetch={false}
            className={buttonClass("primary")}
          >
            {t.login}
          </Link>
        </StateCard>
      </div>
    );
  }
  if (stopped === "notFound") {
    return (
      <div className="mt-6 md:mt-10">
        <StateCard Icon={SearchX} tone="neutral" title={t.notFoundTitle} body={t.notFoundBody}>
          <Link href={`/${locale}`} className={buttonClass("primary")}>
            {chooseGame}
          </Link>
        </StateCard>
      </div>
    );
  }
  if (order) return <OrderScreen order={order} updateFailed={error !== null} refresh={refresh} accept={accept} />;
  if (error) {
    return (
      <div className="mt-6 md:mt-10">
        <ErrorState
          key={error.serial}
          kind={error.kind}
          code={error.code}
          retryAfterSeconds={error.retryAfterSeconds}
          onRetry={refresh}
        />
      </div>
    );
  }
  return <CheckoutSkeleton label={t.loading} />;
}

type StatusText = keyof Pick<
  CheckoutText["checkout"]["payment"],
  | "waiting"
  | "waitingNoExpiry"
  | "confirming"
  | "paid"
  | "processing"
  | "completed"
  | "failedUnpaid"
  | "failedPaid"
  | "expired"
  | "cancelled"
  | "refunded"
>;

function statusText(order: OrderDetail, timeIsUp: boolean): StatusText {
  switch (order.status) {
    case "PENDING_PAYMENT":
      if (order.paymentMethod !== "PROMPTPAY") return "confirming";
      if (order.paymentExpiresAt === null) return "waitingNoExpiry";
      return timeIsUp ? "expired" : "waiting";
    case "PAID":
      return "paid";
    case "PROCESSING":
      return "processing";
    case "COMPLETED":
      return "completed";
    case "FAILED":
      // ล้มเหลวหลังตัดเงินแล้ว ห้ามบอกว่ายังไม่มีการตัดเงิน
      return wasCharged(order) ? "failedPaid" : "failedUnpaid";
    case "EXPIRED":
      return "expired";
    case "CANCELLED":
      return "cancelled";
    case "REFUNDED":
      return "refunded";
  }
}

interface OrderScreenProps {
  readonly order: OrderDetail;
  readonly updateFailed: boolean;
  readonly refresh: () => void;
  readonly accept: (order: OrderDetail) => void;
}

function OrderScreen({ order, updateFailed, refresh, accept }: OrderScreenProps) {
  const { locale } = useI18n();
  const { checkout, orderStatus } = useCheckoutText();
  const { payment: t, summary, chooseGame } = checkout;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { status, paymentExpiresAt } = order;

  // ยึดเวลาหมดอายุจาก server เสมอ refresh แล้วจึงไม่เริ่มนับ 15 นาทีใหม่
  const remaining = useCountdown(paymentExpiresAt === null ? 0 : Date.parse(paymentExpiresAt));
  const waiting = status === "PENDING_PAYMENT" && order.paymentMethod === "PROMPTPAY";
  // null คือไม่มีกำหนดหมดอายุ เช่น ออเดอร์ตัวอย่าง ห้ามแสดงว่าหมดเวลาหรือสร้างเวลาขึ้นเอง
  const timeIsUp = waiting && paymentExpiresAt !== null && remaining === 0;
  const text = statusText(order, timeIsUp);
  const canOrderAgain = text === "failedUnpaid" || text === "expired" || text === "cancelled";
  const failed = status === "FAILED" || text === "expired" || text === "cancelled";
  const done = status === "COMPLETED" || status === "REFUNDED";

  // หน้าก่อนหน้าหายไปแล้ว จึงต้องย้าย focus มาที่ผลของการชำระ
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <>
      <Stepper current={done ? "done" : 3} state={failed ? "error" : waiting ? "default" : "loading"} />
      <div className={checkoutGridClass}>
        <div className="min-w-0 space-y-5 md:space-y-6">
          <section className={cardClass}>
            <StatusBadge status={timeIsUp ? "EXPIRED" : status} label={orderStatus[timeIsUp ? "EXPIRED" : status]} />
            <div role="status">
              <h2 ref={headingRef} tabIndex={-1} className="mt-3 w-fit rounded-sm text-h2 font-bold">
                {t[text].title}
              </h2>
              <p className="text-secondary">
                {fillTemplate(t[text].body, {
                  time: paymentExpiresAt === null ? "" : formatDateTime(paymentExpiresAt, locale),
                })}
              </p>
            </div>
            <p className="mt-3 text-small text-secondary">
              {t.orderId} <span className="font-mono font-semibold text-primary">{order.id}</span>
            </p>
            {order.topupCode && (
              <div className="mt-4">
                <TopupCode code={order.topupCode} />
              </div>
            )}
            {updateFailed && (
              <div
                role="alert"
                className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-status-pending-bg p-3 text-small text-status-pending-fg"
              >
                <span>{t.updateFailed}</span>
                <button
                  type="button"
                  onClick={refresh}
                  className="min-h-6 cursor-pointer font-semibold underline underline-offset-4"
                >
                  {t.updateNow}
                </button>
              </div>
            )}
          </section>
          {waiting && !timeIsUp && (
            <PromptPayPanel order={order} remainingSeconds={paymentExpiresAt === null ? null : remaining} onUpdate={accept} />
          )}
        </div>
        <aside aria-label={summary.title} className={`${cardClass} mb-6 md:sticky md:top-6`}>
          <h2 className="text-h3 font-semibold">{summary.title}</h2>
          <ItemHeader gameSlug={order.gameSlug} gameName={order.gameName[locale]} packageName={order.packageName} />
          <p className="mt-3 text-small text-secondary">
            {checkout.player.label} <span className="font-mono text-primary">{order.playerIdMasked}</span> ·{" "}
            <span className="wrap-anywhere">{order.nickname}</span>
          </p>
          <PriceRows price={order.price} paymentMethod={order.paymentMethod} couponCode={order.couponCode} />
          <div className="mt-4 space-y-3">
            {canOrderAgain && (
              <Link
                href={gamePackageHref(locale, order.gameSlug, order.packageId)}
                prefetch={false}
                className={buttonClass("primary", "md", "w-full")}
              >
                {t.orderAgain}
              </Link>
            )}
            <Link href={orderHref(locale, order.id)} prefetch={false} className={buttonClass("secondary", "md", "w-full")}>
              {t.viewOrder}
            </Link>
            <Link href={`/${locale}`} className={buttonClass("secondary", "md", "w-full")}>
              {chooseGame}
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
