"use client";

import { Check, LoaderCircle, UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type Ref } from "react";
import { buttonClass } from "@/components/ui/button";
import { FieldError, inputClass } from "@/components/ui/field-error";
import { RequestAlert, useRetryLock } from "@/components/ui/request-alert";
import { playerSchema } from "@/lib/api-schemas";
import { editDraft, isValidPlayerId, type CheckoutDraft } from "@/lib/checkout";
import { postJson, RequestError } from "@/lib/request-error";
import { useCheckoutText } from "./checkout-text";
import { cardClass } from "./layout";
import { StepHeading } from "./step-heading";
import type { DraftStore } from "./use-draft";

const DEBOUNCE_MS = 400;

type PlayerCheck =
  | { readonly status: "idle" | "malformed" | "checking" | "found" | "notFound" }
  | { readonly status: "failed"; readonly error: RequestError };

/** ผลที่แสดงเป็นของ ID ล่าสุดเสมอ: ID เปลี่ยนแล้ว request เก่าถูกยกเลิก และผลเก่าถูกผูกไว้กับ ID เดิม */
export function usePlayerCheck(draft: CheckoutDraft, store: DraftStore) {
  const { playerId, nickname } = draft;
  const [failure, setFailure] = useState<{ playerId: string; error: RequestError } | null>(null);
  /** ID ที่ผู้ใช้กดตรวจเอง ไม่ต้องรอ debounce */
  const [immediateId, setImmediateId] = useState<string | null>(null);

  let check: PlayerCheck;
  if (nickname !== null) check = { status: "found" };
  else if (playerId === "") check = { status: "idle" };
  else if (!isValidPlayerId(playerId)) check = { status: "malformed" };
  else if (failure?.playerId !== playerId) check = { status: "checking" };
  else if (failure.error.apiCode === "PLAYER_NOT_FOUND") check = { status: "notFound" };
  else if (failure.error.apiCode === "VALIDATION_ERROR") check = { status: "malformed" };
  else check = { status: "failed", error: failure.error };

  const checking = check.status === "checking";
  const delay = immediateId === playerId ? 0 : DEBOUNCE_MS;

  useEffect(() => {
    if (!checking) return;
    const controller = new AbortController();
    const verify = async () => {
      try {
        const body = await postJson("/api/player/verify", { playerId }, { signal: controller.signal });
        const { nickname: found } = playerSchema.parse(body);
        if (controller.signal.aborted) return;
        store.update((current) =>
          current.playerId === playerId ? editDraft(current, { nickname: found }) : current,
        );
      } catch (error) {
        if (controller.signal.aborted) return;
        setFailure({ playerId, error: error instanceof RequestError ? error : new RequestError("server") });
      }
    };
    const timer = setTimeout(verify, delay);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [checking, playerId, delay, store]);

  return {
    check,
    /** ตรวจทันที ใช้ลองใหม่หลัง error ได้ด้วย */
    checkNow: () => {
      setFailure(null);
      setImmediateId(playerId);
      store.update((current) => editDraft(current, { nickname: null }));
    },
  };
}

interface PlayerStepProps {
  readonly headingRef: Ref<HTMLHeadingElement>;
  readonly formId: string;
  readonly draft: CheckoutDraft;
  readonly store: DraftStore;
  readonly check: PlayerCheck;
  readonly checkNow: () => void;
  readonly onNext: () => void;
}

export function PlayerStep({ headingRef, formId, draft, store, check, checkNow, onNext }: PlayerStepProps) {
  const { player: t, step1 } = useCheckoutText().checkout;
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  /** ยังพิมพ์ไม่ครบไม่ถือว่าผิด จนกว่าจะออกจากช่องหรือกดตรวจ */
  const [showMalformed, setShowMalformed] = useState(false);
  const [superseded, setSuperseded] = useState(false);
  const locked = useRetryLock(check.status === "failed" ? check.error : null);

  const cannotBecomeValid = /\D/.test(draft.playerId) || draft.playerId.length > 12;
  let fieldError: string | null = null;
  if (check.status === "notFound") fieldError = t.notFound;
  else if (check.status === "malformed" && (showMalformed || cannotBecomeValid)) fieldError = t.invalid;
  else if (check.status === "idle" && showMalformed) fieldError = t.invalid;

  const requireValid = () => {
    if (isValidPlayerId(draft.playerId)) return true;
    setShowMalformed(true);
    inputRef.current?.focus();
    return false;
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (check.status === "found") return onNext();
    if (check.status === "checking" || !requireValid()) return;
    inputRef.current?.focus();
  };

  return (
    <form id={formId} noValidate onSubmit={submit} className={cardClass}>
      <StepHeading ref={headingRef} step={1}>
        {step1}
      </StepHeading>
      <p className="text-small text-secondary">{t.hint}</p>
      <label htmlFor={`${id}-player`} className="mt-5 block text-small font-semibold">
        {t.label}
      </label>
      <div className="mt-1 md:flex md:items-start md:gap-3">
        <div className="min-w-0 flex-1">
          <div className="relative">
            <input
              ref={inputRef}
              id={`${id}-player`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={draft.playerId}
              onChange={(event) => {
                setSuperseded(check.status === "checking");
                setShowMalformed(false);
                const playerId = event.target.value.trim();
                store.update((current) => editDraft(current, { playerId }));
              }}
              onBlur={() => setShowMalformed(draft.playerId !== "")}
              aria-invalid={fieldError ? true : undefined}
              aria-describedby={`${fieldError ? `${id}-error ` : ""}${id}-help`}
              className={`${inputClass} pr-11`}
            />
            {check.status === "checking" && (
              <LoaderCircle aria-hidden className="absolute top-3.5 right-3.5 size-5 animate-spin text-brand-primary" />
            )}
            {check.status === "found" && (
              <Check aria-hidden className="absolute top-3.5 right-3.5 size-5 text-status-completed-fg" />
            )}
          </div>
          {fieldError && <FieldError id={`${id}-error`}>{fieldError}</FieldError>}
          <p id={`${id}-help`} className="mt-1 text-small text-secondary">
            {t.help}
          </p>
        </div>
        <button
          type="button"
          disabled={check.status === "checking" || locked}
          onClick={() => {
            if (requireValid()) checkNow();
          }}
          className={buttonClass("secondary", "md", "max-md:mt-3 max-md:w-full")}
        >
          {t.check}
        </button>
      </div>

      <div role="status">
        {check.status === "checking" && (
          <div className="mt-4 flex items-start gap-3 rounded-md bg-status-processing-bg p-4 text-small text-status-processing-fg">
            <LoaderCircle aria-hidden className="mt-0.5 size-5 shrink-0 animate-spin" />
            <div>
              <p className="font-semibold">{superseded ? t.changed : t.checking}</p>
              {superseded && <p>{t.changedNote}</p>}
            </div>
          </div>
        )}
        {check.status === "found" && (
          <>
            <div className="mt-4 flex items-center gap-4 rounded-md bg-status-completed-bg p-4">
              <span
                aria-hidden
                className="flex size-12 shrink-0 items-center justify-center rounded-full bg-surface text-status-completed-fg"
              >
                <UserRound className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="text-small font-medium text-status-completed-fg">{t.found}</p>
                <p className="text-h3 font-semibold wrap-anywhere">{draft.nickname}</p>
              </div>
            </div>
            <p className="mt-4 text-small text-secondary">{t.foundNote}</p>
          </>
        )}
      </div>
      {check.status === "failed" && (
        <div className="mt-4">
          <RequestAlert key={check.error.serial} error={check.error} />
        </div>
      )}
    </form>
  );
}
