import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { fillTemplate } from "@/i18n/format";
import { loadDictionary } from "@/i18n/get-dictionary";
import { findSeedGame } from "@/server/seed/games";
import { SITE_NAME } from "@/server/seo/metadata";
import { ogImageSize, renderOgImage } from "@/server/seo/og-image";

export const alt = SITE_NAME;
export const size = ogImageSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { locale, slug } = await params;
  const game = findSeedGame(slug);
  if (!hasLocale(locale) || !game) notFound();
  const t = await loadDictionary(locale);
  return renderOgImage({
    locale,
    title: fillTemplate(t.meta.gameTitle, { name: game.name[locale] }),
    subtitle: [t.category[game.category], ...game.platforms.map((item) => t.platform[item])].join(" · "),
    coverSlug: slug,
  });
}
