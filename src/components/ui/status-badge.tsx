import clsx from "clsx";
import {
  Ban,
  CircleCheck,
  CircleX,
  Clock,
  CreditCard,
  Hourglass,
  RefreshCw,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import type { OrderStatus } from "@/lib/state-machine";

/** ใช้ร่วมกับ timeline เพื่อให้สีและ icon ตรงกัน */
export const statusLooks: Record<OrderStatus, { Icon: LucideIcon; className: string }> = {
  PENDING_PAYMENT: { Icon: Clock, className: "bg-status-pending-bg text-status-pending-fg" },
  PAID: { Icon: CreditCard, className: "bg-status-paid-bg text-status-paid-fg" },
  PROCESSING: { Icon: RefreshCw, className: "bg-status-processing-bg text-status-processing-fg" },
  COMPLETED: { Icon: CircleCheck, className: "bg-status-completed-bg text-status-completed-fg" },
  FAILED: { Icon: CircleX, className: "bg-status-failed-bg text-status-failed-fg" },
  EXPIRED: { Icon: Hourglass, className: "bg-status-expired-bg text-status-expired-fg" },
  CANCELLED: { Icon: Ban, className: "bg-status-cancelled-bg text-status-cancelled-fg" },
  REFUNDED: { Icon: Undo2, className: "bg-status-refunded-bg text-status-refunded-fg" },
};

/** มีทั้ง icon และข้อความ จึงไม่ต้องพึ่งสีในการบอกสถานะ */
export function StatusBadge({ status, label }: { status: OrderStatus; label: string }) {
  const { Icon, className } = statusLooks[status];
  return (
    <span
      className={clsx(
        "inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-small font-semibold whitespace-nowrap",
        className,
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      {label}
    </span>
  );
}
