import { expect, test, type Page, type Request } from "@playwright/test";
import { th } from "@/i18n/dictionaries/th";
import {
  choosePayment,
  countOrders,
  fillPlayer,
  goToReview,
  login,
  newEmail,
  nextButton,
  payButton,
  SEED_ORDERS,
  summary,
} from "./helpers";

const isOrderPost = (request: Request) =>
  request.method() === "POST" && new URL(request.url()).pathname === "/api/orders";

/** Idempotency-Key ของทุกครั้งที่หน้าเว็บส่งคำสั่งซื้อ */
function recordOrderKeys(page: Page): string[] {
  const keys: string[] = [];
  page.on("request", (request) => {
    if (isOrderPost(request)) keys.push(request.headers()["idempotency-key"]);
  });
  return keys;
}

const completed = (page: Page) => page.getByRole("heading", { name: th.checkout.payment.completed.title });

test("ค้นหาเกม → Login → ชำระด้วยบัตรและคูปองจนเติมสำเร็จ", async ({ page }) => {
  await page.goto("/th");
  await page.getByRole("textbox", { name: th.catalog.search }).fill("starfall");
  await expect(page).toHaveURL(/q=starfall/);
  await page.getByRole("link", { name: /Starfall Legends/ }).first().click();

  await expect(page.getByRole("radio", { name: /3,800 Crystals/ })).toBeDisabled();
  await page.getByRole("radio", { name: /1,200 Crystals/ }).check();
  await page.getByRole("link", { name: th.game.checkout }).first().click();

  // ยังไม่ Login จึงถูกพาไปหน้า Login แล้วกลับมาที่แพ็กเกจเดิม
  await expect(page).toHaveURL(/\/th\/login\?/);
  await page.getByLabel(th.login.email).fill(newEmail());
  await page.getByRole("button", { name: th.login.send }).click();
  await page.getByLabel(th.login.otp, { exact: true }).fill("123456");
  await page.getByRole("button", { name: th.login.verify }).click();
  await expect(page).toHaveURL(/\/th\/checkout\?.*1200-crystals/);

  await fillPlayer(page);
  await nextButton(page, 2).click();
  await choosePayment(page, { method: "CARD", coupon: "SAVE10" });

  // ตัวอย่างในโจทย์ข้อ 3.1
  for (const amount of ["999.00", "50.00", "949.00", "23.73", "972.73", "63.64"]) {
    await expect(summary(page)).toContainText(amount);
  }
  await payButton(page).click();

  await expect(completed(page)).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/)).toBeVisible();
  await expect(summary(page)).toContainText("972.73");
  expect(page.url()).not.toContain("12345689");

  await page.reload();
  await expect(completed(page)).toBeVisible();
  expect(await countOrders(page)).toBe(SEED_ORDERS + 1);
});

test("PromptPay แสดง QR พร้อมเวลานับถอยหลัง และสำเร็จหลังจำลองการสแกน", async ({ page }) => {
  await login(page);
  await goToReview(page, { method: "PROMPTPAY" });
  await payButton(page).click();

  await expect(page.getByText(/^1[45]:\d{2}$/)).toBeVisible();
  await page.getByRole("button", { name: th.checkout.payment.simulate }).click();
  await expect(completed(page)).toBeVisible({ timeout: 30_000 });
});

test("คลิกรัวและกด Enter ซ้ำได้ออเดอร์เดียว", async ({ page }) => {
  await login(page);
  const keys = recordOrderKeys(page);
  await goToReview(page);

  // click() ของ DOM ยิงติดกันในรอบเดียว ก่อนที่ React จะได้ปิดปุ่ม
  await payButton(page).evaluate((button: HTMLButtonElement) => {
    for (let count = 0; count < 5; count += 1) button.click();
  });
  await page.keyboard.press("Enter");
  await expect(completed(page)).toBeVisible({ timeout: 30_000 });

  expect(keys).toHaveLength(1);
  expect(await countOrders(page)).toBe(SEED_ORDERS + 1);
});

test("คำตอบหายหลัง server สร้างออเดอร์แล้ว ส่งซ้ำด้วย key เดิมและได้ออเดอร์เดียว", async ({ page }) => {
  await login(page);
  const keys = recordOrderKeys(page);
  await goToReview(page);

  await page.route(
    (url) => url.pathname === "/api/orders",
    async (route) => {
      await route.fetch();
      await route.abort("connectionreset");
    },
    { times: 1 },
  );
  await payButton(page).click();
  // เน็ตหลุดไม่ส่งซ้ำให้เอง ผู้ใช้ต้องกดตรวจสอบผล
  await expect(page.getByText(th.checkout.review.unknownTitle)).toBeVisible();
  await page.getByRole("button", { name: th.checkout.review.checkResult }).click();
  await expect(completed(page)).toBeVisible({ timeout: 30_000 });

  expect(keys).toHaveLength(2);
  expect(new Set(keys).size).toBe(1);
  expect(await countOrders(page)).toBe(SEED_ORDERS + 1);
});

test("refresh ระหว่างรอผล แล้วตรวจผลต่อได้โดยไม่สร้างออเดอร์ซ้ำ", async ({ page }) => {
  await login(page);
  const keys = recordOrderKeys(page);
  await goToReview(page);

  let created = () => {};
  const orderCreated = new Promise<void>((resolve) => (created = resolve));
  await page.route(
    (url) => url.pathname === "/api/orders",
    async (route) => {
      // server สร้างแล้ว แต่หน้าเว็บไม่ได้คำตอบ
      await route.fetch();
      created();
    },
    { times: 1 },
  );
  await payButton(page).click();
  await orderCreated;
  await page.reload();

  await expect(page.getByText(th.checkout.review.unknownTitle)).toBeVisible();
  await page.getByRole("button", { name: th.checkout.review.checkResult }).click();
  await expect(completed(page)).toBeVisible({ timeout: 30_000 });

  expect(new Set(keys).size).toBe(1);
  expect(await countOrders(page)).toBe(SEED_ORDERS + 1);
});

test("Back และ refresh แล้วข้อมูลที่กรอกยังอยู่", async ({ page }) => {
  await login(page);
  await goToReview(page, { method: "WALLET", coupon: "SAVE10" });

  await page.goBack();
  await expect(page.getByRole("radio", { name: th.paymentMethod.WALLET.name })).toBeChecked();
  await page.goBack();
  await expect(page.getByLabel(th.checkout.player.label, { exact: true })).toHaveValue("12345689");
  // รอให้เห็นแต่ละขั้นก่อน เพราะ goForward() อาจคืนค่าก่อนเบราว์เซอร์ย้ายเสร็จ แล้ว reload จะโหลดขั้นเก่า
  await page.goForward();
  await expect(nextButton(page, 3)).toBeVisible();
  await page.goForward();
  await expect(payButton(page)).toBeEnabled();
  await expect(page).toHaveURL(/step=3/);
  await page.reload();
  await expect(payButton(page)).toBeEnabled();
  await expect(summary(page)).toContainText("958.49");
});
