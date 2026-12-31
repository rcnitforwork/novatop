import type { Locale } from "./config";

function createBahtFormat(intlLocale: string) {
  return new Intl.NumberFormat(intlLocale, {
    style: "currency",
    currency: "THB",
    currencyDisplay: "narrowSymbol",
  });
}

const bahtFormats: Record<Locale, Intl.NumberFormat> = {
  th: createBahtFormat("th-TH"),
  en: createBahtFormat("en-US"),
};

/**
 * แปลงสตางค์เป็นข้อความทศนิยมด้วยเลขจำนวนเต็มล้วน ไม่หารเป็น float
 * และ -0 จะได้ "0.00" ไม่ใช่ "-0.00"
 */
export function satangToDecimal(satang: number): `${number}` {
  if (!Number.isSafeInteger(satang)) {
    throw new RangeError(`satang must be a safe integer, received ${satang}`);
  }
  const absolute = Math.abs(satang);
  const fraction = absolute % 100;
  const baht = (absolute - fraction) / 100;
  const sign = satang < 0 ? "-" : "";
  return `${sign}${baht}.${String(fraction).padStart(2, "0")}` as `${number}`;
}

/** 102398 -> "฿1,023.98" */
export function formatBaht(satang: number, locale: Locale): string {
  return bahtFormats[locale].format(satangToDecimal(satang));
}

// h23 ทำให้เที่ยงคืนเป็น 00 ไม่ใช่ 24 และ gregory ทำให้ปีเป็น ค.ศ. เสมอ
const dateTimeFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Bangkok",
  calendar: "gregory",
  numberingSystem: "latn",
  hourCycle: "h23",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/**
 * แสดงเวลาไทยเสมอ ไม่ขึ้นกับ timezone ของเครื่อง
 * th: "06/11/2026 15:42 น.", en: "06/11/2026 15:42"
 */
export function formatDateTime(
  value: string | Date,
  locale: Locale,
  options: { withSeconds?: boolean } = {},
): string {
  const parts = dateTimeFormat.formatToParts(new Date(value));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  const date = `${get("day")}/${get("month")}/${get("year")}`;
  const seconds = options.withSeconds ? `:${get("second")}` : "";
  const time = `${get("hour")}:${get("minute")}${seconds}`;
  return `${date} ${time}${locale === "th" ? " น." : ""}`;
}

/** "2026-11-06" -> "06/11/2026" เป็นวันที่ล้วน จึงไม่แปลงเขตเวลา */
export function formatDate(date: string): string {
  return date.split("-").reverse().join("/");
}

const numberFormats: Record<Locale, Intl.NumberFormat> = {
  th: new Intl.NumberFormat("th-TH"),
  en: new Intl.NumberFormat("en-US"),
};

/** 10000 -> "10,000" */
export function formatNumber(value: number, locale: Locale): string {
  return numberFormats[locale].format(value);
}

const percentFormats: Record<Locale, Intl.NumberFormat> = {
  th: new Intl.NumberFormat("th-TH", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }),
  en: new Intl.NumberFormat("en-US", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 }),
};

/** 0.6717 -> "67.2%" */
export function formatPercent(ratio: number, locale: Locale): string {
  return percentFormats[locale].format(ratio);
}

const twoDigits = new Intl.NumberFormat("en-US", { minimumIntegerDigits: 2 });

/** 899 -> "14:59" */
export function formatCountdown(totalSeconds: number): string {
  const seconds = totalSeconds % 60;
  return `${twoDigits.format((totalSeconds - seconds) / 60)}:${twoDigits.format(seconds)}`;
}

/** ("แสดง {shown} เกม", { shown: "12" }) -> "แสดง 12 เกม" ตัวแปรที่ไม่ได้ส่งมาจะคงไว้ตามเดิม */
export function fillTemplate(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.hasOwn(values, name) ? values[name] : match,
  );
}
