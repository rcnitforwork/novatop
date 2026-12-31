"use client";

import clsx from "clsx";
import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes } from "react";
import { buttonClass } from "./button";

interface SubmitButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "disabled"> {
  readonly pending: boolean;
  readonly pendingLabel: string;
  /** กดไม่ได้ชั่วคราว เช่น รอตาม Retry-After */
  readonly locked?: boolean;
  readonly variant?: "primary" | "secondary";
}

/**
 * ระหว่างรอใช้ aria-disabled แทน disabled เพราะปุ่มที่ disabled จะทำให้ focus หลุดไปที่ body
 * การกันกดซ้ำจริงต้องอยู่ใน handler เพราะ form ยัง submit ด้วย Enter ได้
 */
export function SubmitButton({
  pending,
  pendingLabel,
  locked = false,
  variant = "primary",
  type = "submit",
  className,
  children,
  onClick,
  ...props
}: SubmitButtonProps) {
  const inactive = pending || locked;
  return (
    <button
      {...props}
      type={type}
      aria-disabled={inactive || undefined}
      onClick={(event) => {
        if (inactive) event.preventDefault();
        else onClick?.(event);
      }}
      className={buttonClass(variant, "md", clsx("aria-disabled:cursor-wait", locked && !pending && "opacity-60", className))}
    >
      {pending && <LoaderCircle aria-hidden className="size-5 shrink-0 animate-spin" />}
      {pending ? pendingLabel : children}
    </button>
  );
}
