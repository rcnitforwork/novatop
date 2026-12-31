import { NextResponse } from "next/server";
import { apiRoute, parseQuery } from "@/server/http";
import { gameListQuerySchema, listGames } from "@/server/services/catalog";

export const GET = apiRoute(async (request) => {
  const query = parseQuery(request.nextUrl.searchParams, gameListQuerySchema, [
    "platform",
    "category",
  ]);
  return NextResponse.json(await listGames(query));
});
