import { NextResponse, type NextRequest } from "next/server";
import { defaultLocale } from "@/i18n/config";
import { getLocaleFromPathname, localizePath } from "@/i18n/routing";

/**
 * path ที่ไม่มี locale จะไปภาษาไทยเสมอ
 * ไม่เดาจาก Accept-Language เพื่อให้ URL เดียวกันได้ผลเหมือนกันทุกคน (รวมถึง crawler)
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (getLocaleFromPathname(pathname)) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = localizePath(pathname, defaultLocale);
  return NextResponse.redirect(url);
}

export const config = {
  // ข้าม api, _next และไฟล์ที่มีนามสกุล (เช่น favicon.ico, robots.txt, sitemap.xml)
  // ค่านี้ต้องเป็นค่าคงที่ เพราะ Next อ่านตอน build
  matcher: ["/((?!api(?:/|$)|_next(?:/|$)|.*\\.[^/]+$).*)"],
};
