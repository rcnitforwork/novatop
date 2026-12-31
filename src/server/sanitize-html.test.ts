import { describe, expect, it } from "vitest";
import { sanitizeDescription } from "./sanitize-html";
import { findSeedGame, seedGames } from "./seed/games";

describe("sanitizeDescription", () => {
  it("pixel-kingdom: เหลือเนื้อหาครบ แต่ไม่มี img, onerror และ javascript:", () => {
    const html = findSeedGame("pixel-kingdom")?.descriptionHtml.th ?? "";
    expect(html).toContain("onerror");
    expect(sanitizeDescription(html)).toBe("<p>สร้าง<b>อาณาจักร</b>ของคุณ</p>โปรโมชัน");
  });

  it("เก็บแท็กที่อนุญาตทั้ง 6 ตัว และลิงก์ https เปิดแท็บใหม่อย่างปลอดภัย", () => {
    expect(
      sanitizeDescription('<p><b>a</b><i>b</i></p><ul><li>c</li></ul><a href="https://example.com/x">d</a>'),
    ).toBe(
      '<p><b>a</b><i>b</i></p><ul><li>c</li></ul><a href="https://example.com/x" target="_blank" rel="noopener noreferrer nofollow">d</a>',
    );
  });

  it.each([
    "<script>alert(1)</script>",
    "<style>body{display:none}</style>",
    "<svg onload=alert(1)></svg>",
    '<iframe src="https://evil.example"></iframe>',
    "<img src=x onerror=alert(1)>",
    "<scr<script>ipt>alert(1)</scr</script>ipt>",
    "<math><mtext><style><img src onerror=alert(1)></style></mtext></math>",
  ])("ไม่มีแท็กหลุดจาก %s", (html) => {
    expect(sanitizeDescription(html)).not.toMatch(/<[a-z]/i);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "java\tscript:alert(1)",
    " \u0001javascript:alert(1)",
    "&#106;avascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:x",
    "//evil.example",
    "/orders",
    "",
  ])("ลิงก์ %j เหลือแค่ข้อความ", (href) => {
    expect(sanitizeDescription(`<a href="${href.replaceAll('"', "&quot;")}">x</a>`)).toBe("x");
  });

  it("ตัด event handler, style และ class ออกจากแท็กที่อนุญาต", () => {
    expect(sanitizeDescription('<p onclick="x()" style="color:red" class="fixed" id="main">a</p>')).toBe("<p>a</p>");
    expect(sanitizeDescription('<a href="https://a.example" onclick="x()">a</a>')).not.toContain("onclick");
  });

  it("คำอธิบายของทุกเกมมีเฉพาะแท็กที่อนุญาต", () => {
    for (const game of seedGames) {
      for (const html of Object.values(game.descriptionHtml)) {
        const tags = [...sanitizeDescription(html).matchAll(/<\/?([a-z0-9]+)/gi)].map((match) => match[1]);
        expect(tags.filter((tag) => !["p", "b", "i", "ul", "li", "a"].includes(tag))).toEqual([]);
      }
    }
  });
});
