"use client";

import { Search, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { FieldError } from "@/components/ui/field-error";
import { parseOrderSearch, type OrderSearch as SearchResult } from "@/lib/order-query";
import { useOrdersText } from "./orders-text";

const DEBOUNCE_MS = 300;
const MAX_LENGTH = 40;

type Problem = Extract<SearchResult, { ok: false }>["reason"];

interface OrderSearchProps {
  /** ค่าปัจจุบันใน URL */
  readonly value: string;
  /** continued คือยังพิมพ์ต่อจากคำเดิม ให้แทนที่ประวัติเดิมแทนการเพิ่มรายการใหม่ */
  readonly onSearch: (q: string, continued: boolean) => void;
}

/**
 * ค่าที่อาจเป็น Player ID ไม่ถูกส่งออกจากช่องนี้เลย ทั้ง URL และ API
 * input จึงไม่มี `name` และ form ไม่มี `action` เพื่อไม่ให้เบราว์เซอร์ใส่ค่าลง URL เองเมื่อ JavaScript ยังไม่พร้อม
 */
export function OrderSearch({ value, onSearch }: OrderSearchProps) {
  const { search: t } = useOrdersText().orders;
  const [problem, setProblem] = useState<Problem | null>(null);
  const errorId = useId();
  const hintId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const continuedRef = useRef(false);
  const submittedRef = useRef(value);

  useEffect(() => {
    const resetSession = () => {
      clearTimeout(timerRef.current);
      continuedRef.current = false;
      const search = parseOrderSearch(new URLSearchParams(window.location.search).get("q") ?? "");
      submittedRef.current = search.ok ? search.q : "";
      if (inputRef.current) inputRef.current.value = submittedRef.current;
      setProblem(null);
    };
    window.addEventListener("popstate", resetSession);
    return () => {
      window.removeEventListener("popstate", resetSession);
      clearTimeout(timerRef.current);
    };
  }, []);

  useEffect(() => {
    const input = inputRef.current;
    // ค่าเดียวกับที่ช่องนี้เพิ่งส่งไป ไม่ต้องเขียนทับสิ่งที่ผู้ใช้พิมพ์อยู่
    if (!input || value === submittedRef.current) return;
    input.value = value;
    submittedRef.current = value;
  }, [value]);

  const submit = () => {
    clearTimeout(timerRef.current);
    const result = parseOrderSearch(inputRef.current?.value ?? "");
    setProblem(result.ok ? null : result.reason);
    // พิมพ์ต่อจนเข้าข่าย Player ID ต้องเอาเลขท่อนแรกที่เคยค้นออกจาก URL ด้วย
    const q = result.ok ? result.q : "";
    if (q === submittedRef.current) return;
    submittedRef.current = q;
    onSearch(q, continuedRef.current);
    continuedRef.current = true;
  };

  return (
    <form
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      className="min-w-0 flex-1 md:max-table:basis-full"
    >
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3.5 top-3.5 size-5 text-secondary" />
        <input
          ref={inputRef}
          type="text"
          enterKeyHint="search"
          defaultValue={value}
          maxLength={MAX_LENGTH}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          aria-label={t.label}
          aria-invalid={problem !== null}
          aria-describedby={problem ? errorId : hintId}
          placeholder={t.placeholder}
          onChange={() => {
            clearTimeout(timerRef.current);
            timerRef.current = setTimeout(submit, DEBOUNCE_MS);
          }}
          onBlur={() => {
            continuedRef.current = false;
          }}
          className="peer h-12 w-full rounded-md border border-strong bg-surface pl-11 pr-12 placeholder:text-muted hover:border-focus aria-invalid:border-status-failed-fg"
        />
        <button
          type="button"
          aria-label={t.clear}
          onClick={() => {
            if (inputRef.current) inputRef.current.value = "";
            submit();
            inputRef.current?.focus();
          }}
          className="absolute right-0.5 top-0.5 flex size-11 cursor-pointer items-center justify-center rounded-md peer-placeholder-shown:hidden"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
      {problem ? (
        <FieldError id={errorId}>{t[problem]}</FieldError>
      ) : (
        <p id={hintId} className="sr-only">
          {t.hint}
        </p>
      )}
    </form>
  );
}
