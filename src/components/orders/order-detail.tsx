"use client";

import { Printer, RefreshCw, SearchX } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { useCheckoutText } from "@/components/checkout/checkout-text";
import { cardClass } from "@/components/checkout/layout";
import { ItemHeader } from "@/components/checkout/order-summary";
import { PriceRows } from "@/components/checkout/price-rows";
import { PromptPayPanel } from "@/components/checkout/promptpay-panel";
import { TopupCode } from "@/components/checkout/topup-code";
import { buttonClass } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { ErrorState, RetryButton } from "@/components/ui/error-state";
import { StateCard } from "@/components/ui/state-card";
import { StatusBadge } from "@/components/ui/status-badge";
import { useCountdown } from "@/components/ui/use-countdown";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatDateTime } from "@/i18n/format";
import { orderDetailSchema } from "@/lib/api-schemas";
import { cancelOrder } from "@/lib/cancel-order";
import { checkoutHref } from "@/lib/checkout-item";
import { wasCharged, type OrderDetail as Order } from "@/lib/order";
import {
  createOrderTracker,
  displayedOrder,
  initialOrderTrackerView,
  type OrderTracker,
  type OrderTrackerView,
} from "@/lib/order-tracker";
import type { StreamState } from "@/lib/order-stream";
import { getJson } from "@/lib/request-error";
import { canCancel, isSseActive } from "@/lib/state-machine";
import { CancelDialog } from "./cancel-dialog";
import { ConnectionBadge } from "./connection-badge";
import { LoginRequired } from "./login-required";
import { Notice } from "./notice";
import { OrderDetailSkeleton } from "./order-detail-skeleton";
import { OrderReceipt } from "./order-receipt";
import { OrderTimeline } from "./order-timeline";
import { useOrdersText, type OrdersText } from "./orders-text";
import { useCancelNotice } from "./use-cancel-notice";
import { useOrderStream } from "./use-order-stream";

export function OrderDetail({ orderId }: { orderId: string }) {
  const { locale } = useI18n();
  const { detail: t } = useOrdersText().orders;
  const tracker = useMemo(
    () =>
      createOrderTracker({
        orderId,
        load: async (signal) =>
          orderDetailSchema.parse(await getJson(`/api/orders/${orderId}`, undefined, { signal })),
        cancel: () => cancelOrder(orderId),
        onWarning: (warning) => console.warn("[order] Rejected status change", warning),
      }),
    [orderId],
  );
  const view = useSyncExternalStore(tracker.subscribe, tracker.getView, () => initialOrderTrackerView);

  useEffect(() => {
    tracker.refresh();
    return tracker.stop;
  }, [tracker]);

  // เปิดหลังโหลดออเดอร์แล้วเท่านั้น ออเดอร์ที่จบแล้วจึงไม่ใช้โควตา Redis และเมื่อเปิดแล้วจะโหลดซ้ำเพื่อปิดช่องว่าง
  const streaming = view.stopped === null && view.order !== null && isSseActive(view.order.status);
  const connection = useOrderStream({
    enabled: streaming,
    onEvent: tracker.receive,
    onResync: tracker.refresh,
  });

  if (view.stopped === "loginRequired") return <LoginRequired />;
  if (view.stopped === "notFound") {
    return (
      <div className="mt-6 md:mt-10">
        <StateCard Icon={SearchX} tone="neutral" title={t.notFoundTitle} body={t.notFoundBody}>
          <Link href={`/${locale}/orders`} prefetch={false} className={buttonClass("primary")}>
            {t.backToList}
          </Link>
        </StateCard>
      </div>
    );
  }
  const order = displayedOrder(view);
  if (order) {
    return <OrderScreen order={order} view={view} tracker={tracker} connection={streaming ? connection : null} />;
  }
  if (view.error) {
    const { serial, kind, code, retryAfterSeconds } = view.error;
    return (
      <div className="mt-6">
        <ErrorState
          key={serial}
          kind={kind}
          code={code}
          retryAfterSeconds={retryAfterSeconds}
          onRetry={tracker.refresh}
        />
      </div>
    );
  }
  return <OrderDetailSkeleton label={t.loading} />;
}

