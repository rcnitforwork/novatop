import { randomUUID } from "node:crypto";
import { expect, type Locator, type Page } from "@playwright/test";
import { th } from "@/i18n/dictionaries/th";
import { checkoutHref } from "@/lib/checkout-item";
import { DEV_KEY } from "./env";

export const PLAYER_ID = "12345689";
/** จำนวนออเดอร์ตัวอย่างที่ทุกบัญชีมีตั้งแต่ต้น */
export const SEED_ORDERS = 10_000;
export const STARFALL = { slug: "starfall-legends", packageId: "1200-crystals" };

export const newEmail = () => `e2e-${randomUUID()}@example.com`;

/** Login ผ่าน API สำหรับเทสต์ที่ไม่ได้ตรวจหน้า Login แต่ละเทสต์ใช้บัญชีใหม่ */
export async function login(page: Page): Promise<void> {
  const email = newEmail();
  const requested = await page.request.post("/api/auth/otp/request", { data: { email } });
  expect(requested.ok()).toBe(true);
  const verified = await page.request.post("/api/auth/otp/verify", { data: { email, otp: "123456" } });
  expect(verified.ok()).toBe(true);
}

export async function countOrders(page: Page): Promise<number> {
  const response = await page.request.get("/api/orders?limit=1");
  expect(response.ok()).toBe(true);
  const { total } = (await response.json()) as { total: number };
  return total;
}

export async function devPost(page: Page, action: string, params: Record<string, string> = {}): Promise<void> {
  const query = new URLSearchParams({ ...params, key: DEV_KEY });
  const response = await page.request.post(`/api/__dev/${action}?${query}`);
  expect(response.ok()).toBe(true);
}

export const nextButton = (page: Page, step: number): Locator =>
  page.getByRole("button", { name: th.checkout.goToStep.replace("{step}", String(step)) });

export const payButton = (page: Page): Locator => page.getByRole("button", { name: th.checkout.review.pay });

export async function fillPlayer(page: Page): Promise<void> {
  await page.getByLabel(th.checkout.player.label, { exact: true }).fill(PLAYER_ID);
  await expect(page.getByText(th.checkout.player.found)).toBeVisible();
}

interface CheckoutOptions {
  readonly method?: keyof typeof th.paymentMethod;
  readonly coupon?: string;
}

/** ทำขั้นที่ 1–2 จนถึงหน้าตรวจสอบก่อนชำระเงิน */
export async function goToReview(page: Page, { method = "CARD", coupon }: CheckoutOptions = {}): Promise<void> {
  await page.goto(checkoutHref("th", STARFALL.slug, STARFALL.packageId));
  await fillPlayer(page);
  await nextButton(page, 2).click();
  await choosePayment(page, { method, coupon });
}

export async function choosePayment(page: Page, { method = "CARD", coupon }: CheckoutOptions): Promise<void> {
  await page.getByRole("radio", { name: th.paymentMethod[method].name }).check();
  if (coupon) {
    await page.getByLabel(th.checkout.coupon.label).fill(coupon);
    await page.getByRole("button", { name: th.checkout.coupon.apply }).click();
    await expect(page.getByText(th.checkout.coupon.applied)).toBeVisible();
  }
  await nextButton(page, 3).click();
  await expect(payButton(page)).toBeEnabled();
}

export const summary = (page: Page): Locator =>
  page.getByRole("complementary", { name: th.checkout.summary.title });

/** สร้างออเดอร์ PromptPay ผ่าน API ซึ่งจะรอชำระอยู่จนกว่าจะมีคำสั่งเปลี่ยนสถานะ */
export async function createPendingOrder(page: Page): Promise<string> {
  const item = {
    gameSlug: STARFALL.slug,
    packageId: STARFALL.packageId,
    paymentMethod: "PROMPTPAY",
    couponCode: null,
  };
  const quoted = await page.request.post("/api/quote", { data: item });
  expect(quoted.ok()).toBe(true);
  const { quoteId } = (await quoted.json()) as { quoteId: string };
  const created = await page.request.post("/api/orders", {
    data: { ...item, quoteId, playerId: PLAYER_ID },
    headers: { "Idempotency-Key": randomUUID() },
  });
  expect(created.status()).toBe(201);
  const { id } = (await created.json()) as { id: string };
  return id;
}

export async function orderStatus(page: Page, id: string): Promise<string> {
  const response = await page.request.get(`/api/orders/${id}`);
  expect(response.ok()).toBe(true);
  const { status } = (await response.json()) as { status: string };
  return status;
}

export const setStatus = (page: Page, id: string, status: keyof typeof th.orderStatus) =>
  devPost(page, "set-status", { id, status });
