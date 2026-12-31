import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as createOrder } from "@/app/api/orders/route";
import { checkoutDraftSchema, createDraft, editDraft, type CheckoutDraft } from "@/lib/checkout";
import { submitOrder } from "@/lib/submit-order";
import { createSession, type Session } from "../session";
import { signToken } from "../signing";
import { getStore } from "../store";
import { apiRequest, setupApiTest } from "../testing";
import { createQuote, readQuote } from "./quote";

/** ต่อโค้ดฝั่งเบราว์เซอร์เข้ากับ Route Handler จริง เพื่อพิสูจน์ว่า Idempotency-Key ทำงานตรงกันทั้งสองฝั่ง */

setupApiTest();

const EMAIL = "mint@example.com";
const ITEM = { gameSlug: "starfall-legends", packageId: "" };
let session: Session;
let sentKeys: string[];
/** ทำให้คำตอบหาย ทั้งที่ server ประมวลผลแล้ว */
let dropResponses: number;

beforeEach(async () => {
  const { seedGames } = await import("../seed/games");
  const game = seedGames.find(({ slug }) => slug === ITEM.gameSlug);
  ITEM.packageId = game?.packages.find(({ price }) => price === 99900)?.id ?? "";
  session = createSession(EMAIL);
  sentKeys = [];
  dropResponses = 0;
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const headers = init.headers as Record<string, string>;
    sentKeys.push(headers["Idempotency-Key"]);
    const request: NextRequest = apiRequest("POST", url, { body: init.body, headers, as: EMAIL });
    const response = await createOrder(request, undefined);
    if (dropResponses > 0) {
      dropResponses -= 1;
      throw new TypeError("Failed to fetch");
    }
    return response;
  });
  return () => vi.unstubAllGlobals();
});

async function readyDraft(couponCode: string | null = null) {
  const quote = await createQuote({ ...ITEM, paymentMethod: "CARD", couponCode }, session);
  let draft: CheckoutDraft = {
    ...createDraft(ITEM.gameSlug, ITEM.packageId),
    playerId: "12345689",
    nickname: "MintStar",
    paymentMethod: "CARD",
    couponCode,
    quote,
  };
  return {
    read: () => draft,
    // ผ่าน JSON เหมือนเก็บใน sessionStorage แล้ว refresh
    write: (next: CheckoutDraft) => {
      draft = checkoutDraftSchema.parse(JSON.parse(JSON.stringify(next)));
    },
  };
}

const orderCount = async () => (await getStore().listOrders(session.userId)).length;

it("คำตอบหายแล้วส่งซ้ำ: key เดิม ได้ออเดอร์เดียว", async () => {
  const draft = await readyDraft();
  dropResponses = 1;
  expect(await submitOrder(draft)).toMatchObject({ type: "unknown", error: { kind: "network" } });
  expect(await orderCount()).toBe(1);
  // ผู้ใช้แก้อะไรระหว่างนี้ไม่ได้
  draft.write(editDraft(draft.read(), { paymentMethod: "WALLET" }));

  expect(await submitOrder(draft)).toMatchObject({ type: "created", order: { paymentMethod: "CARD" } });
  expect(new Set(sentKeys).size).toBe(1);
  expect(await orderCount()).toBe(1);
});

it("คำตอบหาย แล้วราคาขึ้น: ยังได้ออเดอร์เดิมที่ราคาเดิม ไม่ใช่ PRICE_CHANGED", async () => {
  const draft = await readyDraft();
  dropResponses = 1;
  await submitOrder(draft);
  await getStore().bumpPrices();
  expect(await submitOrder(draft)).toMatchObject({ type: "created", order: { total: 102398 } });
  expect(await orderCount()).toBe(1);
});

describe("ได้ quote ใหม่: ใช้ key ใหม่และไม่ชน 409/422", () => {
  it("ยืนยันราคาใหม่หลัง PRICE_CHANGED", async () => {
    const draft = await readyDraft("SAVE10");
    await getStore().bumpPrices();
    const changed = await submitOrder(draft);
    if (changed.type !== "priceChanged") throw new Error(changed.type);
    expect([changed.oldPrice.total, changed.newPrice.total]).toEqual([97273, 102392]);
    expect(await orderCount()).toBe(0);

    draft.write(editDraft(draft.read(), { quote: changed.quote }));
    expect(await submitOrder(draft)).toMatchObject({ type: "created", order: { total: 102392 } });
    expect(new Set(sentKeys).size).toBe(2);
    expect(await orderCount()).toBe(1);
  });

  const expireQuote = async (draft: Awaited<ReturnType<typeof readyDraft>>) => {
    const { quote } = draft.read();
    if (!quote) throw new Error("no quote");
    const quoteId = signToken("quote", readQuote(quote.quoteId).quote, Date.now() - 1);
    draft.write({ ...draft.read(), quote: { ...quote, quoteId } });
  };

  it("QUOTE_EXPIRED ยอดเท่าเดิม: ต่ออายุให้เองและได้ออเดอร์เดียว", async () => {
    const draft = await readyDraft();
    await expireQuote(draft);
    expect(await submitOrder(draft)).toMatchObject({ type: "created", order: { total: 102398 } });
    expect(new Set(sentKeys).size).toBe(2);
    expect(await orderCount()).toBe(1);
  });

  it("QUOTE_EXPIRED และราคาเปลี่ยน: ต้องยืนยันก่อนเสมอ", async () => {
    const draft = await readyDraft();
    await expireQuote(draft);
    await getStore().bumpPrices();
    expect((await submitOrder(draft)).type).toBe("priceChanged");
    expect(await orderCount()).toBe(0);
  });
});

it("ONEUSE ครั้งที่สองถูกปฏิเสธโดยไม่สร้างออเดอร์", async () => {
  const [first, second] = [await readyDraft("ONEUSE"), await readyDraft("ONEUSE")];
  expect((await submitOrder(first)).type).toBe("created");
  expect(await submitOrder(second)).toEqual({ type: "couponRejected", code: "COUPON_ALREADY_USED" });
  expect(await orderCount()).toBe(1);
  expect(second.read()).toMatchObject({ couponCode: null, attempt: null, playerId: "12345689" });
});
