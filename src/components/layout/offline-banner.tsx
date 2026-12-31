"use client";

import { WifiOff } from "lucide-react";
import { useI18n } from "@/i18n/client";
import { useOnline } from "@/components/ui/use-online";

export function OfflineBanner() {
  const { t } = useI18n();
  const online = useOnline();

  return (
    // กล่องต้องอยู่ในหน้าตั้งแต่แรก Screen Reader จึงจะอ่านข้อความที่เพิ่มเข้ามา
    <div role="status" aria-live="polite" className="print:hidden">
      {!online && (
        <p className="flex min-h-12 items-center justify-center gap-2 bg-status-pending-bg px-4 text-small font-medium text-status-pending-fg">
          <WifiOff aria-hidden className="size-5" />
          {t.error.offlineBanner}
        </p>
      )}
    </div>
  );
}
