import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale } from "@/i18n/config";
import { getLocaleFromPathname, localizePath, stripLocale } from "@/i18n/routing";
import { loginHref } from "@/lib/safe-redirect";
import { findSeedGame } from "@/server/seed/games";
import { readSession } from "@/server/session";

/** หน้าที่ต้อง Login ก่อน แต่ละหน้าต้องตรวจ session เองอีกครั้งก่อนอ่านข้อมูล */
const PROTECTED_PATH = /^\/(orders|checkout)(\/|$)/;

/**
 * path ที่ไม่มี locale จะไปภาษาไทยเสมอ
 * ไม่เดาจาก Accept-Language เพื่อให้ URL เดียวกันได้ผลเหมือนกันทุกคน (รวมถึง crawler)
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const locale = getLocaleFromPathname(pathname);
  if (locale) {
    if (PROTECTED_PATH.test(stripLocale(pathname)) && !readSession(request)) {
      const { search } = request.nextUrl;
      return NextResponse.redirect(new URL(loginHref(`${pathname}${search}`), request.url));
    }

    const slug = /^\/games\/([^/]+)\/?$/.exec(stripLocale(pathname))?.[1];
    if (slug === undefined || findSeedGame(slug)) return NextResponse.next();
    // หน้าเกมส่ง App Shell พร้อมสถานะ 200 ก่อนรู้ว่าไม่มีเกมนี้ จึงต้องตรวจตรงนี้ให้ได้ 404 จริง
    return NextResponse.rewrite(new URL(localizePath("/not-found", locale), request.url));
  }

  const url = request.nextUrl.clone();
  url.pathname = localizePath(pathname, defaultLocale);
  return NextResponse.redirect(url);
}

export const config = {
  // ข้าม api, _next และไฟล์ที่มีนามสกุล (เช่น favicon.ico, robots.txt, sitemap.xml)
  // ค่านี้ต้องเป็นค่าคงที่ เพราะ Next อ่านตอน build
  matcher: ["/((?!api(?:/|$)|_next(?:/|$)|.*\\.[^/]+$).*)"],
};
