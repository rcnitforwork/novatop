"use client";

import { useRef, useState } from "react";
import type { SubmitFailure } from "@/lib/checkout";
import type { OrderDetail } from "@/lib/order";
import { submitOrder, type DraftAccess } from "@/lib/submit-order";

interface UseSubmitOrderOptions {
  readonly draft: DraftAccess;
  readonly onCreated: (order: OrderDetail) => void;
  readonly onFailure: (failure: SubmitFailure) => void;
}

/** กดรัวหรือกด Enter ค้างจะส่งครั้งเดียว ใช้ ref เพราะ state ยังไม่อัปเดตระหว่างคลิกที่ติดกัน */
export function useSubmitOrder({ draft, onCreated, onFailure }: UseSubmitOrderOptions) {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);

  const submit = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    try {
      const result = await submitOrder(draft);
      if (result.type === "created") onCreated(result.order);
      else onFailure(result);
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  };

  return { pending, submit };
}
