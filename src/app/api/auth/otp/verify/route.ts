import { NextResponse } from "next/server";
import { apiRoute, readJson } from "@/server/http";
import { otpVerifySchema, verifyOtp } from "@/server/services/auth";
import { setSessionCookie } from "@/server/session";

export const POST = apiRoute(async (request) => {
  const session = await verifyOtp(await readJson(request, otpVerifySchema));
  const response = NextResponse.json({ user: { email: session.email } });
  setSessionCookie(request, response, session);
  return response;
});
