"use client";

import { Copy } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/ui/button";
import { useCheckoutText } from "./checkout-text";

export function TopupCode({ code }: { code: string }) {
  const { payment: t } = useCheckoutText().checkout;
  const [result, setResult] = useState<"copied" | "copyFailed" | null>(null);

  const copy = async () => {
    setResult(null);
    const ok = await navigator.clipboard.writeText(code).then(
      () => true,
      () => false,
    );
    setResult(ok ? "copied" : "copyFailed");
  };

  return (
    <div className="mt-4 rounded-md border border-dashed border-strong p-4">
      <p className="text-small text-secondary">{t.topupCode}</p>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-h3 font-semibold select-all">{code}</p>
        <button type="button" onClick={copy} className={buttonClass("secondary", "sm")}>
          <Copy aria-hidden className="size-4" />
          {t.copy}
        </button>
      </div>
      <p role="status" className="text-small text-secondary">
        {result && t[result]}
      </p>
    </div>
  );
}
