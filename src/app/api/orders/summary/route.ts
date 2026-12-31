import { NextResponse } from "next/server";
import { apiRoute } from "@/server/http";
import { getOrderSummary } from "@/server/services/order-summary";
import { requireSession } from "@/server/session";

/** เพิ่มจากโจทย์: ข้อมูลกราฟ เพื่อไม่ให้เบราว์เซอร์ต้องโหลดออเดอร์ทั้งหมดมารวมเอง */
export const GET = apiRoute(async (request) => NextResponse.json(await getOrderSummary(requireSession(request))));
