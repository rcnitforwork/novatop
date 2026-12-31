import { NextResponse } from "next/server";
import { apiRoute } from "@/server/http";
import { bumpPrices, requireDevKey } from "@/server/services/dev";

export const POST = apiRoute(
  async (request) => {
    requireDevKey(request);
    return NextResponse.json({ priceBumps: await bumpPrices() });
  },
  { chaos: false },
);