type StatusText = keyof OrdersText["orders"]["detail"]["status"];

function statusText(order: Order, complete: boolean): StatusText {
  switch (order.status) {
    case "PENDING_PAYMENT":
      if (order.paymentMethod !== "PROMPTPAY") return "confirming";
      return order.paymentExpiresAt === null ? "waitingNoExpiry" : "waiting";
    case "PAID":
      return "paid";
    case "PROCESSING":
      return "processing";
    case "COMPLETED":
      return "completed";
    case "FAILED":
      if (wasCharged(order)) return "failedPaid";
      return complete ? "failedUnpaid" : "failedChecking";
    case "EXPIRED":
      return "expired";
    case "CANCELLED":
      return "cancelled";
    case "REFUNDED":
      return "refunded";
  }
}

interface OrderScreenProps {
  readonly order: Order;
  readonly view: OrderTrackerView;
  readonly tracker: OrderTracker;
  /** null คือไม่ต้องฟังแล้ว */
  readonly connection: StreamState | null;
}

function OrderScreen({ order, view, tracker, connection }: OrderScreenProps) {
  const { locale, t: common } = useI18n();
  const { orders, orderStatus } = useOrdersText();
  const { checkout, paymentMethod } = useCheckoutText();
  const { detail: t } = orders;
  const [cancelOpen, setCancelOpen] = useState(false);
  const { notice, showResult, dismiss } = useCancelNotice();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const payRef = useRef<HTMLHeadingElement>(null);

  const { status, paymentExpiresAt } = order;
  const remaining = useCountdown(paymentExpiresAt === null ? 0 : Date.parse(paymentExpiresAt));
  const waiting = status === "PENDING_PAYMENT" && order.paymentMethod === "PROMPTPAY";
  const timeIsUp = waiting && paymentExpiresAt !== null && remaining === 0;
  const text = statusText(order, view.complete);
  const method = paymentMethod[order.paymentMethod].name;

  // หมดเวลาแล้วให้ server เป็นผู้ตัดสินสถานะ
  useEffect(() => {
    if (timeIsUp) tracker.refresh();
  }, [timeIsUp, tracker]);

  const confirmCancel = async () => {
    dismiss();
    const pending = tracker.cancel();
    // ปิด dialog ให้เสร็จก่อน เพราะปุ่มที่จะได้ focus คืนกำลังจะหายไป
    flushSync(() => setCancelOpen(false));
    headingRef.current?.focus();
    const result = await pending;
    if (result) showResult(order.id, result);
  };

  let restartLabel: string | null = null;
  if (text === "failedUnpaid") restartLabel = t.retry;
  else if (text === "expired" || (text === "cancelled" && !view.cancelling)) restartLabel = t.orderAgain;

  return (
    <>
      <OrderReceipt order={order} />
      {view.error && (
        <div
          key={view.error.serial}
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-status-failed-bg p-3 text-small text-status-failed-fg print:hidden"
        >
          <p className="min-w-0">
            <span className="block font-semibold">{common.error[view.error.kind].title}</span>
            {orders.staleTitle}
          </p>
          <RetryButton onRetry={tracker.refresh} waitSeconds={view.error.retryAfterSeconds} />
        </div>
      )}
      <section className={`${cardClass} mt-4 md:mt-6 print:hidden`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <StatusBadge status={status} label={orderStatus[status]} />
          {connection && <ConnectionBadge state={connection} />}
        </div>
        <div className="mt-3 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            <div role="status">
              <h1 ref={headingRef} tabIndex={-1} className="w-fit rounded-sm text-h2 font-bold">
                {t.status[text].title}
              </h1>
              <p className="text-secondary">
                {fillTemplate(t.status[text].body, {
                  time: paymentExpiresAt === null ? "" : formatDateTime(paymentExpiresAt, locale),
                  method,
                  package: order.packageName,
                })}
              </p>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-4 text-small">
              <p className="flex items-center gap-1">
                <span className="font-mono font-semibold wrap-anywhere">{order.id}</span>
                <CopyButton
                  value={order.id}
                  label={fillTemplate(orders.copyId, { id: order.id })}
                  copied={orders.copied}
                  failed={orders.copyFailed}
                />
              </p>
              <p className="text-secondary">
                {fillTemplate(t.orderedAt, { time: formatDateTime(order.createdAt, locale) })}
              </p>
            </div>
          </div>
          <div className="flex flex-col gap-3 empty:hidden md:max-w-90 md:shrink-0 md:items-end">
            {canCancel(status) && (
              <div className="flex flex-col gap-3 md:flex-row">
                {waiting && !timeIsUp && (
                  <button
                    type="button"
                    onClick={() => {
                      payRef.current?.scrollIntoView({ block: "start" });
                      payRef.current?.focus({ preventScroll: true });
                    }}
                    className={buttonClass("primary", "md", "whitespace-nowrap")}
                  >
                    {t.payNow}
                  </button>
                )}
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setCancelOpen(true)}
                  className={buttonClass(
                    "secondary",
                    "md",
                    "border-status-failed-fg! bg-status-failed-bg! text-status-failed-fg! whitespace-nowrap",
                  )}
                >
                  {t.cancel}
                </button>
              </div>
            )}
            {status === "COMPLETED" && (
              <button type="button" onClick={() => window.print()} className={buttonClass("secondary", "md", "whitespace-nowrap")}>
                <Printer aria-hidden className="size-5" />
                {t.print}
              </button>
            )}
            {restartLabel && (
              <>
                <Link
                  href={checkoutHref(locale, order.gameSlug, order.packageId)}
                  prefetch={false}
                  aria-describedby="retry-note"
                  className={buttonClass("primary", "md", "whitespace-nowrap")}
                >
                  <RefreshCw aria-hidden className="size-5" />
                  {restartLabel}
                </Link>
                <p id="retry-note" className="text-small text-secondary md:text-right">
                  {t.retryNote}
                </p>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 pb-8 print:hidden md:mt-6 md:grid-cols-[minmax(0,1fr)_20rem] md:items-start md:gap-6 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <div className="min-w-0 space-y-5 md:space-y-6">
          {order.topupCode && (
            <section className={cardClass}>
              <TopupCode code={order.topupCode} />
              <p className="mt-2 text-small text-secondary">{t.codeWarning}</p>
            </section>
          )}
          <section className={cardClass}>
            <h2 className="text-h3 font-semibold">{t.timeline}</h2>
            <OrderTimeline history={order.history} />
          </section>
          {waiting && !timeIsUp && (
            <section aria-labelledby="pay-title">
              <h2 id="pay-title" ref={payRef} tabIndex={-1} className="mb-3 w-fit rounded-sm text-h3 font-semibold">
                {t.payTitle}
              </h2>
              <PromptPayPanel
                order={order}
                remainingSeconds={paymentExpiresAt === null ? null : remaining}
                onUpdate={tracker.accept}
              />
            </section>
          )}
        </div>
        <div className="space-y-5 md:space-y-6">
          <section className={cardClass}>
            <h2 className="text-h3 font-semibold">{t.info}</h2>
            <ItemHeader gameSlug={order.gameSlug} gameName={order.gameName[locale]} packageName={order.packageName} />
            <dl className="mt-4 flex gap-6 border-t border-default pt-4 text-small">
              <dt className="text-secondary">{checkout.player.label}</dt>
              <dd className="min-w-0">
                <span className="block font-mono font-semibold">{order.playerIdMasked}</span>
                <span className="wrap-anywhere text-secondary">{order.nickname}</span>
              </dd>
            </dl>
          </section>
          <section className={cardClass}>
            <h2 className="text-h3 font-semibold">{t.payment}</h2>
            <p className="mt-4 flex justify-between gap-4 text-small">
              <span className="text-secondary">{t.method}</span>
              <span className="font-semibold">{method}</span>
            </p>
            <PriceRows price={order.price} paymentMethod={order.paymentMethod} couponCode={order.couponCode} />
          </section>
        </div>
      </div>
      <CancelDialog
        order={cancelOpen ? order : null}
        onConfirm={confirmCancel}
        onClose={() => setCancelOpen(false)}
      />
      <Notice notice={notice} onDismiss={dismiss} />
    </>
  );
}
