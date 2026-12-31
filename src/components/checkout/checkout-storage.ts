/**
 * ข้อมูล Checkout ที่กรอกค้างไว้ อยู่ใน sessionStorage จึงไม่หายเมื่อ refresh และหายเมื่อปิดแท็บ
 * มี Player ID เต็ม จึงห้ามย้ายไปไว้ใน URL และต้องลบเมื่อ Logout
 * ไฟล์นี้ถูกใช้ใน Header ด้วย จึงห้าม import Zod
 */

const PREFIX = "novatop:checkout:";

/** ใช้แทนเมื่อเบราว์เซอร์ปิด sessionStorage ไว้หรือพื้นที่เต็ม */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

/** แยกตามบัญชี เพื่อไม่ให้คนที่ Login ต่อในแท็บเดียวกันเห็น Player ID ของคนก่อน */
export function draftKey(accountId: string, gameSlug: string, packageId: string): string {
  return `${PREFIX}${accountId}:${gameSlug}:${packageId}`;
}

export function readDraftJson(key: string): string | null {
  const fallback = memory.get(key);
  if (fallback !== undefined) return fallback;
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function notify(): void {
  for (const listener of listeners) listener();
}

export function writeDraftJson(key: string, json: string): void {
  try {
    window.sessionStorage.setItem(key, json);
    memory.delete(key);
  } catch {
    memory.set(key, json);
  }
  notify();
}

export function removeDraft(key: string): void {
  memory.delete(key);
  try {
    window.sessionStorage.removeItem(key);
  } catch {
    // ไม่มีข้อมูลให้ลบ
  }
  notify();
}

export function clearAllDrafts(): void {
  memory.clear();
  try {
    for (const key of Object.keys(window.sessionStorage)) {
      if (key.startsWith(PREFIX)) window.sessionStorage.removeItem(key);
    }
  } catch {
    // ไม่มีข้อมูลให้ลบ
  }
  notify();
}

export function subscribeToDrafts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
