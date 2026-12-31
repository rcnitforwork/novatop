import { hasLocale, type Locale } from "./config";

/** ดู segment แรกทั้งก้อน ดังนั้น /thailand จึงไม่นับเป็น /th */
export function getLocaleFromPathname(path: string): Locale | undefined {
  const firstSegment = path.split(/[/?#]/, 2)[1];
  return hasLocale(firstSegment) ? firstSegment : undefined;
}

/** "/th/orders?status=PAID" -> "/orders?status=PAID", "/th" -> "/" */
export function stripLocale(path: string): string {
  const locale = getLocaleFromPathname(path);
  if (!locale) return path;

  const rest = path.slice(locale.length + 1);
  return rest.startsWith("/") ? rest : `/${rest}`;
}

/** ใส่ locale ให้ path ถ้ามี locale อยู่แล้วจะแทนที่ของเดิม และคง query กับ hash ไว้ */
export function localizePath(path: string, locale: Locale): string {
  const rest = stripLocale(path);
  return `/${locale}${rest.replace(/^\/(?=$|[?#])/, "")}`;
}
