import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { loadDictionary } from "@/i18n/get-dictionary";
import { SITE_NAME } from "@/server/seo/metadata";
import { ogImageSize, renderOgImage } from "@/server/seo/og-image";

export const alt = SITE_NAME;
export const size = ogImageSize;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(locale)) notFound();
  const t = await loadDictionary(locale);
  return renderOgImage({
    locale,
    title: t.meta.homeTitle,
    subtitle: "Mobile · PC · Console",
    coverSlug: "starfall-legends",
  });
}
