import { describe, expect, it } from "vitest";
import { catalogHref, emptyFilters, parseCatalogFilters, toCatalogParams, toggle } from "./catalog-query";
import { platforms } from "./game";

describe("parseCatalogFilters", () => {
  it("ไม่มี query ได้ค่าเริ่มต้น", () => {
    expect(parseCatalogFilters({})).toEqual(emptyFilters);
  });

  it("อ่านค่าเดียว หลายค่า และไม่สนตัวพิมพ์", () => {
    expect(
      parseCatalogFilters({ q: "  ผจญภัย ", platform: "mobile", category: ["sandbox", "RPG"], sort: "price" }),
    ).toEqual({ q: "ผจญภัย", platform: ["MOBILE"], category: ["RPG", "SANDBOX"], sort: "price" });
  });

  it("ข้ามค่าที่ไม่รู้จักและค่าซ้ำ และจำกัดความยาวคำค้น", () => {
    const filters = parseCatalogFilters({
      q: ["x".repeat(500), "second"],
      platform: ["pc", "PC", "toString", ""],
      sort: "constructor",
    });
    expect(filters).toEqual({ ...emptyFilters, q: "x".repeat(100), platform: ["PC"] });
  });
});

describe("URL", () => {
  it("ค่าเริ่มต้นไม่อยู่ใน URL", () => {
    expect(catalogHref("th", emptyFilters)).toBe("/th");
    expect(catalogHref("en", { ...emptyFilters, sort: "name" })).toBe("/en?sort=name");
  });

  it("แปลงไปกลับแล้วได้ค่าเดิม แม้คำค้นมีอักขระพิเศษ", () => {
    const filters = { q: "a&b=ก #1", platform: ["MOBILE", "PC"], category: ["FPS"], sort: "name" } as const;
    const params = toCatalogParams(filters);
    expect(
      parseCatalogFilters({
        q: params.getAll("q"),
        platform: params.getAll("platform"),
        category: params.getAll("category"),
        sort: params.getAll("sort"),
      }),
    ).toEqual(filters);
  });
});

it("toggle เพิ่มและเอาออกโดยคงลำดับ", () => {
  expect(toggle(["CONSOLE"], "MOBILE", platforms)).toEqual(["MOBILE", "CONSOLE"]);
  expect(toggle(["MOBILE", "CONSOLE"], "MOBILE", platforms)).toEqual(["CONSOLE"]);
});
