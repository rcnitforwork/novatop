"use client";

import clsx from "clsx";
import { Check, Copy, X } from "lucide-react";
import { useEffect, useState } from "react";

interface CopyButtonProps {
  readonly value: string;
  /** ต้องบอกว่าคัดลอกอะไร เพราะในตารางมีหลายปุ่ม */
  readonly label: string;
  readonly copied: string;
  readonly failed: string;
  readonly className?: string;
}

const RESET_AFTER_MS = 3_000;

export function CopyButton({ value, label, copied, failed, className }: CopyButtonProps) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);

  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), RESET_AFTER_MS);
    return () => clearTimeout(timer);
  }, [result]);

  const copy = async () => {
    setResult(null);
    try {
      await navigator.clipboard.writeText(value);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  };
  const Icon = result === "copied" ? Check : result === "failed" ? X : Copy;

  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={copy}
        className={clsx(
          "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md hover:bg-subtle print:hidden",
          result === "failed" ? "text-status-failed-fg" : "text-brand-primary",
          className,
        )}
      >
        <Icon aria-hidden className="size-4.5" />
      </button>
      <span role="status" className="sr-only">
        {result === "copied" ? copied : result === "failed" ? failed : ""}
      </span>
    </>
  );
}
