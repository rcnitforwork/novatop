"use client";

import { LogIn } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { buttonClass } from "@/components/ui/button";
import { StateCard } from "@/components/ui/state-card";
import { useI18n } from "@/i18n/client";
import { loginHref } from "@/lib/safe-redirect";
import { useOrdersText } from "./orders-text";

/** session หมดอายุระหว่างเปิดหน้าอยู่ Login แล้วกลับมาหน้าเดิมพร้อมตัวกรองเดิม */
export function LoginRequired() {
  const { t } = useI18n();
  const { orders } = useOrdersText();
  const pathname = usePathname();
  const query = useSearchParams().toString();
  return (
    <div role="alert" className="mt-6 md:mt-10">
      <StateCard Icon={LogIn} tone="warning" title={orders.loginTitle} body={orders.loginBody}>
        <Link href={loginHref(query ? `${pathname}?${query}` : pathname)} prefetch={false} className={buttonClass("primary")}>
          {t.nav.login}
        </Link>
      </StateCard>
    </div>
  );
}
