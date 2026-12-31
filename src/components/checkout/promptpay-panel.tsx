"use client";

import dynamic from "next/dynamic";
import { useRef, useState } from "react";
import { RequestAlert, useRetryLock } from "@/components/ui/request-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { SubmitButton } from "@/components/ui/submit-button";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatBaht, formatCountdown } from "@/i18n/format";
import { orderDetailSchema } from "@/lib/api-schemas";
import type { OrderDetail } from "@/lib/order";
import { postJson, RequestError } from "@/lib/request-error";
import { useCheckoutText } from "./checkout-text";
import { cardClass } from "./layout";

const QrCode = dynamic(() => import("./qr-code"), {
  ssr: false,
  loading: () => <Skeleton className="size-56 rounded-md!" />,
});

const WARNING_SECONDS = 120;

/** 409 แปลว่าสถานะเปลี่ยนไปแล้ว เช่น จ่ายสำเร็จจากครั้งก่อนที่คำตอบหาย server จะแนบออเดอร์ล่าสุดมา */
function orderFromConflict(error: RequestError): OrderDetail | null {
  const { details } = error;
  if (typeof details !== "object" || details === null || !("order" in details)) return null;
  const result = orderDetailSchema.safeParse(details.order);
  return result.success ? result.data : null;
}

interface PromptPayPanelProps {
  readonly order: OrderDetail;
  /** นับจาก paymentExpiresAt ของ server */
  readonly remainingSeconds: number;
  readonly onUpdate: (order: OrderDetail) => void;
}

export function PromptPayPanel({ order, remainingSeconds, onUpdate }: PromptPayPanelProps) {
  const { locale } = useI18n();
  const { payment: t, summary } = useCheckoutText().checkout;
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const locked = useRetryLock(error);

  const simulate = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      onUpdate(orderDetailSchema.parse(await postJson(`/api/orders/${order.id}/simulate-payment`, {})));
    } catch (caught) {
      const failure = caught instanceof RequestError ? caught : new RequestError("server");
      const latest = orderFromConflict(failure);
      if (latest) onUpdate(latest);
      else setError(failure);
    }
    inFlight.current = false;
    setPending(false);
  };

  return (
    <div className={`${cardClass} flex flex-col items-center text-center`}>
      <QrCode
        // ไม่ใช่รูปแบบของ PromptPay จริง แอปธนาคารจึงสแกนจ่ายไม่ได้
        value={`NOVATOP-MOCK:${order.id}:${order.total}`}
        label={fillTemplate(t.qrAlt, { id: order.id })}
      />
      <p className="mt-2 text-small text-secondary">{t.qrMock}</p>
      <p className="mt-4 text-small text-secondary">{summary.total}</p>
      <p className="price text-h2 font-semibold">{formatBaht(order.total, locale)}</p>
      <p className="mt-2 text-small text-secondary">
        {t.timeLeft}{" "}
        <span role="timer" className="price text-h3 font-semibold text-primary">
          {formatCountdown(remainingSeconds)}
        </span>
      </p>
      <p role="status" className="sr-only">
        {remainingSeconds <= WARNING_SECONDS && t.almostExpired}
      </p>
      <div className="mt-4 w-full max-w-90 space-y-3 text-left">
        {error && <RequestAlert key={error.serial} error={error} />}
        <SubmitButton
          type="button"
          variant="secondary"
          pending={pending}
          locked={locked}
          pendingLabel={t.simulating}
          onClick={simulate}
          className="w-full px-3!"
        >
          {t.simulate}
        </SubmitButton>
      </div>
    </div>
  );
}
