import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  clearAllDrafts,
  draftKey,
  readDraftJson,
  removeDraft,
  subscribeToDrafts,
  writeDraftJson,
} from "./checkout-storage";

/** Object.keys() ต้องคืนเฉพาะ key ที่เก็บไว้ เหมือน Storage ของเบราว์เซอร์ */
function fakeStorage(): Storage {
  const storage = {} as Record<string, string>;
  const methods = {
    getItem: (key: string) => storage[key] ?? null,
    setItem: (key: string, value: string) => void (storage[key] = value),
    removeItem: (key: string) => void delete storage[key],
  };
  for (const [name, value] of Object.entries(methods)) Object.defineProperty(storage, name, { value });
  return storage as unknown as Storage;
}

const key = draftKey("user-1", "game", "package");

beforeEach(() => vi.stubGlobal("window", { sessionStorage: fakeStorage() }));
afterEach(() => {
  clearAllDrafts();
  vi.unstubAllGlobals();
});

it("เขียน อ่าน ลบ และแจ้งผู้ฟัง", () => {
  const listener = vi.fn();
  const unsubscribe = subscribeToDrafts(listener);
  writeDraftJson(key, "1");
  expect(readDraftJson(key)).toBe("1");
  removeDraft(key);
  expect(readDraftJson(key)).toBeNull();
  unsubscribe();
  writeDraftJson(key, "2");
  expect(listener).toHaveBeenCalledTimes(2);
});

it("บัญชีอื่นไม่เห็นข้อมูล และ Logout ลบเฉพาะของ Checkout", () => {
  writeDraftJson(key, "1");
  window.sessionStorage.setItem("other", "keep");
  expect(readDraftJson(draftKey("user-2", "game", "package"))).toBeNull();
  clearAllDrafts();
  expect(readDraftJson(key)).toBeNull();
  expect(window.sessionStorage.getItem("other")).toBe("keep");
});

it("sessionStorage ใช้ไม่ได้ก็ยังทำงานต่อได้จนกว่าจะปิดหน้า", () => {
  const blocked = () => {
    throw new DOMException("denied", "SecurityError");
  };
  vi.stubGlobal("window", { get sessionStorage() { return blocked(); } });
  writeDraftJson(key, "1");
  expect(readDraftJson(key)).toBe("1");
  removeDraft(key);
  expect(readDraftJson(key)).toBeNull();
});
