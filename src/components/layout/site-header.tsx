import { cookies } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { getDictionary, getLocale } from "@/i18n/get-dictionary";
import { parseSession, SESSION_COOKIE } from "@/server/session";
import { AccountMenu, type HeaderUser } from "./account-menu";
import { LanguageSwitch } from "./language-switch";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { NavLinks } from "./nav-links";
import { ThemeMenu } from "./theme-options";

/** ส่วนเดียวของ Header ที่ต้องอ่าน cookie จึงแยกไว้ใน Suspense ให้ที่เหลือเป็น static */
async function HeaderAccount() {
  // การตรวจวันหมดอายุของ session อ่านเวลาปัจจุบัน จึงต้องทำตอนมี request จริงเท่านั้น
  await connection();
  const session = parseSession((await cookies()).get(SESSION_COOKIE)?.value);
  const user: HeaderUser | null = session && { name: session.email.split("@")[0] };
  return (
    <>
      <AccountMenu user={user} />
      <MobileMenu user={user} />
    </>
  );
}

/** ห้ามเปิด EventSource ในไฟล์นี้หรือ layout เพราะจะใช้โควตา Redis ทุกหน้าที่เปิดค้างไว้ */
export async function SiteHeader() {
  const [locale, t] = await Promise.all([getLocale(), getDictionary()]);

  return (
    <header className="border-b border-default bg-surface print:hidden">
      <div className="mx-auto flex h-16 max-w-308 items-center px-4 md:h-18">
        <Link href={`/${locale}`} className="rounded-md">
          <Logo />
        </Link>
        <nav aria-label={t.nav.main} className="ml-10 hidden h-full gap-8 md:flex">
          <NavLinks variant="bar" />
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <div className="hidden items-center gap-3 md:flex">
            <LanguageSwitch />
            <ThemeMenu />
          </div>
          <Suspense
            fallback={
              <>
                <span aria-hidden className="h-11 w-27.5 rounded-md bg-subtle" />
                <span aria-hidden className="size-8.5 md:hidden" />
              </>
            }
          >
            <HeaderAccount />
          </Suspense>
        </div>
      </div>
    </header>
  );
}
