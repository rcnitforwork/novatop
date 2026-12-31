import { NextResponse } from "next/server";
import { apiRoute } from "@/server/http";
import { simulatePayment } from "@/server/services/orders";
import { requireSession } from "@/server/session";

interface Context {
  params: Promise<{ id: string }>;
}

/** นอกเหนือจากโจทย์: ปุ่มจำลองการสแกน QR ของ PromptPay */
export const POST = apiRoute<Context>(async (request, { params }) =>
  NextResponse.json(await simulatePayment(requireSession(request), (await params).id)),
);
