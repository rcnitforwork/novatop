"use client";

import { useMemo, useSyncExternalStore } from "react";
import { checkoutDraftSchema, createDraft, type CheckoutDraft } from "@/lib/checkout";
import type { DraftAccess } from "@/lib/submit-order";
import { draftKey, readDraftJson, removeDraft, subscribeToDrafts, writeDraftJson } from "./checkout-storage";

function parseDraft(json: string | null, gameSlug: string, packageId: string): CheckoutDraft {
  if (json !== null) {
    try {
      const result = checkoutDraftSchema.safeParse(JSON.parse(json));
      if (result.success) return result.data;
    } catch {
      // ข้อมูลเสียหรือเป็นรูปแบบเก่า เริ่มใหม่
    }
  }
  return createDraft(gameSlug, packageId);
}

export interface DraftStore extends DraftAccess {
  readonly update: (change: (draft: CheckoutDraft) => CheckoutDraft) => void;
  readonly remove: () => void;
}

/** draft เป็น undefined ตอน render ที่ server และตอน hydrate เพราะยังอ่าน sessionStorage ไม่ได้ */
export function useDraft(
  accountId: string,
  gameSlug: string,
  packageId: string,
): { readonly draft: CheckoutDraft | undefined; readonly store: DraftStore } {
  const key = draftKey(accountId, gameSlug, packageId);
  const json = useSyncExternalStore(
    subscribeToDrafts,
    () => readDraftJson(key),
    () => undefined,
  );
  const draft = useMemo(
    () => (json === undefined ? undefined : parseDraft(json, gameSlug, packageId)),
    [json, gameSlug, packageId],
  );
  const store = useMemo<DraftStore>(() => {
    // อ่านจากที่เก็บทุกครั้ง ไม่ใช้ค่าจาก render ซึ่งอาจเก่าเมื่อ request ตอบกลับมา
    const read = () => parseDraft(readDraftJson(key), gameSlug, packageId);
    const write = (next: CheckoutDraft) => writeDraftJson(key, JSON.stringify(next));
    return {
      read,
      write,
      update: (change) => write(change(read())),
      remove: () => removeDraft(key),
    };
  }, [key, gameSlug, packageId]);
  return { draft, store };
}
