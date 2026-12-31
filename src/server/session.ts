import type { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError } from "./http";
import { pseudonymize, signToken, verifyToken } from "./signing";

export const SESSION_COOKIE = "novatop_session";
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

const sessionSchema = z.object({ userId: z.string().min(1), email: z.string().min(1) });
export type Session = z.infer<typeof sessionSchema>;

/** userId คำนวณจากอีเมล จึงได้ค่าเดิมทุกเครื่อง และไม่ต้องเก็บอีเมลใน Redis */
export function createSession(email: string): Session {
  return { userId: pseudonymize(email), email };
}

/** รับค่า cookie ตรงๆ เพื่อให้ Server Component ใช้ได้ด้วย */
export function parseSession(cookieValue: string | undefined): Session | null {
  if (!cookieValue) return null;
  const result = verifyToken("session", cookieValue, sessionSchema);
  return result.ok && !result.expired ? result.data : null;
}

export function readSession(request: NextRequest): Session | null {
  return parseSession(request.cookies.get(SESSION_COOKIE)?.value);
}

export function requireSession(request: NextRequest): Session {
  const session = readSession(request);
  if (!session) throw new ApiError(401, "UNAUTHENTICATED", "Login is required");
  return session;
}

/** ดูจาก request ไม่ใช่ NODE_ENV เพราะ next start ในเครื่องเป็น production แต่ใช้ HTTP */
function isHttps(request: NextRequest): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0].trim();
  return (forwarded ?? request.nextUrl.protocol.replace(":", "")) === "https";
}

function writeCookie(request: NextRequest, response: NextResponse, value: string, maxAge: number) {
  response.cookies.set(SESSION_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttps(request),
    path: "/",
    maxAge,
  });
}

export function setSessionCookie(
  request: NextRequest,
  response: NextResponse,
  session: Session,
): void {
  const token = signToken("session", session, Date.now() + SESSION_TTL_SECONDS * 1000);
  writeCookie(request, response, token, SESSION_TTL_SECONDS);
}

export function clearSessionCookie(request: NextRequest, response: NextResponse): void {
  writeCookie(request, response, "", 0);
}
