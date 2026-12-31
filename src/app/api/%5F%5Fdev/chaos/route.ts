import { NextResponse } from "next/server";
import { apiRoute, parseQuery } from "@/server/http";
import { chaosQuerySchema, requireDevKey } from "@/server/services/dev";
import { getStore } from "@/server/store";

/** เป็น GET ตามโจทย์ แม้จะเปลี่ยนข้อมูล */
export const GET = apiRoute(
  async (request) => {
    requireDevKey(request);
    const chaos = parseQuery(request.nextUrl.searchParams, chaosQuerySchema).on === "1";
    await getStore().setChaos(chaos);
    return NextResponse.json({ chaos });
  },
  { chaos: false },
);
