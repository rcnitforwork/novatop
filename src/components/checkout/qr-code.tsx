"use client";

import { encode } from "uqr";

/** โหลดเมื่อถึงหน้าจ่ายเงินเท่านั้น พื้นขาวตัวดำทั้งสองธีม เพราะแอปสแกนบางตัวอ่านสีกลับไม่ได้ */
export default function QrCode({ value, label }: { value: string; label: string }) {
  // ขอบว่าง 4 ช่องตามมาตรฐาน QR
  const { data, size } = encode(value, { ecc: "M", border: 4 });
  const path = data
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="size-56 rounded-md bg-white"
    >
      <path d={path} fill="#000" />
    </svg>
  );
}
