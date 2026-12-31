"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense } from "react";
import { useI18n } from "@/i18n/client";
import { locales } from "@/i18n/config";
import { localizePath } from "@/i18n/routing";
import { NEXT_PARAM, parseInternalPath } from "@/lib/safe-redirect";

function LanguageLinks({ pathname }: { pathname: string }) {
  const { locale: current, t } = useI18n();
  const router = useRouter();

  return (
    <div
      role="group"
      aria-label={t.language.label}
      className="inline-flex h-11 w-fit rounded-md border border-default bg-subtle p-0.75"
    >
      {locales.map((locale) => {
        const href = localizePath(pathname, locale);
        return (
          <Link
            key={locale}
            href={href}
            hrefLang={locale}
            lang={locale}
            prefetch={false}
            aria-current={locale === current ? "true" : undefined}
            onNavigate={(event) => {
              // คงคำค้นหาและตัวกรองไว้ อ่านตอนกดเพื่อให้ Header ยัง prerender ได้
              if (!window.location.search) return;
              event.preventDefault();
              const params = new URLSearchParams(window.location.search);
              // หน้า Login เก็บหน้าเดิมไว้ใน next ต้องเปลี่ยนภาษาของหน้านั้นด้วย
              const next = parseInternalPath(params.get(NEXT_PARAM));
              if (next) params.set(NEXT_PARAM, localizePath(next, locale));
              router.push(`${href}?${params}`);
            }}
            className={clsx(
              "flex w-10 items-center justify-center rounded-sm text-small font-semibold",
              locale === current ? "bg-surface text-primary shadow-sm" : "text-secondary hover:text-primary",
            )}
          >
            {locale.toUpperCase()}
            <span className="sr-only"> {t.language[locale]}</span>
          </Link>
        );
      })}
    </div>
  );
}

function CurrentPageLanguageLinks() {
  return <LanguageLinks pathname={usePathname()} />;
}

export function LanguageSwitch() {
  return (
    <Suspense fallback={<LanguageLinks pathname="/" />}>
      <CurrentPageLanguageLinks />
    </Suspense>
  );
}
