import { expect, test } from "@playwright/test";
import { th } from "@/i18n/dictionaries/th";
import { countOrders, devPost, goToReview, login, payButton, SEED_ORDERS, summary } from "./helpers";

test.beforeEach(({ page }) => devPost(page, "reset"));

test("ราคาเปลี่ยนก่อนชำระ แสดงราคาเก่าและใหม่ และสร้างออเดอร์หลังยืนยันเท่านั้น", async ({ page }) => {
  await login(page);
  await goToReview(page, { method: "CARD", coupon: "SAVE10" });
  await expect(summary(page)).toContainText("972.73");

  await devPost(page, "bump-prices");
  await payButton(page).click();

  const dialog = page.getByRole("dialog", { name: th.checkout.priceChanged.title });
  await expect(dialog).toBeVisible();
  for (const amount of ["999.00", "1,048.95", "972.73", "1,023.92"]) await expect(dialog).toContainText(amount);
  expect(await countOrders(page)).toBe(SEED_ORDERS);

  await dialog.getByRole("button", { name: th.checkout.priceChanged.accept }).click();
  await expect(page.getByRole("heading", { name: th.checkout.payment.completed.title })).toBeVisible({
    timeout: 30_000,
  });
  await expect(summary(page)).toContainText("1,023.92");
  expect(await countOrders(page)).toBe(SEED_ORDERS + 1);
});
