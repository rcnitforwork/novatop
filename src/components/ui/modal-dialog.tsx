"use client";

import clsx from "clsx";
import { useEffect, useRef, type ReactNode, type RefObject } from "react";

interface ModalDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly labelledBy: string;
  readonly className?: string;
  /** กำลังทำงานที่หยุดกลางคันไม่ได้ จึงยังปิดไม่ได้ */
  readonly busy?: boolean;
  /** ปุ่มที่ปลอดภัยที่สุด ถ้าไม่ระบุ เบราว์เซอร์จะเลือกตัวแรกที่รับ focus ได้ */
  readonly initialFocus?: RefObject<HTMLElement | null>;
  readonly children: ReactNode;
}

/** ใช้ <dialog> ของเบราว์เซอร์ ซึ่งกัก focus, ปิดด้วย Esc และคืน focus ให้ปุ่มเดิมอยู่แล้ว */
export function ModalDialog(props: ModalDialogProps) {
  const { open, onClose, labelledBy, className, busy = false, initialFocus, children } = props;
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!open || !dialog) return;
    dialog.showModal();
    initialFocus?.current?.focus();
    // รันตอนปิด และตอนที่ Next ซ่อนหน้านี้ไว้เมื่อเปลี่ยนหน้า
    return () => dialog.close();
  }, [open, initialFocus]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault();
      }}
      onClick={(event) => {
        // คลิกที่พื้นหลังมี target เป็นตัว dialog เอง
        if (event.target === event.currentTarget && !busy) onClose();
      }}
      className={clsx("bg-surface text-primary backdrop:bg-black/60", className)}
    >
      {open && children}
    </dialog>
  );
}
