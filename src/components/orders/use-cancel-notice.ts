"use client";

import { useCallback, useState } from "react";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatNumber } from "@/i18n/format";
import type { CancelResult } from "@/lib/cancel-order";
import type { NoticeContent } from "./notice";
import { useOrdersText } from "./orders-text";

/** แปลผลการยกเลิกเป็นข้อความ ใช้ร่วมกันทั้งหน้ารายการและหน้ารายละเอียด */
export function useCancelNotice() {
  const { locale } = useI18n();
  const { orders, orderStatus } = useOrdersText();
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const dismiss = useCallback(() => setNotice(null), []);

  const showResult = (id: string, result: CancelResult) => {
    const { cancel: t } = orders;
    const fail = (template: string, values: Record<string, string> = {}) =>
      setNotice({ tone: "error", message: fillTemplate(template, { id, ...values }) });
    switch (result.type) {
      case "cancelled":
        return setNotice({ tone: "success", message: fillTemplate(t.done, { id }) });
      case "changed":
        return fail(t.rejected, { status: orderStatus[result.order.status] });
      case "failed": {
        const { error, order } = result;
        if (error.kind === "rateLimit") {
          return fail(t.failedWait, { seconds: formatNumber(error.retryAfterSeconds ?? 0, locale) });
        }
        return fail(order ? t.failed : t.unknown);
      }
      case "loginRequired":
        // หน้าจอเปลี่ยนเป็นให้ Login แทน
        return undefined;
    }
  };

  return { notice, showResult, dismiss };
}
