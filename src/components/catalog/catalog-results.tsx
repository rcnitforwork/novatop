import { connection } from "next/server";
import { Search } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { PageError } from "@/components/ui/page-error";
import { StateCard } from "@/components/ui/state-card";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { toCatalogParams, type CatalogFilters } from "@/lib/catalog-query";
import { loadCatalogPage } from "@/server/services/page-data";
import { GameCard } from "./game-card";
import { GameGrid } from "./game-grid";

/** หนึ่งแถวบน Desktop และสองแถวแรกบนมือถือ */
const EAGER_CARDS = 4;

export async function CatalogResults({ filters }: { filters: CatalogFilters }) {
  // ราคาและ Chaos Mode ต้องอ่านใหม่ทุก request
  await connection();
  const [locale, t] = await Promise.all([getLocale(), getDictionary()]);
  const result = await loadCatalogPage(filters, locale);

  if (!result.ok) {
    // key ใหม่ทุกครั้ง เพื่อให้นับถอยหลังใหม่เมื่อลองอีกครั้งแล้วยังไม่ผ่าน
    return <PageError key={crypto.randomUUID()} error={result.error} />;
  }

  const { items, total, nextCursor } = result.data;
  if (items.length === 0) {
    return (
      <div role="status" className="md:mt-12">
        <StateCard Icon={Search} tone="neutral" title={t.catalog.emptyTitle} body={t.catalog.emptyBody}>
          <Link href={`/${locale}`} scroll={false} className={buttonClass()}>
            {t.catalog.clearAllFilters}
          </Link>
        </StateCard>
      </div>
    );
  }

  const params = toCatalogParams(filters);
  params.set("locale", locale);
  const query = params.toString();
  return (
    <GameGrid
      key={query}
      query={query}
      total={total}
      initialCount={items.length}
      initialCursor={nextCursor}
    >
      {items.map((game, index) => (
        <GameCard key={game.slug} game={game} locale={locale} t={t} eager={index < EAGER_CARDS} />
      ))}
    </GameGrid>
  );
}
