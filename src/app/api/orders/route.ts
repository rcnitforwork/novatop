import { NextResponse } from "next/server";
import { apiRoute, parseQuery, readJson } from "@/server/http";
import {
  createOrder,
  createOrderSchema,
  findReplay,
  listOrders,
  orderListQuerySchema,
  parseIdempotencyKey,
} from "@/server/services/orders";
import { requireSession } from "@/server/session";

export const GET = apiRoute(async (request) => {
  const session = requireSession(request);
  const query = parseQuery(request.nextUrl.searchParams, orderListQuerySchema, ["status"]);
  return NextResponse.json(await listOrders(session, query));
});

/** 201 คือสร้างใหม่, 200 คือ key นี้มีออเดอร์อยู่แล้ว */
export const POST = apiRoute(async (request) => {
  const session = requireSession(request);
  const key = parseIdempotencyKey(request.headers.get("Idempotency-Key"));
  const replay = await findReplay(session, key);
  if (replay) return NextResponse.json(replay);

  const { order, created } = await createOrder(
    session,
    key,
    await readJson(request, createOrderSchema),
  );
  return NextResponse.json(order, { status: created ? 201 : 200 });
});
