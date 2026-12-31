import type { Metadata } from "next";
import { IBM_Plex_Sans_Thai, JetBrains_Mono } from "next/font/google";
import { OfflineBanner } from "@/components/layout/offline-banner";
import { SiteHeader } from "@/components/layout/site-header";
import { ThemeProvider } from "@/components/theme-provider";
import { I18nProvider, type ClientDictionary } from "@/i18n/client";
import { locales } from "@/i18n/config";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { getSiteUrl } from "@/server/env";
import { SITE_NAME } from "@/server/seo/metadata";
import "../globals.css";

const plexThai = IBM_Plex_Sans_Thai({
  variable: "--font-plex-thai",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
  display: "swap",
});

export function generateMetadata(): Metadata {
  return {
    metadataBase: new URL(getSiteUrl()),
    title: { default: SITE_NAME, template: `%s | ${SITE_NAME}` },
  };
}

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }));
}

export default async function RootLayout({ children }: LayoutProps<"/[locale]">) {
  const [locale, dictionary] = await Promise.all([getLocale(), getDictionary()]);
  const { nav, common, theme, language, platform, category, catalog, game, error } = dictionary;
  const clientDictionary: ClientDictionary = {
    nav, common, theme, language, platform, category, catalog, game, error,
  };

  return (
    // next-themes แก้ data-theme และ color-scheme บน <html> ก่อน hydrate
    <html
      lang={locale}
      className={`${plexThai.variable} ${jetbrainsMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <I18nProvider locale={locale} t={clientDictionary}>
            <a
              href="#main"
              className="sr-only rounded-md bg-surface-elevated px-4 py-2 font-semibold focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50"
            >
              {nav.skipToContent}
            </a>
            <SiteHeader />
            <OfflineBanner />
            {children}
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
