"use client";

import clsx from "clsx";
import { CircleCheck, CircleX, X } from "lucide-react";
import { useEffect } from "react";
import { useI18n } from "@/i18n/client";

export interface NoticeContent {
  readonly tone: "success" | "error";
  readonly message: string;
}

const HIDE_SUCCESS_AFTER_MS = 6_000;

interface NoticeProps {
  readonly notice: NoticeContent | null;
  readonly onDismiss: () => void;
}

/** ผลของคำสั่งที่กดไปแล้ว ข้อผิดพลาดค้างไว้จนกว่าจะปิดเอง */
export function Notice({ notice, onDismiss }: NoticeProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (notice?.tone !== "success") return;
    const timer = setTimeout(onDismiss, HIDE_SUCCESS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [notice, onDismiss]);

  const Icon = notice?.tone === "success" ? CircleCheck : CircleX;
  return (
    // กล่องต้องอยู่ใน DOM ตลอด Screen Reader จึงอ่านข้อความที่เพิ่มเข้ามา
    <div role="status" className="fixed inset-x-4 bottom-20 z-40 md:left-auto md:w-100 print:hidden">
      {notice && (
        <div
          className={clsx(
            "flex items-start gap-2.5 rounded-md p-3 text-small font-medium shadow-lg",
            notice.tone === "success"
              ? "bg-status-completed-bg text-status-completed-fg"
              : "bg-status-failed-bg text-status-failed-fg",
          )}
        >
          <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
          <p className="min-w-0 flex-1 wrap-anywhere">{notice.message}</p>
          <button
            type="button"
            aria-label={t.common.close}
            onClick={onDismiss}
            className="flex size-6 shrink-0 cursor-pointer items-center justify-center rounded-sm"
          >
            <X aria-hidden className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
}
