import { NextResponse } from "next/server";
import { apiRoute, parseQuery } from "@/server/http";
import { requireDevKey, setStatus, setStatusQuerySchema } from "@/server/services/dev";

/** ตอบกลับ event เดียวกับที่ส่งออกทาง SSE */
export const POST = apiRoute(
  async (request) => {
    requireDevKey(request);
    const { id, status } = parseQuery(request.nextUrl.searchParams, setStatusQuerySchema);
    return NextResponse.json(await setStatus(id, status));
  },
  { chaos: false },
);
