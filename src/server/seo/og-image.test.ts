import { describe, expect, it } from "vitest";
import { loadOgFont, measureText, wrapText } from "./text-path";
import { buildOgSvg } from "./og-image";
import { seedGames } from "../seed/games";

describe("ภาพ Open Graph", () => {
  it("ใช้วรรณยุกต์ตัวยกเมื่อซ้อนบนสระ", async () => {
    const font = await loadOgFont("Bold");
    const [, , tone] = font.layout("ที่").glyphs;
    expect(tone?.id).not.toBe(font.glyphForCodePoint("่".codePointAt(0)!).id);
  });

  it("ชื่อเกมทุกชื่อไม่ล้นขอบ ไม่เกิน 3 บรรทัด และข้อความไม่หาย", async () => {
    const font = await loadOgFont("Bold");
    for (const { name } of seedGames) {
      const text = `เติม ${name.th}`;
      const lines = wrapText(font, text, 44, 1072, "th");
      expect(lines.length).toBeLessThanOrEqual(3);
      expect(Math.max(...lines.map((line) => measureText(font, line, 44)))).toBeLessThanOrEqual(1072);
      expect(lines.join("").replace(/\s/g, "")).toBe(text.replace(/\s/g, ""));
    }
  });

  it("สร้าง SVG ที่ไม่มีค่าพิกัดเสีย", async () => {
    const svg = await buildOgSvg({ locale: "en", title: "Top up", subtitle: "RPG", coverSlug: "pixel-kingdom" });
    expect(svg).not.toMatch(/NaN|undefined/);
  });
});
