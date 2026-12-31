import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckoutFlow } from "@/components/checkout/checkout-flow";
import { CheckoutSkeleton } from "@/components/checkout/checkout-skeleton";
import { CheckoutTextProvider } from "@/components/checkout/checkout-text";
import { CheckoutUnavailable } from "@/components/checkout/checkout-unavailable";
import { PageError } from "@/components/ui/page-error";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { loginHref } from "@/lib/safe-redirect";
import { loadCheckoutSelection } from "@/server/services/page-data";
import { parseSession, SESSION_COOKIE } from "@/server/session";

type CheckoutPageProps = PageProps<"/[locale]/checkout">;
type SearchParams = Awaited<CheckoutPageProps["searchParams"]>;

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await getDictionary();
  return { title: meta.checkoutTitle, robots: { index: false, follow: false } };
}

function toQueryString(params: SearchParams): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(params)) {
    for (const item of [value ?? []].flat()) query.append(name, item);
  }
  return query.size > 0 ? `?${query}` : "";
}

async function CheckoutContent({ searchParams }: Pick<CheckoutPageProps, "searchParams">) {
  await connection();
  const [params, locale, t, cookieStore] = await Promise.all([
    searchParams,
    getLocale(),
    getDictionary(),
    cookies(),
  ]);
  // proxy ตรวจให้แล้วครั้งหนึ่ง แต่หน้าที่ใช้ข้อมูลของบัญชีต้องตรวจเองเสมอ
  const session = parseSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) redirect(loginHref(`/${locale}/checkout${toQueryString(params)}`));

  const result = await loadCheckoutSelection(params.game, params.package, locale);
  if (!result.ok) {
    return (
      <div className="py-10">
        <PageError key={crypto.randomUUID()} error={result.error} />
      </div>
    );
  }
  const selection = result.data;
  const { checkout, paymentMethod, couponError, orderStatus } = t;
  return (
    <CheckoutTextProvider text={{ checkout, paymentMethod, couponError, orderStatus }}>
      {selection.type === "available" ? (
        <CheckoutFlow
          key={`${selection.item.gameSlug}/${selection.item.packageId}`}
          accountId={session.userId}
          item={selection.item}
        />
      ) : (
        <CheckoutUnavailable gameSlug={selection.type === "soldOut" ? selection.gameSlug : undefined} />
      )}
    </CheckoutTextProvider>
  );
}

export default async function CheckoutPage({ searchParams }: CheckoutPageProps) {
  const { checkout } = await getDictionary();
  return (
    <main id="main" className="mx-auto w-full max-w-308 flex-1 px-4 pt-6 md:py-9">
      <h1 className="text-h2 font-bold md:text-h1">{checkout.title}</h1>
      <Suspense fallback={<CheckoutSkeleton label={checkout.loading} />}>
        <CheckoutContent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
