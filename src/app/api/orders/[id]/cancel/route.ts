import { NextResponse } from "next/server";
import { apiRoute } from "@/server/http";
import { cancelOrder } from "@/server/services/orders";
import { requireSession } from "@/server/session";

interface Context {
  params: Promise<{ id: string }>;
}

export const POST = apiRoute<Context>(async (request, { params }) =>
  NextResponse.json(await cancelOrder(requireSession(request), (await params).id)),
);
