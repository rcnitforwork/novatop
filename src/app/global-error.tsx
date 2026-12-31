"use client";

import "./globals.css";

interface GlobalErrorProps {
  readonly retry: () => void;
}

/** ใช้เมื่อ layout เองพัง จึงไม่มีทั้งภาษาและธีม และแสดงสองภาษาพร้อมกัน */
export default function GlobalError({ retry }: GlobalErrorProps) {
  return (
    <html lang="th">
      <body className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <title>NovaTop</title>
        <h1 className="text-h2 font-semibold">ระบบขัดข้องชั่วคราว</h1>
        <p className="text-secondary">
          รอสักครู่แล้วลองอีกครั้ง
          <br />
          <span lang="en">Something went wrong. Wait a moment, then try again.</span>
        </p>
        <button
          type="button"
          onClick={() => retry()}
          className="h-12 cursor-pointer rounded-md bg-brand-primary px-6 font-semibold text-inverse"
        >
          ลองอีกครั้ง / <span lang="en">Try again</span>
        </button>
      </body>
    </html>
  );
}
