import { expect, test, type Page } from "@playwright/test";
import { th } from "@/i18n/dictionaries/th";
import { createPendingOrder, login, orderStatus, SEED_ORDERS, setStatus } from "./helpers";

const { orders: t, orderStatus: statusLabel } = th;
const COMPLETED_ORDER = "ORD-2587965432159-458";

const row = (page: Page, id: string) => page.getByRole("row").filter({ hasText: id });
const live = (page: Page) => page.getByText(t.connection.live, { exact: true });
const cancelLabel = (id: string) => t.cancel.actionOf.replace("{id}", id);

test("ต้อง Login ก่อน และ Player ID ในลิงก์ถูกลบออกจาก URL", async ({ page }) => {
  await page.goto("/th/orders");
  await expect(page).toHaveURL(/\/th\/login\?/);

  await login(page);
  await page.goto("/th/orders?q=12345689");
  await expect(page.getByRole("table", { name: t.table })).toBeVisible();
  await expect(page).not.toHaveURL(/12345689/);
});

test("ตาราง 10,000 แถว: กรอง ค้นหา เรียง อยู่ใน URL และ Back กลับค่าเดิม", async ({ page }) => {
  await login(page);
  await page.goto("/th/orders");
  const table = page.getByRole("table", { name: t.table });
  await expect(table).toHaveAttribute("aria-rowcount", String(SEED_ORDERS + 1));
  expect(await page.getByRole("row").count()).toBeLessThan(60);

  // เลื่อนไปท้ายตาราง แถวใหม่ถูกโหลดและแถวเก่าถูกถอดออก
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.locator(`[aria-rowindex="${SEED_ORDERS + 1}"]`)).toContainText("ORD-");
  expect(await page.getByRole("row").count()).toBeLessThan(60);
  await page.evaluate(() => window.scrollTo(0, 0));

  await page.getByRole("button", { name: t.filter.allStatuses }).click();
  await page.getByRole("checkbox", { name: statusLabel.FAILED }).check();
  await page.getByRole("checkbox", { name: statusLabel.REFUNDED }).check();
  await expect(page).toHaveURL(/status=FAILED&status=REFUNDED/);
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: t.column.total, exact: true }).click();
  await expect(page).toHaveURL(/sort=-?total/);
  await page.goBack();
  await expect(page).not.toHaveURL(/sort=/);
  await expect(page).toHaveURL(/status=FAILED&status=REFUNDED/);

  await page.goto(`/th/orders?q=${COMPLETED_ORDER}`);
  // เบราว์เซอร์ทดสอบอยู่เขตเวลา New York แต่ต้องแสดงเวลาไทยและปี ค.ศ.
  await expect(row(page, COMPLETED_ORDER)).toContainText("06/11/2026 15:42 น.");
  await expect(row(page, COMPLETED_ORDER)).toContainText(/\d{2}\*{4}\d{2}/);
});

test("ติ๊กสองสถานะติดกันบนเครื่องช้า ช่องติ๊กเปลี่ยนทันทีและค่าไม่หาย", async ({ page }) => {
  await login(page);
  await page.goto("/th/orders");
  await expect(page.getByRole("table", { name: t.table })).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });

  await page.getByRole("button", { name: t.filter.allStatuses }).click();
  const failed = page.getByRole("checkbox", { name: statusLabel.FAILED });
  const refunded = page.getByRole("checkbox", { name: statusLabel.REFUNDED });
  await expect(refunded).toBeVisible();
  // ยิงติดกันในรอบเดียว ก่อนที่หน้าจอจะได้ค่าใหม่จาก URL
  const second = await refunded.elementHandle();
  await failed.evaluate((first: HTMLInputElement, other) => {
    first.click();
    (other as HTMLInputElement).click();
  }, second);
  await expect(page).toHaveURL(/status=FAILED&status=REFUNDED/);
  await expect(failed).toBeChecked();
  await expect(refunded).toBeChecked();

  // check() จะ error ถ้าช่องติ๊กไม่เปลี่ยนทันทีหลังคลิก
  await failed.uncheck();
  await refunded.uncheck();
  await expect(page).not.toHaveURL(/status=/);
});

