import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { seedGames } from "./games";

it("ทุกเกมมีภาพปกทั้งแบบการ์ดและแบบกว้าง", () => {
  const missing = seedGames
    .flatMap(({ slug }) => [`public/games/${slug}.svg`, `public/games/${slug}-wide.svg`])
    .filter((path) => !existsSync(path));
  expect(missing).toEqual([]);
});
