"use client";

import { CircleX, Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatNumber } from "@/i18n/format";
import type { RequestError } from "@/lib/request-error";
import { serverNow } from "@/lib/server-clock";
import { useCountdown } from "./use-countdown";

interface RequestAlertProps {
  readonly error: RequestError;
  /** แทนข้อความมาตรฐาน เมื่อรู้สาเหตุจาก code แล้ว */
  readonly message?: string;
}

/** แถบ error ในฟอร์ม ข้อมูลที่กรอกยังอยู่ครบและกดปุ่มเดิมเพื่อลองใหม่ได้ */
export function RequestAlert({ error, message }: RequestAlertProps) {
  const { locale, t } = useI18n();
  const seconds = error.retryAfterSeconds ?? 0;
  const [endsAt] = useState(() => serverNow() + seconds * 1000);
  const remaining = useCountdown(endsAt);
  const Icon = error.kind === "rateLimit" ? Clock : CircleX;

  return (
    <div
      role="alert"
      className="flex items-start gap-2.5 rounded-md bg-status-failed-bg p-3 text-small text-status-failed-fg"
    >
      <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">{message ?? t.error[error.kind].title}</p>
        {!message && <p>{t.error.form[error.kind]}</p>}
        {remaining > 0 && (
          // ไม่ให้ Screen Reader อ่านซ้ำทุกวินาที
          <p aria-hidden>{fillTemplate(t.common.retryIn, { seconds: formatNumber(remaining, locale) })}</p>
        )}
      </div>
    </div>
  );
}

/** true ระหว่างที่ server ขอให้รอ (Retry-After) */
export function useRetryLock(error: RequestError | null): boolean {
  const [unlockedError, setUnlockedError] = useState<RequestError | null>(null);
  const seconds = error?.retryAfterSeconds ?? 0;

  useEffect(() => {
    if (!error || seconds === 0) return;
    const timer = setTimeout(() => setUnlockedError(error), seconds * 1000);
    return () => clearTimeout(timer);
  }, [error, seconds]);

  return error !== null && seconds > 0 && unlockedError !== error;
}
