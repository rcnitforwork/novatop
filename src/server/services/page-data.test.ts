import { describe, expect, it, vi } from "vitest";
import { emptyFilters } from "@/lib/catalog-query";
import { getStore } from "../store";
import { setupApiTest } from "../testing";
import { loadCatalogPage, loadGamePackages } from "./page-data";

setupApiTest();

describe("loadCatalogPage", () => {
  it("ได้เกม 12 เกมแรกและจำนวนทั้งหมด ตามตัวกรองจาก URL", async () => {
    const all = await loadCatalogPage(emptyFilters, "th");
    expect(all).toMatchObject({ ok: true, data: { total: 32 } });
    expect(all.ok && all.data.items).toHaveLength(12);

    const filtered = await loadCatalogPage(
      { q: "ผจญภัย", platform: ["MOBILE"], category: ["RPG", "SANDBOX"], sort: "price" },
      "th",
    );
    if (!filtered.ok) throw new Error("expected a list");
    const prices = filtered.data.items.map((game) => game.startingPrice);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    expect(filtered.data.items.every((game) => game.platforms.includes("MOBILE"))).toBe(true);
  });

  it("ราคาเป็นราคาหลังขึ้นราคา", async () => {
    await getStore().bumpPrices();
    const result = await loadCatalogPage({ ...emptyFilters, q: "Starfall" }, "en");
    expect(result.ok && result.data.items[0].startingPrice).toBe(8883);
  });

  it("Chaos Mode คืน 500 และ 429 พร้อมเวลารอ แทนการ throw", async () => {
    await getStore().setChaos(true);
    expect(await loadCatalogPage(emptyFilters, "th")).toMatchObject({
      ok: false,
      error: { kind: "server", code: "500 INTERNAL_SERVER_ERROR" },
    });
    vi.spyOn(Math, "random").mockReturnValue(0.17);
    expect(await loadCatalogPage(emptyFilters, "th")).toMatchObject({
      ok: false,
      error: { kind: "rateLimit", retryAfterSeconds: 2 },
    });
  });

  it("store ล่มได้ error แบบไม่เผยรายละเอียด", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(getStore(), "getSettings").mockRejectedValue(new Error("redis password leaked"));
    const result = await loadCatalogPage(emptyFilters, "th");
    expect(result).toMatchObject({ ok: false, error: { kind: "server" } });
    expect(JSON.stringify(result)).not.toContain("password");
  });
});

describe("loadGamePackages", () => {
  it("ราคาเปลี่ยนตามการขึ้นราคาทันที และยังบอกสินค้าหมด", async () => {
    const before = await loadGamePackages("starfall-legends");
    expect(before.ok && before.data.map((item) => item.price)).toEqual([
      8460, 9999, 10000, 15000, 19999, 20000, 34900, 99900, 299000,
    ]);
    expect(before.ok && before.data.filter((item) => item.soldOut)).toHaveLength(1);

    await getStore().bumpPrices();
    const after = await loadGamePackages("starfall-legends");
    expect(after.ok && after.data[7].price).toBe(104895);
  });
});
