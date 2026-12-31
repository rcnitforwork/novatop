export const locales = ["th", "en"] as const;

export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "th";

/** ใช้ includes แทน `in` เพื่อไม่ให้ค่าอย่าง "toString" ผ่าน */
export function hasLocale(value: string | undefined): value is Locale {
  return (locales as readonly (string | undefined)[]).includes(value);
}
