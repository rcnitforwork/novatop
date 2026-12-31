import { NextResponse } from "next/server";
import { apiRoute, readJson } from "@/server/http";
import { findNickname, playerVerifySchema } from "@/server/services/player";

/** ใช้ POST เพื่อไม่ให้ Player ID ไปอยู่ใน URL */
export const POST = apiRoute(async (request) => {
  const { playerId } = await readJson(request, playerVerifySchema);
  return NextResponse.json({ nickname: findNickname(playerId) });
});
