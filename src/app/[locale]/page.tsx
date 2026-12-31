import type { Metadata } from "next";
import { Suspense } from "react";
import { CatalogBrowser } from "@/components/catalog/catalog-browser";
import { CatalogResults } from "@/components/catalog/catalog-results";
import { CatalogSkeleton, GameGridSkeleton } from "@/components/catalog/catalog-skeleton";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { parseCatalogFilters } from "@/lib/catalog-query";
import { pageMetadata, SITE_NAME } from "@/server/seo/metadata";

type CatalogPageProps = PageProps<"/[locale]">;

export async function generateMetadata(): Promise<Metadata> {
  const [locale, { meta }] = await Promise.all([getLocale(), getDictionary()]);
  return {
    ...pageMetadata({ locale, path: "/", title: meta.homeTitle, description: meta.homeDescription }),
    // template ของ layout ไม่มีผลกับหน้าที่อยู่ segment เดียวกัน
    title: { absolute: `${meta.homeTitle} | ${SITE_NAME}` },
  };
}

async function CatalogContent({ searchParams }: Pick<CatalogPageProps, "searchParams">) {
  const [params, t] = await Promise.all([searchParams, getDictionary()]);
  const filters = parseCatalogFilters(params);
  return (
    <CatalogBrowser filters={filters}>
      <Suspense fallback={<GameGridSkeleton label={t.catalog.loading} />}>
        <CatalogResults filters={filters} />
      </Suspense>
    </CatalogBrowser>
  );
}

/** หัวข้อเป็น static ส่วนตัวกรองและรายการเกมขึ้นกับ URL และราคาปัจจุบัน จึง stream ตามมา */
export default async function CatalogPage({ searchParams }: CatalogPageProps) {
  const t = await getDictionary();
  return (
    <main id="main" className="mx-auto w-full max-w-308 flex-1 px-4 py-6 md:py-9">
      <h1 className="text-h2 font-bold md:text-h1">{t.catalog.title}</h1>
      <p className="mb-6 text-small text-secondary md:mb-7 md:text-body">{t.catalog.subtitle}</p>
      <Suspense fallback={<CatalogSkeleton label={t.catalog.loading} />}>
        <CatalogContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
