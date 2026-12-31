import { NextResponse } from "next/server";
import { apiRoute } from "@/server/http";
import { clearSessionCookie } from "@/server/session";

/** ลบ cookie เท่านั้น token ที่ถูกคัดลอกไปก่อนหน้ายังใช้ได้จนหมดอายุ เพราะไม่ได้เก็บ session ใน store */
export const POST = apiRoute(async (request) => {
  const response = new NextResponse(null, { status: 204 });
  clearSessionCookie(request, response);
  return response;
});
