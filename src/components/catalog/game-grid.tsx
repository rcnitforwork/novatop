"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { RetryButton } from "@/components/ui/error-state";
import { useI18n } from "@/i18n/client";
import { fillTemplate, formatNumber } from "@/i18n/format";
import type { GameSummary } from "@/lib/game";
import { RequestError } from "@/lib/request-error";
import { GameCard, gameGridClass } from "./game-card";

interface GameGridProps {
  /** query string ของ /api/games ที่ไม่รวม cursor */
  readonly query: string;
  readonly total: number;
  readonly initialCount: number;
  readonly initialCursor: string | null;
  /** การ์ดหน้าแรกที่ render จาก server */
  readonly children: ReactNode;
}

export function GameGrid({ query, total, initialCount, initialCursor, children }: GameGridProps) {
  const { locale, t } = useI18n();
  const [more, setMore] = useState<readonly GameSummary[]>([]);
  const [cursor, setCursor] = useState(initialCursor);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const focusIndexRef = useRef<number | null>(null);
  const shown = initialCount + more.length;

  useEffect(() => {
    if (focusIndexRef.current === null) return;
    // ปุ่มอาจหายไปเมื่อครบทุกเกม จึงย้าย focus ไปการ์ดใหม่ใบแรกให้ใช้คีย์บอร์ดต่อได้
    listRef.current?.children[focusIndexRef.current]?.querySelector("a")?.focus();
    focusIndexRef.current = null;
  }, [more]);

  const loadMore = async () => {
    if (!cursor || isLoading) return;
    setIsLoading(true);
    setError(null);
    try {
      const { fetchMoreGames } = await import("./fetch-more-games");
      const page = await fetchMoreGames(query, cursor);
      focusIndexRef.current = shown;
      setMore((previous) => [...previous, ...page.items]);
      setCursor(page.nextCursor);
    } catch (cause) {
      // โหลดไฟล์ JavaScript ไม่ได้ก็นับเป็นปัญหาการเชื่อมต่อ
      const fallback = navigator.onLine ? "server" : "network";
      setError(cause instanceof RequestError ? cause : new RequestError(fallback));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <>
      <ul ref={listRef} aria-label={t.catalog.results} className={gameGridClass}>
        {children}
        {more.map((game) => (
          <GameCard key={game.slug} game={game} locale={locale} t={t} />
        ))}
      </ul>
      <div className="mt-8 flex flex-col items-center gap-3 md:mt-10">
        {error ? (
          <div role="alert" className="flex w-full flex-col items-center gap-3 text-center">
            <p className="text-status-failed-fg">
              <span className="font-semibold">{t.error[error.kind].title}</span>
              {error.code && <span className="ml-2 font-mono text-caption">{error.code}</span>}
            </p>
            <RetryButton onRetry={loadMore} waitSeconds={error.retryAfterSeconds} className="w-full md:w-60" />
          </div>
        ) : (
          cursor && (
            <button
              type="button"
              // ไม่ใช้ disabled เพราะปุ่มที่กำลัง focus จะเสีย focus ไป
              aria-disabled={isLoading}
              onClick={loadMore}
              className={buttonClass("secondary", "md", "w-full aria-disabled:cursor-wait md:w-60")}
            >
              {isLoading && <LoaderCircle aria-hidden className="size-5 animate-spin" />}
              {isLoading ? t.catalog.loading : t.catalog.loadMore}
            </button>
          )
        )}
        <p role="status" className="text-small text-secondary">
          {fillTemplate(t.catalog.showing, {
            shown: formatNumber(shown, locale),
            total: formatNumber(total, locale),
          })}
        </p>
      </div>
    </>
  );
}
