import { describe, expect, it, vi } from "vitest";
import { GET as gameDetail } from "@/app/api/games/[slug]/route";
import { GET as gameList } from "@/app/api/games/route";
import { POST as verifyPlayer } from "@/app/api/player/verify/route";
import { POST as quote } from "@/app/api/quote/route";
import type { GameList } from "@/lib/game";
import type { Quote } from "@/lib/quote";
import { seedGames } from "../seed/games";
import { createSession } from "../session";
import { getStore } from "../store";
import { apiRequest, errorCode, setupApiTest } from "../testing";
import { applyPriceBumps } from "./catalog";
import { readQuote } from "./quote";

setupApiTest();

async function list(query: string): Promise<GameList> {
  const response = await gameList(apiRequest("GET", `/api/games?${query}`), undefined);
  expect(response.status).toBe(200);
  return response.json();
}
const slugs = (result: GameList) => result.items.map((game) => game.slug);
const detail = (slug: string) =>
  gameDetail(apiRequest("GET", `/api/games/${slug}`), { params: Promise.resolve({ slug }) });

describe("GET /api/games", () => {
  it("ตัวกรองตามภาพ Catalog ได้ 8 เกมแรกตรงลำดับและราคาเริ่มต้น", async () => {
    const result = await list(
      `q=${encodeURIComponent("ผจญภัย")}&platform=mobile&category=RPG&category=SANDBOX&limit=8`,
    );
    expect(result.items.map((game) => [game.slug, game.startingPrice])).toEqual([
      ["starfall-legends", 8460],
      ["pixel-kingdom", 3500],
      ["starlight-realm-conqueror", 5900],
      ["cloud-harbor", 4900],
      ["emberwood-saga", 9900],
      ["blockreef", 2900],
      ["moonlit-couriers", 6500],
      ["tiny-terraform", 4500],
    ]);
  });

  it.each(["popular", "price", "name"])("เรียงแบบ %s: ไล่ cursor ได้ครบ ไม่ซ้ำ", async (sort) => {
    const seen: string[] = [];
    let cursor: string | null = "";
    while (cursor !== null) {
      const page: GameList = await list(`sort=${sort}&limit=15&cursor=${cursor}`);
      seen.push(...slugs(page));
      cursor = page.nextCursor;
      expect(page.total).toBe(seedGames.length);
    }
    expect(seen).toHaveLength(seedGames.length);
    expect(new Set(seen).size).toBe(seedGames.length);
    expect(seen).toEqual(slugs(await list(`sort=${sort}&limit=50`)));
  });

  it("เรียงราคาและชื่อถูกต้อง", async () => {
    const prices = (await list("sort=price&limit=50")).items.map((game) => game.startingPrice);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const names = (await list("sort=name&locale=en&limit=50")).items.map((game) => game.name.en);
    expect(names).toEqual([...names].sort(new Intl.Collator("en").compare));
  });

  it("ค้นหาไม่สนตัวพิมพ์ และรองรับ platform[]", async () => {
    expect(slugs(await list("q=STARFALL"))).toEqual(["starfall-legends"]);
    const pc = await list("platform[]=PC&limit=50");
    expect(pc.items.every((game) => game.platforms.includes("PC"))).toBe(true);
    expect(await list("q=zzzz")).toEqual({ items: [], total: 0, nextCursor: null });
  });

  it.each(["platform=XBOX", "category=NOPE", "sort=random", "limit=0", "limit=51", "limit=x", "cursor=bad"])(
    "%s ได้ 422",
    async (query) => {
      const response = await gameList(apiRequest("GET", `/api/games?${query}`), undefined);
      expect(response.status).toBe(422);
    },
  );
});

describe("GET /api/games/:slug", () => {
  it("มีแพ็กเกจและ HTML ดิบ", async () => {
    const game = await (await detail("pixel-kingdom")).json();
    expect(game.packages.length).toBeGreaterThan(0);
    expect(game.descriptionHtml.th).toContain("onerror");
  });

  it("ไม่มีเกมได้ 404", async () => {
    const response = await detail("nope");
    expect([response.status, await errorCode(response)]).toEqual([404, "GAME_NOT_FOUND"]);
  });

  it("ขึ้นราคาแล้วเห็นราคาใหม่ทั้งหน้ารายการและรายละเอียด", async () => {
    await getStore().bumpPrices();
    const game = await (await detail("starfall-legends")).json();
    expect(game.packages[7].price).toBe(104895);
    expect((await list("q=starfall")).items[0].startingPrice).toBe(8883);
  });

  it("ปัดเศษทุกรอบที่ขึ้นราคา", () => {
    expect([0, 1, 2].map((bumps) => applyPriceBumps(9999, bumps))).toEqual([9999, 10499, 11024]);
  });
});

