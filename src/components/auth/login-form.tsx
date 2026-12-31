"use client";

import { Info } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { FieldError, inputClass } from "@/components/ui/field-error";
import { RequestAlert, useRetryLock } from "@/components/ui/request-alert";
import { SubmitButton } from "@/components/ui/submit-button";
import { useCountdown } from "@/components/ui/use-countdown";
import { useI18n } from "@/i18n/client";
import type { Dictionary } from "@/i18n/dictionaries/th";
import { fillTemplate, formatNumber } from "@/i18n/format";
import { postJson, RequestError } from "@/lib/request-error";
import { serverNow } from "@/lib/server-clock";
import { OTP_LENGTH, OtpInput } from "./otp-input";

const RESEND_SECONDS = 60;
const linkClass =
  "cursor-pointer text-small font-semibold text-brand-primary underline underline-offset-4 disabled:cursor-not-allowed disabled:text-muted disabled:no-underline";

/** ตรวจคร่าวๆ เพื่อตอบทันที server ตรวจจริงอีกครั้ง */
const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

interface LoginFormProps {
  readonly text: Dictionary["login"];
  /** ผ่านการตรวจจาก redirectAfterLogin() แล้ว */
  readonly redirectTo: string;
}

interface SentCode {
  readonly email: string;
  /** เวลาที่ขอรหัสใหม่ได้ ตามเวลา server */
  readonly resendAt: number;
}

export function LoginForm({ text, redirectTo }: LoginFormProps) {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<SentCode | null>(null);

  return sent ? (
    <OtpStep text={text} sent={sent} onSent={setSent} onChangeEmail={() => setSent(null)} redirectTo={redirectTo} />
  ) : (
    <EmailStep text={text} email={email} onEmailChange={setEmail} onSent={setSent} />
  );
}

/** ไม่ลองใหม่ให้เอง เพราะการขอรหัสซ้ำมีผลกับช่วงเวลารอ */
async function sendCode(email: string): Promise<SentCode> {
  let seconds = RESEND_SECONDS;
  try {
    await postJson("/api/auth/otp/request", { email }, { retries: 0 });
  } catch (error) {
    // ยังอยู่ในช่วงรอ แปลว่าเพิ่งส่งรหัสไป เช่น refresh หน้านี้ ให้กรอกรหัสเดิมต่อได้เลย
    if (!(error instanceof RequestError) || error.apiCode !== "OTP_COOLDOWN") throw error;
    seconds = error.retryAfterSeconds ?? RESEND_SECONDS;
  }
  return { email, resendAt: serverNow() + seconds * 1000 };
}

function toRequestError(error: unknown): RequestError {
  return error instanceof RequestError ? error : new RequestError("server");
}

interface EmailStepProps {
  readonly text: Dictionary["login"];
  readonly email: string;
  readonly onEmailChange: (email: string) => void;
  readonly onSent: (sent: SentCode) => void;
}

function EmailStep({ text, email, onEmailChange, onSent }: EmailStepProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const locked = useRetryLock(error);

  const rejectEmail = () => {
    setInvalid(true);
    inputRef.current?.focus();
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || locked) return;
    setError(null);
    const value = email.trim();
    if (!looksLikeEmail(value)) return rejectEmail();

    setPending(true);
    try {
      onSent(await sendCode(value));
    } catch (caught) {
      const failure = toRequestError(caught);
      if (failure.apiCode === "VALIDATION_ERROR") rejectEmail();
      else setError(failure);
    } finally {
      setPending(false);
    }
  };

  return (
    <form noValidate onSubmit={submit}>
      <h1 className="text-h2 font-bold">{text.title}</h1>
      <p className="text-secondary">{text.subtitle}</p>
      <label htmlFor={`${id}-email`} className="mt-6 block text-small font-semibold">
        {text.email}
      </label>
      <input
        ref={inputRef}
        id={`${id}-email`}
        name="email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(event) => {
          onEmailChange(event.target.value);
          setInvalid(false);
        }}
        aria-invalid={invalid || undefined}
        aria-describedby={`${id}-${invalid ? "error" : "hint"}`}
        className={`${inputClass} mt-1`}
      />
      {invalid ? (
        <FieldError id={`${id}-error`}>{text.emailInvalid}</FieldError>
      ) : (
        <p id={`${id}-hint`} className="mt-1 text-small text-secondary">
          {text.emailHint}
        </p>
      )}
      <div className="mt-6 space-y-4">
        {error && <RequestAlert key={error.serial} error={error} />}
        <SubmitButton pending={pending} locked={locked} pendingLabel={text.sending} className="w-full">
          {text.send}
        </SubmitButton>
      </div>
    </form>
  );
}

