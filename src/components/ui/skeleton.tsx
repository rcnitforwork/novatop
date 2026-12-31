import clsx from "clsx";

/** animate-pulse หยุดเองเมื่อผู้ใช้ตั้ง prefers-reduced-motion (ดู globals.css) */
export function Skeleton({ className }: { className: string }) {
  return <span aria-hidden className={clsx("block animate-pulse rounded-sm bg-subtle", className)} />;
}
