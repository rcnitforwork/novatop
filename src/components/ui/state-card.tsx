import clsx from "clsx";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

const tones = {
  neutral: "bg-status-cancelled-bg text-status-cancelled-fg",
  warning: "bg-status-pending-bg text-status-pending-fg",
  danger: "bg-status-failed-bg text-status-failed-fg",
};

interface StateCardProps {
  readonly Icon: LucideIcon;
  readonly tone: keyof typeof tones;
  readonly title: string;
  readonly body: string;
  /** รหัสสำหรับแจ้งปัญหา เช่น "500 INTERNAL_SERVER_ERROR" */
  readonly code?: string;
  /** h1 เมื่อการ์ดนี้เป็นเนื้อหาทั้งหน้า */
  readonly heading?: "h1" | "h2";
  readonly children: ReactNode;
}

/** การ์ดกลางหน้าสำหรับสถานะว่าง, ผิดพลาด และไม่พบหน้า */
export function StateCard({
  Icon,
  tone,
  title,
  body,
  code,
  heading: Heading = "h2",
  children,
}: StateCardProps) {
  return (
    <div className="mx-auto flex w-full max-w-130 flex-col items-center rounded-xl border border-default bg-surface px-5 py-8 text-center md:p-12">
      <span className={clsx("flex size-18 items-center justify-center rounded-full", tones[tone])}>
        <Icon aria-hidden className="size-8" />
      </span>
      <Heading className="mt-4 text-h3 font-semibold md:text-h2">{title}</Heading>
      <p className="mt-3 text-secondary">{body}</p>
      <div className="mt-6 flex w-full justify-center *:w-full *:md:w-55">{children}</div>
      {code && <p className="mt-4 font-mono text-caption text-muted">{code}</p>}
    </div>
  );
}
