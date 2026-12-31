"use client";

import { useEffect, useState } from "react";
import { quoteSchema } from "@/lib/api-schemas";
import { currentQuote, editDraft, type CheckoutDraft } from "@/lib/checkout";
import { couponErrorCodes, type CouponErrorCode } from "@/lib/pricing";
import type { Quote } from "@/lib/quote";
import { postJson, RequestError } from "@/lib/request-error";
import { serverNow } from "@/lib/server-clock";
import type { DraftStore } from "./use-draft";

interface UseQuoteOptions {
  readonly draft: CheckoutDraft;
  readonly store: DraftStore;
  /** คูปองที่ถูกปฏิเสธตอนชำระเงิน อาจมาถึงหลังหน้านี้ render ครั้งแรก จึงห้ามใช้เป็นค่าเริ่มต้นของ state */
  readonly rejectedCoupon: CouponErrorCode | null;
  readonly onRejectionSeen: () => void;
}

/** ขอราคาจาก server ให้ตรงกับวิธีชำระและคูปองที่เลือกอยู่เสมอ เลือกใหม่แล้ว request เก่าถูกยกเลิก */
export function useQuote({ draft, store, rejectedCoupon, onRejectionSeen }: UseQuoteOptions) {
  /** คูปองที่กำลังลอง จะลงใน draft เมื่อ server ยอมรับแล้วเท่านั้น */
  const [candidate, setCandidate] = useState<string | null>(null);
  const [ownCouponError, setOwnCouponError] = useState<CouponErrorCode | null>(null);
  const couponError = ownCouponError ?? rejectedCoupon;
  const clearCouponErrors = () => {
    setOwnCouponError(null);
    if (rejectedCoupon) onRejectionSeen();
  };
  const [failure, setFailure] = useState<{ target: string; error: RequestError } | null>(null);

  const { gameSlug, packageId, paymentMethod } = draft;
  const couponCode = candidate ?? draft.couponCode;
  const quote = currentQuote(draft);
  const target = JSON.stringify([gameSlug, packageId, paymentMethod, couponCode]);
  const error = failure?.target === target ? failure.error : null;
  const loading = (candidate !== null || quote === null) && error === null;

  useEffect(() => {
    if (!loading) return;
    const controller = new AbortController();
    const load = async () => {
      try {
        const body = await postJson(
          "/api/quote",
          { gameSlug, packageId, paymentMethod, couponCode },
          { signal: controller.signal },
        );
        const next: Quote = quoteSchema.parse(body);
        if (controller.signal.aborted) return;
        store.update((current) => editDraft(current, { couponCode: next.couponCode, quote: next }));
        setCandidate(null);
      } catch (caught) {
        if (controller.signal.aborted) return;
        const requestError = caught instanceof RequestError ? caught : new RequestError("server");
        const code = couponErrorCodes.find((item) => item === requestError.apiCode);
        if (!code) {
          setFailure({ target, error: requestError });
          return;
        }
        setOwnCouponError(code);
        setCandidate(null);
        // คูปองเดิมที่เคยใช้ได้กลับใช้ไม่ได้แล้ว ให้เอาออกแล้วขอราคาใหม่
        store.update((current) =>
          current.couponCode === couponCode ? editDraft(current, { couponCode: null, quote: null }) : current,
        );
      }
    };
    void load();
    return () => controller.abort();
  }, [loading, gameSlug, packageId, paymentMethod, couponCode, target, store]);

  // ราคาที่เห็นในขั้นนี้ต้องยังไม่หมดอายุ
  const quoteId = quote?.quoteId;
  const expiresAt = quote?.expiresAt;
  useEffect(() => {
    if (quoteId === undefined || expiresAt === undefined) return;
    const timer = setTimeout(
      () =>
        store.update((current) =>
          current.quote?.quoteId === quoteId ? editDraft(current, { quote: null }) : current,
        ),
      Math.max(0, Date.parse(expiresAt) - serverNow()),
    );
    return () => clearTimeout(timer);
  }, [quoteId, expiresAt, store]);

  return {
    quote,
    loading,
    error,
    couponError,
    applying: candidate !== null && loading,
    applyCoupon: (code: string) => {
      clearCouponErrors();
      setFailure(null);
      setCandidate(code);
    },
    removeCoupon: () => {
      clearCouponErrors();
      setCandidate(null);
      store.update((current) => editDraft(current, { couponCode: null }));
    },
    /** ผู้ใช้เริ่มพิมพ์รหัสใหม่ ให้เลิกลองรหัสเดิมที่ส่งไม่สำเร็จ */
    clearCouponError: () => {
      clearCouponErrors();
      if (error) setCandidate(null);
    },
    retry: () => setFailure(null),
  };
}

export type QuoteState = ReturnType<typeof useQuote>;