interface OtpStepProps {
  readonly text: Dictionary["login"];
  readonly sent: SentCode;
  readonly onSent: (sent: SentCode) => void;
  readonly onChangeEmail: () => void;
  readonly redirectTo: string;
}

function OtpStep({ text, sent, onSent, onChangeEmail, redirectTo }: OtpStepProps) {
  const { locale } = useI18n();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [otp, setOtp] = useState("");
  const [pending, setPending] = useState<"verify" | "resend" | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [error, setError] = useState<RequestError | null>(null);
  const [resent, setResent] = useState(false);
  const locked = useRetryLock(error);
  const waitSeconds = useCountdown(sent.resendAt);

  useEffect(() => inputRef.current?.focus(), []);

  const rejectOtp = (message: string) => {
    setFieldError(message);
    inputRef.current?.focus();
    inputRef.current?.select();
  };

  const verify = async (event: FormEvent) => {
    event.preventDefault();
    if (pending || locked) return;
    setError(null);
    if (otp.length !== OTP_LENGTH) return rejectOtp(text.otpIncomplete);

    setPending("verify");
    try {
      await postJson("/api/auth/otp/verify", { email: sent.email, otp }, { retries: 0 });
      // โหลดใหม่ทั้งหน้า เพื่อให้ Header และข้อมูลที่ cache ไว้ก่อน Login อัปเดตพร้อมกัน
      window.location.replace(redirectTo);
      return;
    } catch (caught) {
      const failure = toRequestError(caught);
      switch (failure.apiCode) {
        case "OTP_INCORRECT":
          rejectOtp(text.otpIncorrect);
          break;
        case "OTP_LOCKED":
          rejectOtp(text.otpLocked);
          break;
        case "OTP_EXPIRED":
          rejectOtp(text.otpExpired);
          break;
        default:
          setError(failure);
      }
    }
    setPending(null);
  };

  const resend = async () => {
    if (pending) return;
    setPending("resend");
    setError(null);
    setResent(false);
    try {
      onSent(await sendCode(sent.email));
      setOtp("");
      setFieldError(null);
      setResent(true);
      inputRef.current?.focus();
    } catch (caught) {
      setError(toRequestError(caught));
    }
    setPending(null);
  };

  return (
    <form noValidate onSubmit={verify}>
      <h1 className="text-h2 font-bold">{text.otpTitle}</h1>
      <p className="text-secondary wrap-anywhere">{fillTemplate(text.otpSent, { email: sent.email })}</p>
      <button type="button" onClick={onChangeEmail} className={`${linkClass} mt-2 min-h-6`}>
        {text.changeEmail}
      </button>
      <label htmlFor={`${id}-otp`} className="mt-6 block text-small font-semibold">
        {text.otp}
      </label>
      <OtpInput
        ref={inputRef}
        id={`${id}-otp`}
        value={otp}
        onChange={(value) => {
          setOtp(value);
          setFieldError(null);
        }}
        invalid={fieldError !== null}
        describedBy={fieldError ? `${id}-error` : `${id}-test-mode`}
      />
      {fieldError && <FieldError id={`${id}-error`}>{fieldError}</FieldError>}
      <p
        id={`${id}-test-mode`}
        className="mt-6 flex items-center gap-2.5 rounded-md border border-dashed border-strong px-3 py-2 text-small text-secondary"
      >
        <Info aria-hidden className="size-5 shrink-0" />
        <span>
          {text.testMode} <span className="price font-semibold text-primary">123456</span>
        </span>
      </p>
      <div className="mt-6 space-y-4">
        {error && <RequestAlert key={error.serial} error={error} />}
        <SubmitButton
          pending={pending === "verify"}
          locked={locked}
          pendingLabel={text.verifying}
          className="w-full"
        >
          {text.verify}
        </SubmitButton>
      </div>
      <p className="mt-6 text-center">
        <button type="button" onClick={resend} disabled={waitSeconds > 0 || locked} className={`${linkClass} min-h-6`}>
          {waitSeconds > 0
            ? fillTemplate(text.resendIn, { seconds: formatNumber(waitSeconds, locale) })
            : text.resend}
        </button>
      </p>
      <p role="status" className="sr-only">
        {resent && text.resent}
      </p>
    </form>
  );
}