describe("POST /api/player/verify", () => {
  const verify = (body: unknown) =>
    verifyPlayer(apiRequest("POST", "/api/player/verify", { body }), undefined);

  it("พบผู้เล่น", async () => {
    const response = await verify({ playerId: "12345689" });
    expect([response.status, await response.json()]).toEqual([200, { nickname: "MintStar" }]);
  });

  it("ไม่พบผู้เล่น", async () => {
    const response = await verify({ playerId: "12345000" });
    expect([response.status, await errorCode(response)]).toEqual([404, "PLAYER_NOT_FOUND"]);
  });

  it.each(["1234", "12345", "1234567890123", "12a456", "", undefined, 12345689])(
    "รูปแบบผิด %s ได้ 422",
    async (playerId) => {
      expect((await verify({ playerId })).status).toBe(422);
    },
  );
});

describe("POST /api/quote", () => {
  const base = {
    gameSlug: "starfall-legends",
    packageId: "1200-crystals",
    paymentMethod: "CARD",
    couponCode: "SAVE10",
  };
  const send = (body: object, as?: string) =>
    quote(apiRequest("POST", "/api/quote", { body: { ...base, ...body }, as }), undefined);

  it("ตรงกับตัวอย่างในโจทย์ อายุ 5 นาที และรับคูปองตัวเล็กที่มีช่องว่าง", async () => {
    const before = Date.now();
    const result: Quote = await (await send({ couponCode: " save10 " })).json();
    expect(result).toMatchObject({
      couponCode: "SAVE10",
      price: {
        subtotal: 99900,
        discount: 5000,
        afterDiscount: 94900,
        fee: 2373,
        total: 97273,
        vatIncluded: 6364,
      },
    });
    const lifetime = Date.parse(result.expiresAt) - before;
    expect(lifetime).toBeGreaterThanOrEqual(300_000);
    expect(lifetime).toBeLessThan(302_000);
  });

  it("quoteId อ่านกลับได้ และหมดอายุตามเวลา", async () => {
    const { quoteId }: Quote = await (await send({})).json();
    expect(readQuote(quoteId)).toMatchObject({ expired: false, quote: base });
    vi.useFakeTimers({ now: Date.now() + 301_000 });
    expect(readQuote(quoteId).expired).toBe(true);
    expect(() => readQuote(`${quoteId}x`)).toThrow("quoteId is invalid");
  });

  it.each([
    [{ couponCode: "NOPE" }, 422, "COUPON_NOT_FOUND"],
    [{ couponCode: "EXPIRED" }, 422, "COUPON_EXPIRED"],
    [{ packageId: "80-crystals" }, 422, "COUPON_MIN_NOT_MET"],
    [{ packageId: "3800-crystals" }, 409, "PACKAGE_SOLD_OUT"],
    [{ packageId: "nope" }, 404, "PACKAGE_NOT_FOUND"],
    [{ gameSlug: "nope" }, 404, "PACKAGE_NOT_FOUND"],
    [{ paymentMethod: "CASH" }, 422, "VALIDATION_ERROR"],
  ])("%o ได้ %i %s", async (body, status, code) => {
    const response = await send(body);
    expect([response.status, await errorCode(response)]).toEqual([status, code]);
  });

  it.each([null, "", "  "])("ไม่ใช้คูปอง: %o", async (couponCode) => {
    const result: Quote = await (await send({ couponCode })).json();
    expect([result.couponCode, result.price.discount]).toEqual([null, 0]);
  });

  it("ONEUSE ที่ใช้ไปแล้วบอกตั้งแต่ขอราคา เฉพาะผู้ใช้คนนั้น", async () => {
    const { userId } = createSession("used@example.com");
    vi.spyOn(getStore(), "isCouponUsed").mockImplementation(async (owner) => owner === userId);
    const used = await send({ couponCode: "ONEUSE" }, "used@example.com");
    expect([used.status, await errorCode(used)]).toEqual([422, "COUPON_ALREADY_USED"]);
    expect((await send({ couponCode: "ONEUSE" }, "new@example.com")).status).toBe(200);
    expect((await send({ couponCode: "ONEUSE" })).status).toBe(200);
  });
});
