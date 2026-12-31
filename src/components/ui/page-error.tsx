"use client";

import { useRouter } from "next/navigation";
import type { PageError as PageErrorInfo } from "@/server/services/page-data";
import { ErrorState } from "./error-state";

/** error ของข้อมูลที่ render จาก server การลองอีกครั้งคือให้ server render ใหม่ */
export function PageError({ error }: { error: PageErrorInfo }) {
  const router = useRouter();
  return <ErrorState {...error} onRetry={() => router.refresh()} />;
}
