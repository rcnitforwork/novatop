import { NextResponse } from "next/server";
import { apiRoute } from "@/server/http";
import { getOrder } from "@/server/services/orders";
import { requireSession } from "@/server/session";

interface Context {
  params: Promise<{ id: string }>;
}

export const GET = apiRoute<Context>(async (request, { params }) =>
  NextResponse.json(await getOrder(requireSession(request), (await params).id)),
);
