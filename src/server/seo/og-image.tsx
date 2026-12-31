import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { Locale } from "@/i18n/config";
import { SITE_NAME } from "./metadata";

export const ogImageSize = { width: 1200, height: 630 };

const { width, height } = ogImageSize;
const PADDING = 64;
const FOOTER_BASELINE = 590;
/** ลดขนาดตัวอักษรจนกว่าชื่อจะไม่เกินจำนวนบรรทัดที่มีที่ว่าง */
const TITLE_STYLES = [
  { fontSize: 64, lineHeight: 92, maxLines: 2, firstBaseline: 410 },
  { fontSize: 44, lineHeight: 64, maxLines: 3, firstBaseline: 390 },
] as const;

interface OgImageInput {
  readonly locale: Locale;
  readonly title: string;
  readonly subtitle: string;
  /** slug ของเกมที่ใช้ภาพปก */
  readonly coverSlug: string;
}

/** สีคงที่ ใช้ CSS variable ไม่ได้เพราะไม่ได้ render ในเบราว์เซอร์ */
export async function buildOgSvg({ locale, title, subtitle, coverSlug }: OgImageInput): Promise<string> {
  // หน้าเว็บ import ไฟล์นี้เพื่ออ่านขนาดภาพ จึงโหลด fontkit เฉพาะตอนวาดภาพจริง
  const { loadOgFont, measureText, textToSvgPath, wrapText } = await import("./text-path");
  const [semiBold, bold, cover] = await Promise.all([
    loadOgFont("SemiBold"),
    loadOgFont("Bold"),
    readFile(join(process.cwd(), "public/games", `${coverSlug}-wide.svg`), "utf8"),
  ]);
  const layouts = TITLE_STYLES.map((style) => ({
    ...style,
    lines: wrapText(bold, title, style.fontSize, width - PADDING * 2, locale),
  }));
  const { lines, fontSize, lineHeight, maxLines, firstBaseline } =
    layouts.find((layout) => layout.lines.length <= layout.maxLines) ?? layouts.at(-1)!;

  const footer = { fontSize: 30, y: FOOTER_BASELINE };
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<rect width="${width}" height="${height}" fill="#0b1020"/>`,
    cover,
    ...lines.slice(0, maxLines).map((text, index) =>
      textToSvgPath({ font: bold, text, fontSize, x: PADDING, y: firstBaseline + index * lineHeight, color: "#ffffff" }),
    ),
    textToSvgPath({ ...footer, font: semiBold, text: subtitle, x: PADDING, color: "#c3cce0" }),
    textToSvgPath({
      ...footer,
      font: bold,
      text: SITE_NAME,
      x: width - PADDING - measureText(bold, SITE_NAME, footer.fontSize),
      color: "#ffffff",
    }),
    "</svg>",
  ].join("");
}

export async function renderOgImage(input: OgImageInput): Promise<ImageResponse> {
  const svg = Buffer.from(await buildOgSvg(input)).toString("base64");
  return new ImageResponse(
    // ImageResponse ไม่รองรับ next/image
    // eslint-disable-next-line @next/next/no-img-element
    <img alt="" src={`data:image/svg+xml;base64,${svg}`} width={width} height={height} />,
    {
      ...ogImageSize,
      // ภาพขึ้นกับข้อมูลในโค้ดเท่านั้น ให้ CDN เก็บไว้จะได้ไม่ต้องวาดใหม่ทุกครั้งที่มีคนแชร์
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" },
    },
  );
}
