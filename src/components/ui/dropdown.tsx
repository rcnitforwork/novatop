"use client";

import clsx from "clsx";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";

interface DropdownProps {
  /** ชื่อปุ่มสำหรับ Screen Reader ไม่ต้องใส่ถ้า trigger มีข้อความที่สื่อความหมายครบแล้ว */
  readonly label?: string;
  readonly trigger: ReactNode;
  readonly triggerClassName: string;
  readonly children: (close: () => void) => ReactNode;
}

/** ปุ่มที่เปิดกล่องตัวเลือก ปิดได้ด้วย Esc, คลิกข้างนอก หรือ Tab ออกไป */
export function Dropdown({ label, trigger, triggerClassName, children }: DropdownProps) {
  const [open, setOpen] = useState(false);
  const buttonId = useId();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);

  const close = () => {
    setOpen(false);
    document.getElementById(buttonId)?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, [open]);

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === "Escape" && open) close();
      }}
      onBlur={(event) => {
        // relatedTarget เป็น null เมื่อคลิกจุดที่รับ focus ไม่ได้ ซึ่ง pointerdown จัดการแล้ว
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        id={buttonId}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open && (
        <div
          id={panelId}
          className={clsx(
            "absolute right-0 top-full z-50 mt-2 min-w-50 rounded-md border border-default",
            "bg-surface-elevated p-2 shadow-lg",
          )}
        >
          {children(close)}
        </div>
      )}
    </div>
  );
}

export const dropdownItemClass =
  "flex h-11 w-full cursor-pointer items-center gap-3 rounded-sm px-3 text-left text-body hover:bg-subtle";