test("SSE อัปเดตสถานะและประกาศให้ Screen Reader แต่ไม่รับการเปลี่ยนที่ผิดกฎ", async ({ page }) => {
  const warnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "warning") warnings.push(message.text());
  });
  await login(page);
  const id = await createPendingOrder(page);
  await page.goto(`/th/orders?q=${id}`);
  await expect(row(page, id)).toContainText(statusLabel.PENDING_PAYMENT);
  await expect(live(page)).toBeVisible();

  await setStatus(page, id, "PAID");
  await expect(row(page, id)).toContainText(statusLabel.PAID);
  await expect(
    page.getByRole("status").filter({
      hasText: t.statusChanged.replace("{id}", id).replace("{status}", statusLabel.PAID),
    }),
  ).toBeAttached();

  // PAID ไป EXPIRED ไม่ได้ตาม State Machine แม้ server จะส่งมา
  await setStatus(page, id, "EXPIRED");
  await expect.poll(() => warnings.some((text) => text.includes("Rejected status change"))).toBe(true);
  await expect(row(page, id)).toContainText(statusLabel.PAID);

  // event ที่ถูกกฎตัวถัดไปยังต้องใช้ได้
  await setStatus(page, id, "REFUNDED");
  await expect(row(page, id)).toContainText(statusLabel.REFUNDED);
});

test("ยกเลิกคำสั่งซื้อ: Esc คืน focus และยืนยันแล้วยกเลิกจริง", async ({ page }) => {
  await login(page);
  const id = await createPendingOrder(page);
  await page.goto(`/th/orders?q=${id}`);
  const cancel = page.getByRole("button", { name: cancelLabel(id) });
  const dialog = page.getByRole("dialog", { name: t.cancel.title });

  await cancel.click();
  await expect(dialog.getByRole("button", { name: t.cancel.keep })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(cancel).toBeFocused();

  await cancel.click();
  await dialog.getByRole("button", { name: t.cancel.confirm }).click();
  await expect(row(page, id)).toContainText(statusLabel.CANCELLED);
  await expect(page.getByText(t.cancel.done.replace("{id}", id))).toBeVisible();
  await expect(cancel).toBeDisabled();
  expect(await orderStatus(page, id)).toBe("CANCELLED");
});

test("ยกเลิกแบบ optimistic แล้วย้อนกลับเมื่อ server ตอบ 409", async ({ page }) => {
  await login(page);
  const id = await createPendingOrder(page);
  // ตัด SSE เพื่อให้หน้าจอยังไม่รู้ว่าออเดอร์ถูกชำระไปแล้ว
  await page.route("**/api/orders/stream*", (route) => route.abort());
  await page.goto(`/th/orders?q=${id}`);
  await page.getByRole("button", { name: cancelLabel(id) }).click();
  await setStatus(page, id, "PAID");

  let release = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**/api/orders/${id}/cancel`, async (route) => {
    const response = await route.fetch();
    expect(response.status()).toBe(409);
    await released;
    await route.fulfill({ response });
  });
  await page.getByRole("dialog").getByRole("button", { name: t.cancel.confirm }).click();
  await expect(row(page, id)).toContainText(statusLabel.CANCELLED);

  release();
  await expect(row(page, id)).toContainText(statusLabel.PAID);
  await expect(
    page.getByText(t.cancel.rejected.replace("{id}", id).replace("{status}", statusLabel.PAID)),
  ).toBeVisible();
});

test("หน้ารายละเอียด: Timeline อัปเดตเอง และใบเสร็จพิมพ์ได้หนึ่งหน้า A4", async ({ page }) => {
  await login(page);
  const id = await createPendingOrder(page);
  await page.goto(`/th/orders/${id}`);
  await expect(live(page)).toBeVisible();

  for (const status of ["PAID", "PROCESSING", "COMPLETED"] as const) {
    await setStatus(page, id, status);
    await expect(page.getByRole("listitem").filter({ hasText: t.detail.step[status] }).first()).toBeVisible();
  }
  await expect(page.getByRole("button", { name: t.detail.print })).toBeVisible();
  const topupCode = await page.getByText(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/).textContent();

  await page.emulateMedia({ media: "print" });
  const receipt = page.getByRole("article");
  await expect(receipt.getByRole("heading", { name: t.detail.receipt.title })).toBeVisible();
  await expect(receipt).toContainText(id);
  await expect(receipt).toContainText("999.00");
  await expect(receipt).not.toContainText(topupCode ?? "");
  await expect(page.getByRole("button", { name: t.detail.print })).toBeHidden();

  const pdf = (await page.pdf({ format: "A4" })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
});
