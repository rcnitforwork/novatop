import { defaultLocale, type Locale } from "@/i18n/config";
import { getLocaleFromPathname, localizePath, stripLocale } from "@/i18n/routing";

export const NEXT_PARAM = "next";

const MAX_LENGTH = 2_000;
/** origin สมมติ ใช้ตรวจว่า path พาออกนอกเว็บหรือไม่ */
const BASE = "http://internal.invalid";

/** เบราว์เซอร์อ่าน \ เป็น / และตัดอักขระควบคุมทิ้ง ทำให้ "/\evil.com" กลายเป็นเว็บอื่นได้ */
function hasUnsafeCharacter(value: string): boolean {
  return [...value].some((character) => {
    const code = character.charCodeAt(0);
    return character === "\\" || code < 0x20 || (code >= 0x7f && code <= 0x9f);
  });
}

/**
 * คืน path ภายในเว็บพร้อม locale, query และ hash เดิม หรือ null ถ้าใช้ไม่ได้
 * รับเฉพาะหน้าที่มี locale จึงพาไป /api ไม่ได้ และไม่รับหน้า Login เพราะจะวนซ้ำ
 */
export function parseInternalPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > MAX_LENGTH) return null;
  if (!value.startsWith("/") || value.startsWith("//") || hasUnsafeCharacter(value)) return null;

  let url: URL;
  try {
    url = new URL(value, BASE);
  } catch {
    return null;
  }
  // ตรวจจากค่าที่ normalize แล้ว เพราะ "/.//evil.com" กลายเป็น "//evil.com"
  const { origin, pathname, search, hash } = url;
  if (origin !== BASE || pathname.startsWith("//") || !getLocaleFromPathname(pathname)) return null;
  if (/^\/login(\/|$)/.test(stripLocale(pathname))) return null;
  return `${pathname}${search}${hash}`;
}

/** หน้าที่จะไปหลัง Login ถ้าค่าใน URL ใช้ไม่ได้จะไปหน้าแรกของภาษานั้น */
export function redirectAfterLogin(value: unknown, locale: Locale): string {
  return parseInternalPath(value) ?? localizePath("/", locale);
}

/** `path` คือหน้าเดิมพร้อม locale และ query หน้า Login จะใช้ภาษาเดียวกัน */
export function loginHref(path: string): string {
  const locale = getLocaleFromPathname(path) ?? defaultLocale;
  return `${localizePath("/login", locale)}?${new URLSearchParams({ [NEXT_PARAM]: path })}`;
}
