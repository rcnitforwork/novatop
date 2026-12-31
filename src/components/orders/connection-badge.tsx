"use client";

import clsx from "clsx";
import { LoaderCircle } from "lucide-react";
import type { StreamState } from "@/lib/order-stream";
import { useOrdersText } from "./orders-text";

/**
 * ไม่เป็น live region เพราะ server ตัดการเชื่อมต่อทุก ~56 วินาทีเป็นปกติ
 * ถ้าประกาศทุกครั้ง Screen Reader จะถูกขัดตลอดเวลา แต่ยังอ่านเจอได้เมื่อเลื่อนมาถึง
 */
export function ConnectionBadge({ state }: { state: StreamState }) {
  const { connection } = useOrdersText().orders;
  const live = state === "live";
  return (
    <p
      className={clsx(
        "inline-flex w-fit items-center gap-2 rounded-full px-3 py-0.5 text-small font-semibold whitespace-nowrap print:hidden",
        live ? "bg-status-completed-bg text-status-completed-fg" : "bg-status-pending-bg text-status-pending-fg",
      )}
    >
      {live ? (
        <span aria-hidden className="size-2 rounded-full bg-current" />
      ) : (
        <LoaderCircle aria-hidden className="size-4 animate-spin" />
      )}
      {connection[state]}
    </p>
  );
}
