import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { OrderCenter } from "@/components/orders/order-center";
import { OrderCenterSkeleton } from "@/components/orders/order-skeleton";
import { OrdersTextProvider } from "@/components/orders/orders-text";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { loginHref } from "@/lib/safe-redirect";
import { parseSession, SESSION_COOKIE } from "@/server/session";

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await getDictionary();
  return { title: meta.ordersTitle, robots: { index: false, follow: false } };
}

async function OrdersContent() {
  await connection();
  const [locale, { orders, orderStatus }, cookieStore] = await Promise.all([
    getLocale(),
    getDictionary(),
    cookies(),
  ]);
  // proxy ตรวจให้แล้วพร้อมเก็บตัวกรองเดิมไว้ ตรงนี้กันกรณีที่ไม่ผ่าน proxy
  const session = parseSession(cookieStore.get(SESSION_COOKIE)?.value);
  if (!session) redirect(loginHref(`/${locale}/orders`));
  return (
    <OrdersTextProvider text={{ orders, orderStatus }}>
      {/* key ทำให้ข้อมูลของบัญชีก่อนหน้าไม่เหลืออยู่ เพราะ Next เก็บหน้าเดิมไว้เมื่อเปลี่ยนหน้า */}
      <OrderCenter key={session.userId} />
    </OrdersTextProvider>
  );
}

export default async function OrdersPage() {
  const { nav, orders } = await getDictionary();
  return (
    <main id="main" className="mx-auto w-full max-w-308 flex-1 px-4 pt-6 md:pt-9">
      <h1 className="text-h2 font-bold md:text-h1">{nav.orders}</h1>
      <Suspense fallback={<OrderCenterSkeleton label={orders.loading} />}>
        <OrdersContent />
      </Suspense>
    </main>
  );
}
