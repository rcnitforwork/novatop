"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { useI18n } from "@/i18n/client";
import { stripLocale } from "@/i18n/routing";

type Section = "home" | "orders" | null;

function getSection(pathname: string): Section {
  const path = stripLocale(pathname);
  if (path === "/" || path.startsWith("/games/")) return "home";
  return path === "/orders" || path.startsWith("/orders/") ? "orders" : null;
}

interface NavLinksProps {
  readonly variant: "bar" | "list";
  readonly onNavigate?: () => void;
}

function Links({ variant, onNavigate, section }: NavLinksProps & { section: Section }) {
  const { locale, t } = useI18n();
  const items = [
    { id: "home", href: `/${locale}`, label: t.nav.home },
    { id: "orders", href: `/${locale}/orders`, label: t.nav.orders },
  ] as const;

  return items.map(({ id, href, label }) => (
    <Link
      key={id}
      href={href}
      // หน้า Orders ต้อง Login ก่อน การ prefetch ล่วงหน้าจึงเปล่าประโยชน์
      prefetch={id === "orders" ? false : undefined}
      onClick={onNavigate}
      aria-current={section === id ? "page" : undefined}
      className={clsx(
        variant === "bar" && "flex h-full items-center border-b-3 pt-0.75",
        variant === "bar" &&
          (section === id
            ? "border-brand-primary font-semibold text-primary"
            : "border-transparent text-secondary hover:text-primary"),
        variant === "list" && "flex h-12 items-center rounded-md px-3",
        variant === "list" &&
          (section === id
            ? "bg-brand-primary-subtle font-semibold text-brand-primary"
            : "hover:bg-subtle"),
      )}
    >
      {label}
    </Link>
  ));
}

function CurrentLinks(props: NavLinksProps) {
  return <Links {...props} section={getSection(usePathname())} />;
}

export function NavLinks(props: NavLinksProps) {
  return (
    <Suspense fallback={<Links {...props} section={null} />}>
      <CurrentLinks {...props} />
    </Suspense>
  );
}
