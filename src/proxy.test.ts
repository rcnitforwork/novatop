import { NextRequest } from "next/server";
import { expect, it } from "vitest";
import { proxy } from "./proxy";

function run(path: string) {
  const response = proxy(new NextRequest(`http://localhost${path}`));
  return response.headers.get("location") ?? response.headers.get("x-middleware-rewrite") ?? "next";
}

it.each([
  ["/", "http://localhost/th"],
  ["/games/pixel-kingdom?x=1", "http://localhost/th/games/pixel-kingdom?x=1"],
  ["/th", "next"],
  ["/en/games/pixel-kingdom", "next"],
  ["/en/games/unknown", "http://localhost/en/not-found"],
  ["/th/games/constructor", "http://localhost/th/not-found"],
])("%s -> %s", (path, expected) => expect(run(path)).toBe(expected));
