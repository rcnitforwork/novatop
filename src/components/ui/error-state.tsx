"use client";

import clsx from "clsx";
import { CircleAlert, Clock, RefreshCw, Server, WifiOff, type LucideIcon } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatNumber } from "@/i18n/format";
import type { ErrorKind } from "@/lib/request-error";
import { buttonClass } from "./button";
import { StateCard } from "./state-card";

const looks: Record<ErrorKind, { Icon: LucideIcon; tone: "neutral" | "warning" | "danger" }> = {
  network: { Icon: WifiOff, tone: "neutral" },
  server: { Icon: Server, tone: "danger" },
  validation: { Icon: CircleAlert, tone: "danger" },
  rateLimit: { Icon: Clock, tone: "warning" },
};

interface RetryButtonProps {
  readonly onRetry: () => void;
  /** เวลาจาก header Retry-After ปุ่มจะกดไม่ได้จนกว่าจะครบ */
  readonly waitSeconds?: number;
  readonly className?: string;
}

/** ให้ใส่ key ใหม่ทุกครั้งที่เกิด error เพื่อเริ่มนับถอยหลังใหม่ */
export function RetryButton({ onRetry, waitSeconds = 0, className }: RetryButtonProps) {
  const { locale, t } = useI18n();
  const [remaining, setRemaining] = useState(waitSeconds);
  const [isPending, startTransition] = useTransition();
  const waiting = remaining > 0;

  useEffect(() => {
    if (!waiting) return;
    const endsAt = Date.now() + waitSeconds * 1000;
    // เทียบกับนาฬิกาจริง เพราะแท็บที่ถูกซ่อนจะหน่วง setInterval
    const timer = setInterval(
      () => setRemaining(Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))),
      250,
    );
    return () => clearInterval(timer);
  }, [waiting, waitSeconds]);

  let label = t.common.retry;
  if (isPending) label = t.common.retrying;
  else if (waiting) {
    label = fillTemplate(t.common.retryIn, { seconds: formatNumber(remaining, locale) });
  }

  return (
    <button
      type="button"
      disabled={waiting || isPending}
      onClick={() => startTransition(onRetry)}
      className={buttonClass("primary", "md", clsx("whitespace-nowrap", className))}
    >
      <RefreshCw aria-hidden className={clsx("size-5 shrink-0", isPending && "animate-spin")} />
      {label}
    </button>
  );
}

interface ErrorStateProps {
  readonly kind: ErrorKind;
  readonly code?: string;
  readonly retryAfterSeconds?: number;
  readonly heading?: "h1" | "h2";
  readonly onRetry: () => void;
}

export function ErrorState({ kind, code, retryAfterSeconds, heading, onRetry }: ErrorStateProps) {
  const { t } = useI18n();
  return (
    <div role="alert" className="w-full">
      <StateCard {...looks[kind]} {...t.error[kind]} code={code} heading={heading}>
        <RetryButton onRetry={onRetry} waitSeconds={retryAfterSeconds} />
      </StateCard>
    </div>
  );
}
