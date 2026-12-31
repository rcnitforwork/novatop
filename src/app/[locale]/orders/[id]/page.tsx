import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { CheckoutTextProvider } from "@/components/checkout/checkout-text";
import { Breadcrumbs } from "@/components/game/breadcrumbs";
import { OrderDetail } from "@/components/orders/order-detail";
import { OrderDetailSkeleton } from "@/components/orders/order-detail-skeleton";
import { OrdersTextProvider } from "@/components/orders/orders-text";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { isOrderId } from "@/lib/order";
import { orderHref } from "@/lib/order-query";
import { loginHref } from "@/lib/safe-redirect";
import { parseSession, SESSION_COOKIE } from "@/server/session";

type OrderPageProps = PageProps<"/[locale]/orders/[id]">;

export async function generateMetadata(): Promise<Metadata> {
  const { orders } = await getDictionary();
  return { title: orders.detail.title, robots: { index: false, follow: false } };
}

async function OrderContent({ params }: Pick<OrderPageProps, "params">) {
  await connection();
  const [{ id }, locale, t, cookieStore] = await Promise.all([params, getLocale(), getDictionary(), cookies()]);
  if (!isOrderId(id)) notFound();
  // proxy ตรวจให้แล้วครั้งหนึ่ง แต่หน้าที่ใช้ข้อมูลของบัญชีต้องตรวจเองเสมอ
  const session = parseSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) redirect(loginHref(orderHref(locale, id)));
  const { orders, orderStatus, checkout, paymentMethod, couponError } = t;
  return (
    <OrdersTextProvider text={{ orders, orderStatus }}>
      <CheckoutTextProvider text={{ checkout, paymentMethod, couponError, orderStatus }}>
        <OrderDetail key={`${session.userId}/${id}`} orderId={id} />
      </CheckoutTextProvider>
    </OrdersTextProvider>
  );
}

export default async function OrderPage({ params }: OrderPageProps) {
  const [locale, { nav, game, orders }] = await Promise.all([getLocale(), getDictionary()]);
  return (
    <main id="main" className="mx-auto w-full max-w-308 flex-1 px-4 pt-4 md:pt-6">
      <div className="print:hidden">
        <Breadcrumbs
          label={game.breadcrumb}
          crumbs={[
            { name: nav.orders, href: `/${locale}/orders` },
            { name: orders.detail.title, href: "#main" },
          ]}
        />
      </div>
      <Suspense fallback={<OrderDetailSkeleton label={orders.detail.loading} />}>
        <OrderContent params={params} />
      </Suspense>
    </main>
  );
}
