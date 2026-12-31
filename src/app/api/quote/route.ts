import { NextResponse } from "next/server";
import { apiRoute, readJson } from "@/server/http";
import { createQuote, quoteRequestSchema } from "@/server/services/quote";
import { readSession } from "@/server/session";

export const POST = apiRoute(async (request) => {
  const input = await readJson(request, quoteRequestSchema);
  return NextResponse.json(await createQuote(input, readSession(request)));
});
