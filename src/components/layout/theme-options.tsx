"use client";

import clsx from "clsx";
import { Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Dropdown, dropdownItemClass } from "@/components/ui/dropdown";
import { useI18n } from "@/i18n/client";

const themes = [
  { id: "light", Icon: Sun },
  { id: "dark", Icon: Moon },
  { id: "system", Icon: Monitor },
] as const;

/** เมนูธีมบน Desktop ไอคอนสลับด้วย CSS เพราะ server ยังไม่รู้ธีมของผู้ใช้ */
export function ThemeMenu() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();

  return (
    <Dropdown
      label={t.theme.label}
      triggerClassName="flex h-11 cursor-pointer items-center gap-1 rounded-md border border-default px-2.5 text-secondary hover:bg-subtle"
      trigger={
        <>
          <Sun aria-hidden className="size-5 dark:hidden" />
          <Moon aria-hidden className="hidden size-5 dark:block" />
          <ChevronDown aria-hidden className="size-3.5" />
        </>
      }
    >
      {(close) =>
        themes.map(({ id, Icon }) => (
          <button
            key={id}
            type="button"
            aria-pressed={theme === id}
            onClick={() => {
              setTheme(id);
              close();
            }}
            className={clsx(
              dropdownItemClass,
              theme === id && "bg-brand-primary-subtle font-semibold text-brand-primary",
            )}
          >
            <Icon aria-hidden className="size-5" />
            {t.theme[id]}
            {theme === id && <Check aria-hidden className="ml-auto size-4.5" />}
          </button>
        ))
      }
    </Dropdown>
  );
}

/** ปุ่มธีมในเมนูมือถือ render หลังเปิดเมนูเท่านั้น จึงรู้ธีมของผู้ใช้แล้ว */
export function ThemeButtons() {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();

  return (
    <div role="group" aria-label={t.theme.label} className="grid grid-cols-3 gap-2">
      {themes.map(({ id, Icon }) => (
        <button
          key={id}
          type="button"
          aria-pressed={theme === id}
          onClick={() => setTheme(id)}
          className={clsx(
            "flex h-12 cursor-pointer items-center justify-center gap-2 rounded-md border text-small font-semibold",
            theme === id
              ? "border-brand-primary bg-brand-primary-subtle text-brand-primary"
              : "border-strong hover:bg-subtle",
          )}
        >
          <Icon aria-hidden className="size-4.5" />
          {t.theme[id]}
        </button>
      ))}
    </div>
  );
}
