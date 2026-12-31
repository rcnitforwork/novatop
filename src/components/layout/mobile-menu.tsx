"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { useI18n } from "@/i18n/client";
import type { HeaderUser } from "./account-menu";
import { LanguageSwitch } from "./language-switch";
import { Logo } from "./logo";
import { NavLinks } from "./nav-links";
import { ThemeButtons } from "./theme-options";

const iconButtonClass =
  "-mr-2.5 flex size-11 cursor-pointer items-center justify-center rounded-md hover:bg-subtle";

export function MobileMenu({ user }: { user: HeaderUser | null }) {
  const { locale, t } = useI18n();
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const close = () => setOpen(false);

  return (
    <div className="md:hidden">
      <button
        type="button"
        aria-label={t.nav.openMenu}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={iconButtonClass}
      >
        <Menu aria-hidden className="size-6" />
      </button>
      <ModalDialog
        open={open}
        onClose={close}
        labelledBy={titleId}
        className="h-dvh max-h-none w-screen max-w-none"
      >
        <div className="flex min-h-full flex-col">
          <h2 id={titleId} className="sr-only">
            {t.nav.main}
          </h2>
          <div className="flex h-16 items-center justify-between border-b border-default px-4">
            <Logo />
            <button type="button" aria-label={t.nav.closeMenu} onClick={close} className={iconButtonClass}>
              <X aria-hidden className="size-6" />
            </button>
          </div>
          <div className="flex flex-1 flex-col gap-6 p-4">
            <nav aria-label={t.nav.main} className="flex flex-col gap-1">
              <NavLinks variant="list" onNavigate={close} />
            </nav>
            <div>
              <p className="mb-2 text-small font-medium text-secondary">{t.language.label}</p>
              <LanguageSwitch />
            </div>
            <div>
              <p className="mb-2 text-small font-medium text-secondary">{t.theme.label}</p>
              <ThemeButtons />
            </div>
            {!user && (
              <Link
                href={`/${locale}/login`}
                prefetch={false}
                onClick={close}
                className={buttonClass("primary", "md", "mt-auto")}
              >
                {t.nav.login}
              </Link>
            )}
          </div>
        </div>
      </ModalDialog>
    </div>
  );
}
