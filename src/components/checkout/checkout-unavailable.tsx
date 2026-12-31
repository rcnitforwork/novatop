"use client";

import { PackageX, ShoppingCart } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { StateCard } from "@/components/ui/state-card";
import { useI18n } from "@/i18n/client";
import { gamePackageHref } from "@/lib/checkout-item";
import { useCheckoutText } from "./checkout-text";

/** ไม่มี gameSlug คือ URL ไม่มีหรือผิด จึงให้เลือกเกมใหม่ */
export function CheckoutUnavailable({ gameSlug }: { gameSlug?: string }) {
  const { locale } = useI18n();
  const { checkout: t } = useCheckoutText();
  return (
    <div className="mt-6 md:mt-10">
      {gameSlug === undefined ? (
        <StateCard Icon={ShoppingCart} tone="neutral" title={t.missingTitle} body={t.missingBody}>
          <Link href={`/${locale}`} className={buttonClass("primary")}>
            {t.chooseGame}
          </Link>
        </StateCard>
      ) : (
        <StateCard Icon={PackageX} tone="warning" title={t.soldOutTitle} body={t.soldOutBody}>
          <Link href={gamePackageHref(locale, gameSlug)} className={buttonClass("primary")}>
            {t.choosePackage}
          </Link>
        </StateCard>
      )}
    </div>
  );
}
