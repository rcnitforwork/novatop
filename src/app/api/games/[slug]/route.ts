import { NextResponse } from "next/server";
import { ApiError, apiRoute } from "@/server/http";
import { getGame } from "@/server/services/catalog";

interface Context {
  params: Promise<{ slug: string }>;
}

export const GET = apiRoute<Context>(async (_request, { params }) => {
  const game = await getGame((await params).slug);
  if (!game) throw new ApiError(404, "GAME_NOT_FOUND", "Game does not exist");
  return NextResponse.json(game);
});
