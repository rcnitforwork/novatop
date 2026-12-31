import { NextResponse } from "next/server";
import { apiRoute, readJson } from "@/server/http";
import { otpRequestSchema, requestOtp } from "@/server/services/auth";

export const POST = apiRoute(async (request) => {
  const input = await readJson(request, otpRequestSchema);
  return NextResponse.json(await requestOtp(input));
});
