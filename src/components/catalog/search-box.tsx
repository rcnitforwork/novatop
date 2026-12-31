"use client";

import { Search, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useI18n } from "@/i18n/client";
import { MAX_QUERY_LENGTH } from "@/lib/catalog-query";

const DEBOUNCE_MS = 300;

interface SearchBoxProps {
  /** ค่าปัจจุบันใน URL */
  readonly value: string;
  /** continued คือยังพิมพ์ต่อจากคำเดิม ให้แทนที่ประวัติเดิมแทนการเพิ่มรายการใหม่ */
  readonly onSearch: (q: string, continued: boolean) => void;
}

/**
 * ช่องนี้เป็น uncontrolled เพราะระหว่างรอผลของคำก่อนหน้า ผู้ใช้อาจพิมพ์ต่อไปแล้ว
 * จึงเขียนทับข้อความเฉพาะเมื่อ URL เปลี่ยนจากที่อื่น เช่น ปุ่ม Back หรือล้างตัวกรอง
 */
export function SearchBox({ value, onSearch }: SearchBoxProps) {
  const { locale, t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const continuedRef = useRef(false);
  const submittedRef = useRef(value);

  useEffect(() => {
    const resetSession = () => {
      clearTimeout(timerRef.current);
      continuedRef.current = false;
      const input = inputRef.current;
      const q = new URLSearchParams(window.location.search).get("q") ?? "";
      if (input) input.value = q;
      submittedRef.current = q;
    };
    window.addEventListener("popstate", resetSession);
    return () => {
      window.removeEventListener("popstate", resetSession);
      clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const input = inputRef.current;
    if (!input || document.activeElement === input) return;
    input.value = value;
    submittedRef.current = value;
  }, [value]);

  const submit = () => {
    clearTimeout(timerRef.current);
    const q = inputRef.current?.value.trim() ?? "";
    if (q === submittedRef.current) return;
    submittedRef.current = q;
    onSearch(q, continuedRef.current);
    continuedRef.current = true;
  };

  return (
    // action ทำให้กด Enter ค้นหาได้แม้ JavaScript ยังโหลดไม่เสร็จ
    <form
      role="search"
      action={`/${locale}`}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="relative flex-1"
    >
      <Search aria-hidden className="pointer-events-none absolute left-3.5 top-3.5 size-5 text-secondary" />
      <input
        ref={inputRef}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        name="q"
        defaultValue={value}
        maxLength={MAX_QUERY_LENGTH}
        autoComplete="off"
        aria-label={t.catalog.search}
        placeholder={t.catalog.search}
        onChange={() => {
          clearTimeout(timerRef.current);
          timerRef.current = setTimeout(submit, DEBOUNCE_MS);
        }}
        onBlur={() => {
          continuedRef.current = false;
        }}
        className="peer h-12 w-full rounded-md border border-strong bg-surface pl-11 pr-12 placeholder:text-muted hover:border-focus"
      />
      <button
        type="button"
        aria-label={t.catalog.clearSearch}
        onClick={() => {
          if (inputRef.current) inputRef.current.value = "";
          submit();
          inputRef.current?.focus();
        }}
        className="absolute right-0.5 top-0.5 flex size-11 cursor-pointer items-center justify-center rounded-md peer-placeholder-shown:hidden"
      >
        <X aria-hidden className="size-5" />
      </button>
    </form>
  );
}
