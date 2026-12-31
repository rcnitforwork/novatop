"use client";

import clsx from "clsx";
import { Check, CircleAlert } from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState, useSyncExternalStore } from "react";
import { buttonClass } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { formatBaht } from "@/i18n/format";
import { checkoutHref } from "@/lib/checkout-item";
import type { GamePackage } from "@/lib/game";
import { summaryColumnClass } from "./layout";

const PACKAGE_PARAM = "package";

function subscribeToHistory(onChange: () => void): () => void {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
}

/** แพ็กเกจที่เลือกอยู่ใน URL ด้วย จึงไม่หายเมื่อ refresh และหน้านี้ยัง prerender เป็น static ได้ */
function usePackageFromUrl(): string | null {
  return useSyncExternalStore(
    subscribeToHistory,
    () => new URLSearchParams(window.location.search).get(PACKAGE_PARAM),
    () => null,
  );
}

function savePackageToUrl(id: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set(PACKAGE_PARAM, id);
  window.history.replaceState(null, "", url);
}

interface PackagePurchaseProps {
  readonly slug: string;
  readonly gameName: string;
  readonly packages: readonly GamePackage[];
}

/** วางใน gameGridClass: แพ็กเกจอยู่คอลัมน์ซ้าย สรุปรายการอยู่คอลัมน์ขวา */
export function PackagePurchase({ slug, gameName, packages }: PackagePurchaseProps) {
  const { locale, t } = useI18n();
  const idPrefix = useId();
  const listRef = useRef<HTMLFieldSetElement>(null);
  const packageFromUrl = usePackageFromUrl();
  const [chosen, setChosen] = useState<string | null>(null);
  const [showError, setShowError] = useState(false);

  const selectedId = chosen ?? packageFromUrl;
  const selected = packages.find((item) => item.id === selectedId && !item.soldOut);
  const errorId = `${idPrefix}-error`;

  const choose = (id: string) => {
    setChosen(id);
    setShowError(false);
    savePackageToUrl(id);
  };

  const askToChoose = () => {
    setShowError(true);
    listRef.current?.querySelector<HTMLInputElement>("input:enabled")?.focus();
  };

  const checkoutButton = (className: string) =>
    selected ? (
      <Link
        href={checkoutHref(locale, slug, selected.id)}
        prefetch={false}
        className={buttonClass("primary", "md", className)}
      >
        {t.game.checkout}
      </Link>
    ) : (
      <button type="button" onClick={askToChoose} className={buttonClass("primary", "md", className)}>
        {t.game.checkout}
      </button>
    );

  return (
    <>
      <fieldset
        ref={listRef}
        aria-describedby={showError ? errorId : undefined}
        className="mt-10 min-w-0 pb-6 md:mt-0"
      >
        <legend className="text-h3 font-semibold">{t.game.choosePackage}</legend>
        {showError && (
          <p id={errorId} role="alert" className="mt-2 flex items-center gap-2 text-small font-medium text-status-failed-fg">
            <CircleAlert aria-hidden className="size-4" />
            {t.game.choosePackageFirst}
          </p>
        )}
        <div className="mt-3 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
          {packages.map((item) => {
            const isSelected = item.id === selected?.id;
            return (
              <label
                key={item.id}
                className={clsx(
                  "relative flex min-h-28 flex-col justify-between rounded-md border p-3.5 md:p-4",
                  "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring-focus",
                  item.soldOut && "cursor-not-allowed border-dashed border-default bg-subtle text-muted",
                  !item.soldOut && "cursor-pointer",
                  !item.soldOut &&
                    (isSelected
                      ? "border-brand-primary bg-brand-primary-subtle ring-1 ring-brand-primary"
                      : "border-strong bg-surface hover:border-focus"),
                )}
              >
                <span className="flex items-start justify-between gap-2 text-small font-semibold">
                  {item.name}
                  <input
                    type="radio"
                    name={`${idPrefix}-package`}
                    value={item.id}
                    checked={isSelected}
                    disabled={item.soldOut}
                    onChange={() => choose(item.id)}
                    className="absolute inset-0 cursor-[inherit] opacity-0"
                  />
                  {!item.soldOut && (
                    <span
                      aria-hidden
                      className={clsx(
                        "flex size-5 shrink-0 items-center justify-center rounded-full border",
                        isSelected ? "border-brand-primary bg-brand-primary text-inverse" : "border-strong",
                      )}
                    >
                      {isSelected && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                  )}
                </span>
                {item.soldOut && (
                  <span className="w-fit rounded-sm border border-strong bg-surface px-2 text-caption font-semibold text-primary">
                    {t.game.soldOut}
                  </span>
                )}
                <span className={clsx("price font-semibold", item.soldOut ? "text-body" : "text-h3")}>
                  {formatBaht(item.price, locale)}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <aside className={summaryColumnClass} aria-label={t.game.summary}>
        <div className="sticky top-6 rounded-lg border border-default bg-surface p-6">
          <h2 className="text-h3 font-semibold">{t.game.summary}</h2>
          <dl className="mt-4 space-y-4">
            <div className="flex items-baseline justify-between gap-6">
              <dt className="shrink-0 text-secondary">{t.game.game}</dt>
              <dd className="min-w-0 text-right font-semibold wrap-anywhere">{gameName}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-6">
              <dt className="shrink-0 text-secondary">{t.game.package}</dt>
              <dd className={clsx("text-right", selected ? "font-semibold" : "text-muted")}>
                {selected?.name ?? t.game.notSelected}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-4 border-t border-default pt-4">
              <dt className="shrink-0 font-semibold">{t.game.total}</dt>
              <dd className="price text-right text-h2 font-semibold">
                {selected ? formatBaht(selected.price, locale) : "–"}
              </dd>
            </div>
          </dl>
          {checkoutButton("mt-4 w-full")}
          <p className="mt-3 text-small text-secondary">{t.game.nextStep}</p>
        </div>
      </aside>

      <div className="sticky bottom-0 -mx-4 flex items-center justify-between gap-4 border-t border-default bg-surface px-4 py-3 shadow-[0_-4px_16px_rgb(0_0_0/0.08)] md:hidden">
        <p className="min-w-0">
          <span className="block truncate text-caption text-secondary">
            {selected?.name ?? t.game.notSelected}
          </span>
          <span className="price block text-h3 leading-normal font-semibold">
            {selected ? formatBaht(selected.price, locale) : "–"}
          </span>
        </p>
        {checkoutButton("shrink-0 px-5!")}
      </div>
    </>
  );
}
