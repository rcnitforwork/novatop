import { CircleX } from "lucide-react";
import type { ReactNode } from "react";

/** ข้อความใต้ช่องกรอก ต้องผูกกับ input ด้วย aria-describedby ผ่าน `id` */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1 flex items-start gap-1.5 text-small text-status-failed-fg">
      <CircleX aria-hidden className="mt-1 size-4 shrink-0" />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </p>
  );
}

export const inputClass =
  "h-12 w-full rounded-md border border-strong bg-surface px-3 placeholder:text-muted hover:border-focus aria-invalid:border-status-failed-fg";
