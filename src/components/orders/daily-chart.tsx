"use client";

import clsx from "clsx";
import { useState, type KeyboardEvent, type PointerEvent } from "react";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatBaht, formatDate, formatNumber } from "@/i18n/format";
import { moneyTicks, type DailyTopup } from "@/lib/order-stats";
import { useOrdersText } from "./orders-text";

/** ป้ายวันที่ใต้แกน ห่างกันพอให้ไม่ทับกันบนจอ 320px */
const LABEL_EVERY = 7;

/** วาดด้วย HTML เพราะเป็นแท่งล้วน จึงยืดตามจอได้โดยตัวอักษรไม่ถูกย่อ และไม่ต้องโหลด library */
export function DailyChart({ days }: { days: readonly DailyTopup[] }) {
  const { locale } = useI18n();
  const { stats: t } = useOrdersText().orders;
  const [active, setActive] = useState<number | null>(null);
  const [byKeyboard, setByKeyboard] = useState(false);

  const best = days.reduce((top, day) => (day.total > top.total ? day : top), days[0]);
  const ticks = moneyTicks(best.total);
  const top = ticks[ticks.length - 1];
  const describe = ({ date, total, count }: DailyTopup) =>
    `${formatDate(date)} ${formatBaht(total, locale)} ${fillTemplate(t.orderCount, { count: formatNumber(count, locale) })}`;

  const point = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * days.length);
    setByKeyboard(false);
    setActive(Math.min(days.length - 1, Math.max(0, index)));
  };
  const move = (event: KeyboardEvent) => {
    const last = days.length - 1;
    const current = active ?? last;
    const next = { ArrowLeft: Math.max(0, current - 1), ArrowRight: Math.min(last, current + 1), Home: 0, End: last }[event.key];
    if (event.key === "Escape") setActive(null);
    if (next === undefined) return;
    event.preventDefault();
    setByKeyboard(true);
    setActive(next);
  };
  const day = active === null ? null : days[active];

  return (
    <>
      <div className="mt-4 flex text-caption text-secondary">
        <div aria-hidden className="relative mr-2 h-52 w-16 shrink-0 tabular-nums">
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(tick / top) * 100}%` }}>
              {`฿${formatNumber(tick / 100, locale)}`}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div
            role="group"
            aria-roledescription={t.chart}
            aria-label={`${fillTemplate(t.chartSummary, {
              date: formatDate(best.date),
              total: formatBaht(best.total, locale),
            })} ${t.chartKeys}`}
            tabIndex={0}
            onKeyDown={move}
            onFocus={(event) => {
              if (!event.currentTarget.matches(":focus-visible")) return;
              setByKeyboard(true);
              setActive(days.length - 1);
            }}
            onBlur={() => setActive(null)}
            onPointerMove={point}
            onPointerDown={point}
            onPointerLeave={(event) => {
              if (event.pointerType === "mouse") setActive(null);
            }}
            className="relative h-52 touch-pan-y rounded-sm"
          >
            {ticks.map((tick) => (
              <div
                key={tick}
                className={clsx("absolute inset-x-0 border-t", tick === 0 ? "border-strong" : "border-default")}
                style={{ bottom: `${(tick / top) * 100}%` }}
              />
            ))}
            <div aria-hidden className="absolute inset-0 flex items-end">
              {days.map(({ date, total }, index) => (
                <div key={date} className="flex h-full min-w-0 flex-1 items-end justify-center px-px">
                  <div
                    className={clsx(
                      "w-full max-w-6 rounded-t-sm bg-brand-primary forced-colors:bg-[CanvasText]",
                      active !== null && active !== index && "opacity-45",
                    )}
                    style={{ height: `${(total / top) * 100}%` }}
                  />
                </div>
              ))}
            </div>
            {day && active !== null && (
              <div
                aria-hidden
                className={clsx(
                  "pointer-events-none absolute top-0 z-10 rounded-md border border-default bg-surface-elevated px-3 py-2 whitespace-nowrap shadow-lg",
                  // อยู่ฝั่งตรงข้ามกับแท่งที่ชี้ จึงไม่ล้นจอและไม่บังแท่งนั้น
                  active < days.length / 2 ? "right-0" : "left-0",
                )}
              >
                <p className="text-small font-semibold text-primary">{formatBaht(day.total, locale)}</p>
                <p>
                  {formatDate(day.date)} · {fillTemplate(t.orderCount, { count: formatNumber(day.count, locale) })}
                </p>
              </div>
            )}
          </div>
          <div aria-hidden className="mt-1.5 flex h-5 tabular-nums">
            {days.map(({ date }, index) => (
              <div key={date} className="relative min-w-0 flex-1">
                {(days.length - 1 - index) % LABEL_EVERY === 0 && (
                  <span className="absolute top-0 left-1/2 -translate-x-1/2">{formatDate(date).slice(0, 5)}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <p role="status" className="sr-only">
        {day && byKeyboard ? describe(day) : ""}
      </p>
      <details className="mt-3 text-small">
        <summary className="min-h-6 w-fit cursor-pointer font-medium text-brand-primary">{t.showTable}</summary>
        <div className="mt-2 max-h-72 overflow-y-auto" tabIndex={0} role="group" aria-label={t.dailyTitle}>
          <table className="w-full">
            <thead className="sticky top-0 bg-surface text-secondary">
              <tr>
                <th scope="col" className="py-1.5 text-left font-medium">
                  {t.date}
                </th>
                <th scope="col" className="py-1.5 text-right font-medium">
                  {t.total}
                </th>
                <th scope="col" className="py-1.5 pr-2 text-right font-medium">
                  {t.orders}
                </th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {days.map(({ date, total, count }) => (
                <tr key={date} className="border-t border-default">
                  <th scope="row" className="py-1.5 text-left font-normal">
                    {formatDate(date)}
                  </th>
                  <td className="py-1.5 text-right">{formatBaht(total, locale)}</td>
                  <td className="py-1.5 pr-2 text-right">{formatNumber(count, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}
