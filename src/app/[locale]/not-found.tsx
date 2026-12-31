import { SearchX } from "lucide-react";
import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { StateCard } from "@/components/ui/state-card";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";

export default async function NotFoundPage() {
  const [locale, t] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <main id="main" className="flex flex-1 items-center px-4 py-12">
      <StateCard Icon={SearchX} tone="neutral" {...t.error.notFound} heading="h1">
        <Link href={`/${locale}`} className={buttonClass()}>
          {t.common.backHome}
        </Link>
      </StateCard>
    </main>
  );
}
