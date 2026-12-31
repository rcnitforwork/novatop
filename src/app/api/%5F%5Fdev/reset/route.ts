import { NextResponse } from "next/server";
import { apiRoute } from "@/server/http";
import { requireDevKey } from "@/server/services/dev";
import { getStore } from "@/server/store";

/** นอกเหนือจากโจทย์: คืนข้อมูลทั้งหมดเป็นค่าเริ่มต้นก่อนตรวจหรือก่อนรัน E2E */
export const POST = apiRoute(
  async (request) => {
    requireDevKey(request);
    await getStore().reset();
    return NextResponse.json({ reset: true });
  },
  { chaos: false },
);
