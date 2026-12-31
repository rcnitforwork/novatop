"use client";

import clsx from "clsx";
import { useState, type Ref } from "react";

export const OTP_LENGTH = 6;

interface OtpInputProps {
  readonly ref: Ref<HTMLInputElement>;
  readonly id: string;
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly invalid: boolean;
  readonly describedBy: string;
}

/**
 * เป็น input จริงช่องเดียววางทับกล่อง 6 ช่อง การวางรหัส, autofill จาก SMS และ Screen Reader จึงทำงานตามปกติ
 */
export function OtpInput({ ref, id, value, onChange, invalid, describedBy }: OtpInputProps) {
  const [focused, setFocused] = useState(false);
  const activeIndex = Math.min(value.length, OTP_LENGTH - 1);

  return (
    <div className="relative mt-1">
      <div aria-hidden className="grid grid-cols-6 gap-2">
        {Array.from({ length: OTP_LENGTH }, (_, index) => (
          <span
            key={index}
            className={clsx(
              "price flex h-14 items-center justify-center rounded-md border bg-surface text-h2",
              invalid ? "border-status-failed-fg" : "border-strong",
              focused && index === activeIndex && "outline-2 outline-offset-2 outline-ring-focus",
            )}
          >
            {value[index]}
          </span>
        ))}
      </div>
      <input
        ref={ref}
        id={id}
        name="otp"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={value}
        // ไม่ใช้ maxLength เพราะจะตัด "123 456" ที่วางมาก่อนเอาช่องว่างออก
        onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, OTP_LENGTH))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className="absolute inset-0 size-full cursor-text bg-transparent text-transparent caret-transparent outline-none selection:bg-transparent"
      />
    </div>
  );
}
