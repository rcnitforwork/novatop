import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { th } from "@/i18n/dictionaries/th";
import { checkoutHref } from "@/lib/checkout-item";
import {
  choosePayment,
  createPendingOrder,
  fillPlayer,
  login,
  newEmail,
  nextButton,
  payButton,
  PLAYER_ID,
  STARFALL,
} from "./helpers";

const { orders: t } = th;
const COMPLETED_ORDER = "ORD-2587965432159-458";
const FAILED_ORDER = "ORD-2587965418820-617";

/** โจทย์ข้อ 5.2: ต้องไม่มีปัญหาระดับ serious หรือ critical */
async function expectNoSeriousIssues(page: Page, screen: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations
    .filter(({ impact }) => impact === "serious" || impact === "critical")
    .map(({ id, nodes }) => ({ id, targets: nodes.map(({ target }) => target.join(" ")) }));
  expect.soft(serious, screen).toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`axe ธีม ${colorScheme}`, () => {
    // ปิดภาพเคลื่อนไหว สีที่กำลังเปลี่ยนจะได้ไม่ทำให้ผลคอนทราสต์ผิด
    test.use({ colorScheme, contextOptions: { reducedMotion: "reduce" } });

    test("หน้าสาธารณะ", async ({ page }) => {
      await page.goto("/th");
      await expect(page.locator("html")).toHaveAttribute("data-theme", colorScheme);
      await expect(page.getByRole("link", { name: /Starfall Legends/ }).first()).toBeVisible();
      await expectNoSeriousIssues(page, "Catalog TH");

      await page.goto("/en");
      await expect(page.getByRole("link", { name: /Starfall Legends/ }).first()).toBeVisible();
      await expectNoSeriousIssues(page, "Catalog EN");

      await page.goto("/th?q=zzzz");
      await expect(page.getByText(th.catalog.emptyTitle)).toBeVisible();
      await expectNoSeriousIssues(page, "Catalog ไม่พบเกม");

      await page.goto(`/th/games/${STARFALL.slug}`);
      await page.getByRole("radio", { name: /1,200 Crystals/ }).check();
      await expectNoSeriousIssues(page, "Game Detail");

      await page.goto("/th/no-such-page");
      await expect(page.getByText(th.error.notFound.title)).toBeVisible();
      await expectNoSeriousIssues(page, "404");
    });

    test("Login และทุกขั้นของ Checkout", async ({ page }) => {
      await page.goto(checkoutHref("th", STARFALL.slug, STARFALL.packageId));
      await page.getByRole("button", { name: th.login.send }).click();
      await expect(page.getByText(th.login.emailInvalid)).toBeVisible();
      await expectNoSeriousIssues(page, "Login: อีเมลผิด");
      await page.getByLabel(th.login.email).fill(newEmail());
      await page.getByRole("button", { name: th.login.send }).click();
      await page.getByLabel(th.login.otp, { exact: true }).fill("123456");
      await expectNoSeriousIssues(page, "Login: OTP");
      await page.getByRole("button", { name: th.login.verify }).click();

      await fillPlayer(page);
      await expectNoSeriousIssues(page, "Checkout ขั้น 1");
      await nextButton(page, 2).click();
      await page.getByLabel(th.checkout.coupon.label).fill("EXPIRED");
      await page.getByRole("button", { name: th.checkout.coupon.apply }).click();
      await expect(page.getByText(th.couponError.COUPON_EXPIRED)).toBeVisible();
      await expectNoSeriousIssues(page, "Checkout ขั้น 2: คูปองหมดอายุ");
      await choosePayment(page, { method: "PROMPTPAY", coupon: "SAVE10" });
      await expectNoSeriousIssues(page, "Checkout ขั้น 3");
      await payButton(page).click();
      await expect(page.getByRole("button", { name: th.checkout.payment.simulate })).toBeVisible();
      await expectNoSeriousIssues(page, "Checkout: QR");
      await page.getByRole("button", { name: th.checkout.payment.simulate }).click();
      await expect(page.getByRole("heading", { name: th.checkout.payment.completed.title })).toBeVisible({
        timeout: 30_000,
      });
      await expectNoSeriousIssues(page, "Checkout: สำเร็จ");
    });

    test("หน้าออเดอร์", async ({ page }) => {
      await login(page);
      const pending = await createPendingOrder(page);

      await page.goto("/th/orders");
      await expect(page.getByRole("table", { name: t.table })).toContainText("ORD-");
      await expectNoSeriousIssues(page, "Order Center: ตาราง");
      await page.getByRole("button", { name: t.cancel.actionOf.replace("{id}", pending) }).click();
      await expect(page.getByRole("dialog", { name: t.cancel.title })).toBeVisible();
      await expectNoSeriousIssues(page, "Order Center: ยืนยันการยกเลิก");
      await page.keyboard.press("Escape");

      await page.getByRole("button", { name: t.stats.show }).click();
      await expect(page.getByText(t.stats.dailyTitle).first()).toBeVisible();
      await expectNoSeriousIssues(page, "Order Center: กราฟ");

      for (const [id, title] of [
        [COMPLETED_ORDER, t.detail.status.completed.title],
        [FAILED_ORDER, t.detail.status.failedUnpaid.title],
        [pending, t.detail.status.waiting.title],
      ]) {
        await page.goto(`/th/orders/${id}`);
        await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
        await expectNoSeriousIssues(page, `Order Detail: ${title}`);
      }

      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/th/orders");
      await expect(page.getByRole("list", { name: t.table })).toContainText("ORD-");
      await expectNoSeriousIssues(page, "Order Center: มือถือ");
    });
  });
}

/** เลื่อน focus ด้วยแป้น Tab เท่านั้น จนถึงส่วนที่ต้องการ */
async function tabTo(page: Page, role: "button" | "textbox" | "radio", name: string): Promise<void> {
  const target = page.getByRole(role, { name }).first();
  await expect(target).toBeEnabled();
  for (let presses = 0; presses < 40; presses += 1) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error(`Tab ไปไม่ถึง ${role} "${name}"`);
}

test("Checkout ครบทุกขั้นด้วยคีย์บอร์ดอย่างเดียว", async ({ page }) => {
  await login(page);
  await page.goto(checkoutHref("th", STARFALL.slug, STARFALL.packageId));

  // กรอกไม่ครบแล้วกดไปต่อ focus ต้องย้ายไปช่องที่ผิดซึ่งผูกกับข้อความ error
  await tabTo(page, "button", th.checkout.goToStep.replace("{step}", "2"));
  await page.keyboard.press("Enter");
  const player = page.getByRole("textbox", { name: th.checkout.player.label });
  await expect(player).toBeFocused();
  await expect(player).toHaveAccessibleDescription(new RegExp(th.checkout.player.invalid));

  await page.keyboard.type(PLAYER_ID);
  await expect(page.getByText(th.checkout.player.found)).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: th.checkout.step2 })).toBeFocused();

  await tabTo(page, "radio", th.paymentMethod.PROMPTPAY.name);
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: th.paymentMethod.CARD.name })).toBeChecked();
  await tabTo(page, "button", th.checkout.goToStep.replace("{step}", "3"));
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: th.checkout.review.title })).toBeFocused();

  await tabTo(page, "button", th.checkout.review.pay);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: th.checkout.payment.completed.title })).toBeFocused({
    timeout: 30_000,
  });
});
