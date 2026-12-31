import { z } from "zod";
import { categories, platforms, type GameList } from "@/lib/game";
import { getJson } from "@/lib/request-error";

const localizedText = z.object({ th: z.string(), en: z.string() });

const gameListSchema: z.ZodType<GameList> = z.object({
  items: z.array(
    z.object({
      slug: z.string(),
      name: localizedText,
      tagline: localizedText,
      category: z.enum(categories),
      platforms: z.array(z.enum(platforms)),
      popularity: z.number(),
      startingPrice: z.number().int().nonnegative(),
    }),
  ),
  total: z.number().int().nonnegative(),
  nextCursor: z.string().nullable(),
});

/** แยกไฟล์ไว้โหลดเมื่อกดปุ่มครั้งแรก เพื่อไม่ให้ Zod อยู่ใน JavaScript ตอนเปิดหน้า */
export async function fetchMoreGames(query: string, cursor: string): Promise<GameList> {
  const params = new URLSearchParams(query);
  params.set("cursor", cursor);
  return gameListSchema.parse(await getJson(`/api/games?${params}`));
}
