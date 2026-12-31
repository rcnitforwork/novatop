import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { create, type Font } from "fontkit";
import type { Locale } from "@/i18n/config";

export type OgFontWeight = "SemiBold" | "Bold";

export async function loadOgFont(weight: OgFontWeight): Promise<Font> {
  const data = await readFile(join(process.cwd(), "assets/fonts", `IBMPlexSansThai-${weight}.ttf`));
  const font = create(data);
  if (!("layout" in font)) throw new Error("Expected a single font, not a collection");
  return font;
}

export function measureText(font: Font, text: string, fontSize: number): number {
  return (font.layout(text).advanceWidth * fontSize) / font.unitsPerEm;
}

/** ตัดบรรทัดตามคำ ภาษาไทยไม่เว้นวรรคระหว่างคำจึงต้องใช้ Intl.Segmenter */
export function wrapText(font: Font, text: string, fontSize: number, maxWidth: number, locale: Locale): string[] {
  const words = [...new Intl.Segmenter(locale, { granularity: "word" }).segment(text)];
  const lines: string[] = [];
  let line = "";
  for (const { segment } of words) {
    if (line.trim() && measureText(font, (line + segment).trimEnd(), fontSize) > maxWidth) {
      lines.push(line.trim());
      line = "";
    }
    line += segment;
  }
  if (line.trim()) lines.push(line.trim());
  return lines;
}

interface TextPathInput {
  readonly font: Font;
  readonly text: string;
  readonly fontSize: number;
  readonly x: number;
  /** ตำแหน่งเส้นฐานของตัวอักษร */
  readonly y: number;
  readonly color: string;
}

/**
 * แปลงข้อความเป็นเส้น SVG เพราะ ImageResponse ไม่ใช้กติกา ccmp/mkmk ของฟอนต์
 * วรรณยุกต์ที่ซ้อนบนสระ เช่น "ที่" จึงทับกันจนอ่านไม่ออก
 */
export function textToSvgPath({ font, text, fontSize, x, y, color }: TextPathInput): string {
  const { glyphs, positions } = font.layout(text);
  let cursor = 0;
  const paths = glyphs.map((glyph, index) => {
    const { xOffset, yOffset, xAdvance } = positions[index]!;
    const d = glyph.path.toSVG();
    const left = cursor + xOffset;
    cursor += xAdvance;
    return d && `<path transform="translate(${left} ${yOffset})" d="${d}"/>`;
  });
  const scale = fontSize / font.unitsPerEm;
  // แกน y ของฟอนต์ชี้ขึ้น ส่วนของ SVG ชี้ลง
  return `<g fill="${color}" transform="translate(${x} ${y}) scale(${scale} ${-scale})">${paths.join("")}</g>`;
}
