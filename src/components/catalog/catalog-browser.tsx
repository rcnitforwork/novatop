"use client";

import clsx from "clsx";
import { ChevronDown, SlidersHorizontal, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useOptimistic, useState, useTransition, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { useI18n } from "@/i18n/client";
import { fillTemplate } from "@/i18n/format";
import { catalogHref, gameSorts, toggle, type CatalogFilters } from "@/lib/catalog-query";
import { categories, platforms } from "@/lib/game";
import { FilterChips } from "./filter-chips";
import { SearchBox } from "./search-box";

interface CatalogBrowserProps {
  /** ค่าจาก URL ซึ่งเป็นแหล่งข้อมูลเดียวของตัวกรอง */
  readonly filters: CatalogFilters;
  /** รายการเกมที่ render จาก server */
  readonly children: ReactNode;
}

export function CatalogBrowser({ filters, children }: CatalogBrowserProps) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  // ปุ่มเปลี่ยนทันทีที่กด ไม่ต้องรอ server และกดหลายปุ่มติดกันได้โดยค่าไม่หาย
  const [current, setCurrent] = useOptimistic(filters);
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetTitleId = useId();

  const apply = (change: Partial<CatalogFilters>, mode: "push" | "replace" = "push") => {
    const next = { ...current, ...change };
    startTransition(() => {
      setCurrent(next);
      router[mode](catalogHref(locale, next), { scroll: false });
    });
  };
  const clear = () => apply({ q: "", platform: [], category: [] });

  const chipGroups = (className: string) => (
    <>
      <FilterChips
        label={t.catalog.platform}
        options={platforms}
        names={t.platform}
        selected={current.platform}
        onToggle={(item) => apply({ platform: toggle(current.platform, item, platforms) })}
        className={className}
      />
      <FilterChips
        label={t.catalog.category}
        options={categories}
        names={t.category}
        selected={current.category}
        onToggle={(item) => apply({ category: toggle(current.category, item, categories) })}
        className={className}
      />
    </>
  );

  const filterCount = current.platform.length + current.category.length;
  const active = [
    ...(current.q ? [{ name: `“${current.q}”`, change: { q: "" } }] : []),
    ...current.platform.map((item) => ({
      name: t.platform[item],
      change: { platform: toggle(current.platform, item, platforms) },
    })),
    ...current.category.map((item) => ({
      name: t.category[item],
      change: { category: toggle(current.category, item, categories) },
    })),
  ];

  return (
    <>
      <div className="flex flex-col gap-3 md:gap-4">
        <div className="flex flex-col gap-3 md:flex-row md:gap-4">
          <SearchBox
            value={current.q}
            onSearch={(q, continued) => apply({ q }, continued ? "replace" : "push")}
          />
          <div className="flex gap-2">
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={() => setSheetOpen(true)}
              className={buttonClass("secondary", "md", "px-3.5! whitespace-nowrap md:hidden")}
            >
              <SlidersHorizontal aria-hidden className="size-5" />
              {t.catalog.filters}
              {filterCount > 0 && ` (${filterCount})`}
            </button>
            <label className="relative flex h-12 min-w-0 flex-1 items-center rounded-md border border-strong bg-surface pl-3.5 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring-focus hover:border-focus md:w-55 md:flex-none">
              <span className="whitespace-nowrap text-secondary">{t.catalog.sortBy}</span>
              <select
                value={current.sort}
                onChange={(event) => {
                  const sort = gameSorts.find((item) => item === event.target.value);
                  if (sort) apply({ sort });
                }}
                className="h-full min-w-0 flex-1 cursor-pointer appearance-none bg-transparent pl-1.5 pr-10 outline-none *:bg-surface-elevated"
              >
                {gameSorts.map((sort) => (
                  <option key={sort} value={sort}>
                    {t.catalog.sort[sort]}
                  </option>
                ))}
              </select>
              <ChevronDown aria-hidden className="pointer-events-none absolute right-3.5 size-5" />
            </label>
          </div>
        </div>
        <div className="hidden flex-wrap gap-x-10 gap-y-3 md:flex">
          {chipGroups("flex items-center gap-3")}
        </div>
        {active.length > 0 && (
          <div role="group" aria-label={t.catalog.activeFilters} className="flex flex-wrap items-center gap-2 md:mt-1">
            {active.map(({ name, change }) => (
              <button
                key={name}
                type="button"
                aria-label={fillTemplate(t.catalog.removeFilter, { name })}
                onClick={() => apply(change)}
                className="flex min-h-8 max-w-full cursor-pointer items-center gap-1.5 rounded-full bg-brand-primary-subtle px-3 text-small font-medium text-brand-primary"
              >
                <span className="truncate">{name}</span>
                <X aria-hidden className="size-4 shrink-0" />
              </button>
            ))}
            <button
              type="button"
              onClick={clear}
              className="min-h-8 cursor-pointer px-2 text-small font-medium text-brand-primary underline underline-offset-4"
            >
              {t.catalog.clearFilters}
            </button>
          </div>
        )}
      </div>

      <div
        aria-busy={isPending}
        className={clsx("mt-6 transition-opacity md:mt-8", isPending && "opacity-60")}
      >
        {children}
      </div>

      <ModalDialog
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        labelledBy={sheetTitleId}
        className="mt-auto w-screen max-w-none rounded-t-xl md:hidden"
      >
        <div className="flex flex-col gap-6 p-4">
          <div className="flex items-center justify-between">
            <h2 id={sheetTitleId} className="text-h3 font-semibold">
              {t.catalog.filters}
            </h2>
            <button
              type="button"
              aria-label={t.common.close}
              onClick={() => setSheetOpen(false)}
              className="flex size-11 cursor-pointer items-center justify-center rounded-md hover:bg-subtle"
            >
              <X aria-hidden className="size-6" />
            </button>
          </div>
          {chipGroups("flex flex-col gap-2")}
          <div className="grid grid-cols-2 gap-3 pb-2">
            <button
              type="button"
              onClick={() => apply({ platform: [], category: [] })}
              className={buttonClass("secondary", "md", "px-2!")}
            >
              {t.catalog.clearFilters}
            </button>
            <button
              type="button"
              onClick={() => setSheetOpen(false)}
              className={buttonClass("primary", "md", "px-2!")}
            >
              {t.catalog.viewResults}
            </button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
