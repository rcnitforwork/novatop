import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/game/breadcrumbs";
import { GameSkeleton, PackagePurchaseSkeleton } from "@/components/game/game-skeleton";
import { gameGridClass } from "@/components/game/layout";
import { PackagePurchase } from "@/components/game/package-purchase";
import { JsonLd } from "@/components/seo/json-ld";
import { PageError } from "@/components/ui/page-error";
import type { Locale } from "@/i18n/config";
import type { Dictionary } from "@/i18n/dictionaries/th";
import { fillTemplate } from "@/i18n/format";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { catalogHref, emptyFilters } from "@/lib/catalog-query";
import type { Game } from "@/lib/game";
import { getSiteUrl } from "@/server/env";
import { sanitizeDescription } from "@/server/sanitize-html";
import { findSeedGame, seedGames } from "@/server/seed/games";
import { breadcrumbJsonLd, productJsonLd } from "@/server/seo/json-ld";
import { pageMetadata } from "@/server/seo/metadata";
import { loadGamePackages } from "@/server/services/page-data";

type GamePageProps = PageProps<"/[locale]/games/[slug]">;

export function generateStaticParams() {
  return seedGames.map(({ slug }) => ({ slug }));
}

function describeGame(game: Game, locale: Locale, { meta }: Dictionary): string {
  return fillTemplate(meta.gameDescription, { name: game.name[locale], tagline: game.tagline[locale] });
}

export async function generateMetadata({ params }: GamePageProps): Promise<Metadata> {
  const [{ slug }, locale, t] = await Promise.all([params, getLocale(), getDictionary()]);
  const game = findSeedGame(slug);
  if (!game) return {};
  return pageMetadata({
    locale,
    path: `/games/${slug}`,
    title: fillTemplate(t.meta.gameTitle, { name: game.name[locale] }),
    description: describeGame(game, locale, t),
  });
}

/** ราคาอ่านใหม่ทุก request เพราะ bump-prices เปลี่ยนได้ตลอด และราคาเก่าทำให้ผู้ใช้เข้าใจผิด */
async function CurrentPackages({ game }: { game: Game }) {
  await connection();
  const [locale, t, result] = await Promise.all([
    getLocale(),
    getDictionary(),
    loadGamePackages(game.slug),
  ]);
  if (!result.ok) {
    return (
      <div className="py-10 md:py-0">
        <PageError key={crypto.randomUUID()} error={result.error} />
      </div>
    );
  }
  const packages = result.data;
  return (
    <>
      <JsonLd
        data={productJsonLd({
          game,
          packages,
          description: describeGame(game, locale, t),
          locale,
          siteUrl: getSiteUrl(),
        })}
      />
      <PackagePurchase slug={game.slug} gameName={game.name[locale]} packages={packages} />
    </>
  );
}

async function GameContent({ params }: Pick<GamePageProps, "params">) {
  const [{ slug }, locale, t] = await Promise.all([params, getLocale(), getDictionary()]);
  const game = findSeedGame(slug);
  if (!game) notFound();

  const name = game.name[locale];
  const crumbs = [
    { name: t.nav.home, href: `/${locale}` },
    {
      name: t.category[game.category],
      href: catalogHref(locale, { ...emptyFilters, category: [game.category] }),
    },
    { name, href: `/${locale}/games/${slug}` },
  ];

  return (
    <>
      <JsonLd data={breadcrumbJsonLd(crumbs, getSiteUrl())} />
      <Breadcrumbs label={t.game.breadcrumb} crumbs={crumbs} />
      <div className="-mx-4 mt-3 md:mx-0 md:mt-7">
        <Image
          src={`/games/${slug}-wide.svg`}
          alt=""
          width={1200}
          height={320}
          preload
          fetchPriority="high"
          className="h-45 w-full object-cover object-[65%_50%] md:h-80 md:rounded-xl"
        />
      </div>
      <div className={gameGridClass}>
        <div>
          <h1 className="pb-0.5 text-h2 font-bold wrap-anywhere md:text-h1">{name}</h1>
          <ul className="mt-3 flex flex-wrap gap-2">
            {[t.category[game.category], ...game.platforms.map((item) => t.platform[item])].map((tag) => (
              <li key={tag} className="rounded-sm bg-subtle px-2 text-caption leading-6 font-semibold text-secondary">
                {tag}
              </li>
            ))}
          </ul>
          <div
            className="rich-text mt-6 text-secondary md:mt-8"
            // HTML จาก API ต้องผ่าน sanitizeDescription() เสมอ ห้ามใส่ descriptionHtml ตรงๆ
            dangerouslySetInnerHTML={{ __html: sanitizeDescription(game.descriptionHtml[locale]) }}
          />
        </div>
        <Suspense fallback={<PackagePurchaseSkeleton t={t.game} count={game.packages.length} />}>
          <CurrentPackages game={game} />
        </Suspense>
      </div>
    </>
  );
}

export default async function GamePage({ params }: GamePageProps) {
  const t = await getDictionary();
  return (
    <main id="main" className="mx-auto w-full max-w-308 flex-1 px-4 pt-3 md:pt-6 md:pb-6">
      <Suspense fallback={<GameSkeleton t={t.game} />}>
        <GameContent params={params} />
      </Suspense>
    </main>
  );
}
