import type { MetadataRoute } from "next";
import { locales } from "@/i18n/config";
import { localizePath } from "@/i18n/routing";
import { getSiteUrl } from "@/server/env";
import { seedGames } from "@/server/seed/games";
import { languageAlternates } from "@/server/seo/metadata";

/** เฉพาะหน้าที่ให้ index ได้: Catalog และหน้าเกม ทุกภาษา */
export default function sitemap(): MetadataRoute.Sitemap {
  const siteUrl = getSiteUrl();
  const paths = ["/", ...seedGames.map(({ slug }) => `/games/${slug}`)];
  return paths.flatMap((path) =>
    locales.map((locale) => ({
      url: `${siteUrl}${localizePath(path, locale)}`,
      alternates: { languages: languageAlternates(path, siteUrl) },
    })),
  );
}
