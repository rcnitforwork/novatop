import { describe, expect, it } from "vitest";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import { getSiteUrl } from "../env";
import { findSeedGame, seedGames } from "../seed/games";
import { breadcrumbJsonLd, productJsonLd, serializeJsonLd } from "./json-ld";
import { pageMetadata } from "./metadata";

const env = (values: Record<string, string>) => ({ NODE_ENV: "test", ...values }) as NodeJS.ProcessEnv;

describe("getSiteUrl", () => {
  it.each([
    [{}, "http://localhost:3000"],
    [{ VERCEL_PROJECT_PRODUCTION_URL: "novatop.vercel.app" }, "https://novatop.vercel.app"],
    [{ SITE_URL: "https://example.com/", VERCEL_PROJECT_PRODUCTION_URL: "novatop.vercel.app" }, "https://example.com"],
    // Preview ต้องชี้ไปที่ Production ไม่ใช่ URL ของ deployment นั้น
    [
      { VERCEL_ENV: "preview", VERCEL_URL: "novatop-abc.vercel.app", VERCEL_PROJECT_PRODUCTION_URL: "novatop.vercel.app" },
      "https://novatop.vercel.app",
    ],
  ])("%j → %s", (values, expected) => {
    expect(getSiteUrl(env(values))).toBe(expected);
  });

  it.each(["example.com", "javascript:alert(1)", "ftp://example.com"])("ไม่รับ %s", (SITE_URL) => {
    expect(() => getSiteUrl(env({ SITE_URL }))).toThrow("SITE_URL");
  });
});

describe("pageMetadata", () => {
  it("มี canonical, hreflang ครบ และ Open Graph ของภาษานั้น", () => {
    const metadata = pageMetadata({ locale: "en", path: "/games/a", title: "T", description: "D" });
    expect(metadata.alternates).toEqual({
      canonical: "/en/games/a",
      languages: { th: "/th/games/a", en: "/en/games/a", "x-default": "/th/games/a" },
    });
    expect(metadata.openGraph).toMatchObject({ title: "T", url: "/en/games/a", locale: "en_US" });
  });

  it("หน้าแรกไม่มี / ต่อท้าย", () => {
    const { alternates } = pageMetadata({ locale: "th", path: "/", title: "T", description: "D" });
    expect(alternates?.canonical).toBe("/th");
  });
});

describe("sitemap และ robots", () => {
  it("มีทุกเกมทุกภาษา และไม่มีหน้าส่วนตัว", () => {
    const urls = sitemap().map(({ url }) => url);
    expect(urls).toHaveLength((seedGames.length + 1) * 2);
    expect(new Set(urls).size).toBe(urls.length);
    expect(urls).toContain("http://localhost:3000/en/games/pixel-kingdom");
    expect(urls.join()).not.toMatch(/orders|checkout|login/);
  });

  it("robots.txt ปิด /api/ และบอกที่อยู่ sitemap", () => {
    expect(robots()).toEqual({
      rules: { userAgent: "*", allow: "/", disallow: "/api/" },
      sitemap: "http://localhost:3000/sitemap.xml",
    });
  });
});

describe("JSON-LD", () => {
  it("Product มีราคาหน่วยบาทและสถานะสินค้าของทุกแพ็กเกจ", () => {
    const game = findSeedGame("starfall-legends")!;
    const data = productJsonLd({
      game, packages: game.packages, description: "D", locale: "th", siteUrl: "https://example.com",
    });
    const offers = data.offers as Record<string, unknown>[];
    expect(offers.map(({ price }) => price)).toEqual([
      "84.60", "99.99", "100.00", "150.00", "199.99", "200.00", "349.00", "999.00", "2990.00",
    ]);
    expect(offers.map(({ availability }) => String(availability).split("/").pop())).toEqual([
      ...Array<string>(8).fill("InStock"), "OutOfStock",
    ]);
  });

  it("BreadcrumbList เรียงลำดับจาก 1 และใช้ URL เต็ม", () => {
    const data = breadcrumbJsonLd([{ name: "A", href: "/th" }, { name: "B", href: "/th/games/b" }], "https://example.com");
    expect(data.itemListElement).toEqual([
      { "@type": "ListItem", position: 1, name: "A", item: "https://example.com/th" },
      { "@type": "ListItem", position: 2, name: "B", item: "https://example.com/th/games/b" },
    ]);
  });

  it("ข้อความในข้อมูลปิดแท็ก script ไม่ได้", () => {
    const json = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(json).not.toContain("<");
    expect(JSON.parse(json)).toEqual({ name: "</script><script>alert(1)</script>" });
  });
});
