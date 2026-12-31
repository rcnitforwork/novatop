import { z } from "zod";
import { ApiError } from "../http";
import { createSession, type Session } from "../session";
import { getStore } from "../store";

/** รหัสจำลองที่โจทย์กำหนด */
const MOCK_OTP = "123456";
const OTP_TTL_SECONDS = 5 * 60;
const RESEND_COOLDOWN_SECONDS = 30;
const MAX_ATTEMPTS = 5;

/** ทำให้ Mint@Example.com และ mint@example.com เป็นบัญชีเดียวกัน */
const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const otpRequestSchema = z.object({ email: emailSchema });
export const otpVerifySchema = z.object({
  email: emailSchema,
  otp: z.string().regex(/^\d{6}$/),
});

export interface OtpRequested {
  readonly expiresInSeconds: number;
  readonly resendAfterSeconds: number;
}

export async function requestOtp({
  email,
}: z.infer<typeof otpRequestSchema>): Promise<OtpRequested> {
  const { userId } = createSession(email);
  const result = await getStore().startOtp(userId, OTP_TTL_SECONDS, RESEND_COOLDOWN_SECONDS);
  if (!result.ok) {
    throw new ApiError(429, "OTP_COOLDOWN", "Wait before requesting another code", {
      retryAfterSeconds: result.retryAfterSeconds,
    });
  }
  return { expiresInSeconds: OTP_TTL_SECONDS, resendAfterSeconds: RESEND_COOLDOWN_SECONDS };
}

export async function verifyOtp({
  email,
  otp,
}: z.infer<typeof otpVerifySchema>): Promise<Session> {
  const session = createSession(email);
  const result = await getStore().attemptOtp(session.userId, otp === MOCK_OTP, MAX_ATTEMPTS);
  switch (result.outcome) {
    case "accepted":
      return session;
    case "wrong":
      throw new ApiError(401, "OTP_INCORRECT", "The code is incorrect", {
        details: { attemptsLeft: result.attemptsLeft },
      });
    case "locked":
      throw new ApiError(403, "OTP_LOCKED", "Too many incorrect attempts. Request a new code");
    case "missing":
      throw new ApiError(410, "OTP_EXPIRED", "The code has expired. Request a new code");
  }
}
