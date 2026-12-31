"use client";

import clsx from "clsx";
import { ChevronDown, LogOut, ShoppingBag } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { clearAllDrafts } from "@/components/checkout/checkout-storage";
import { buttonClass } from "@/components/ui/button";
import { Dropdown, dropdownItemClass } from "@/components/ui/dropdown";
import { useI18n } from "@/i18n/client";

export interface HeaderUser {
  /** ส่วนหน้า @ ของอีเมล */
  readonly name: string;
}

function LoggedInMenu({ user }: { user: HeaderUser }) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [status, setStatus] = useState<"idle" | "pending" | "failed">("idle");

  const logout = async (close: () => void) => {
    setStatus("pending");
    const ok = await fetch("/api/auth/logout", { method: "POST" })
      .then((response) => response.ok)
      .catch(() => false);
    setStatus(ok ? "idle" : "failed");
    if (!ok) return;
    // Player ID ที่กรอกค้างไว้ต้องไม่เหลือให้คนถัดไปที่ใช้เครื่องนี้
    clearAllDrafts();
    close();
    router.refresh();
  };

  return (
    <Dropdown
      triggerClassName="flex h-11 cursor-pointer items-center gap-2 rounded-md px-2 text-small font-semibold hover:bg-subtle"
      trigger={
        <>
          <span
            aria-hidden
            className="flex size-8 items-center justify-center rounded-full bg-brand-primary-subtle text-brand-primary"
          >
            {user.name.charAt(0).toUpperCase()}
          </span>
          <span className="sr-only">{t.nav.account}: </span>
          <span className="max-md:sr-only md:max-w-32 md:truncate">{user.name}</span>
          <ChevronDown aria-hidden className="hidden size-4 md:block" />
        </>
      }
    >
      {(close) => (
        <>
          <Link
            href={`/${locale}/orders`}
            prefetch={false}
            onClick={close}
            className={dropdownItemClass}
          >
            <ShoppingBag aria-hidden className="size-5" />
            {t.nav.orders}
          </Link>
          <button
            type="button"
            disabled={status === "pending"}
            onClick={() => logout(close)}
            className={clsx(dropdownItemClass, "disabled:cursor-wait disabled:text-muted")}
          >
            <LogOut aria-hidden className="size-5" />
            {t.nav.logout}
          </button>
          {status === "failed" && (
            <p role="alert" className="px-3 py-2 text-small text-status-failed-fg">
              {t.nav.logoutFailed}
            </p>
          )}
        </>
      )}
    </Dropdown>
  );
}

export function AccountMenu({ user }: { user: HeaderUser | null }) {
  const { locale, t } = useI18n();
  if (user) return <LoggedInMenu user={user} />;

  const href = `/${locale}/login`;
  return (
    <>
      <Link href={href} prefetch={false} className={buttonClass("primary", "sm", "max-md:hidden")}>
        {t.nav.login}
      </Link>
      <Link href={href} prefetch={false} className={buttonClass("ghost", "sm", "px-2! md:hidden")}>
        {t.nav.login}
      </Link>
    </>
  );
}
