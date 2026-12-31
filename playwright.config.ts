import { defineConfig, devices } from "@playwright/test";
import { DEV_KEY, PRICE_SERVER_PORT, SERVER_PORT } from "./e2e/env";

/** ตั้งเป็น 1 เพื่อรัน Checkout บน Firefox และ WebKit ด้วย (CI ใช้ Chromium อย่างเดียว) */
const allBrowsers = process.env.E2E_ALL_BROWSERS === "1";

/**
 * ต้องเป็น "" ไม่ใช่ undefined เพราะ Next จะเติมตัวแปรที่ไม่ได้ตั้งไว้จาก .env.local
 * แล้วเทสต์จะไปเขียน Redis จริง ค่าว่างทำให้ getRedisConfig() คืน null และใช้ memory
 */
const serverEnv = {
  UPSTASH_REDIS_REST_URL: "",
  UPSTASH_REDIS_REST_TOKEN: "",
  KV_REST_API_URL: "",
  KV_REST_API_TOKEN: "",
  VERCEL: "",
  VERCEL_ENV: "",
  DEV_REVIEW_KEY: DEV_KEY,
  SESSION_SECRET: "e2e-only-session-secret-not-used-anywhere-else",
};

const server = (port: number) => ({
  command: `npx next start -p ${port}`,
  url: `http://localhost:${port}/robots.txt`,
  env: serverEnv,
  // server ที่เปิดค้างไว้อาจต่อ Redis จริงอยู่ จึงห้ามใช้ซ้ำ
  reuseExistingServer: false,
});

const chrome = devices["Desktop Chrome"];
const mainUrl = `http://localhost:${SERVER_PORT}`;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // ไม่ลองซ้ำ เพราะการชำระซ้ำที่พลาดเป็นบางครั้งคือบั๊กที่ต้องเห็น
  retries: 0,
  workers: process.env.CI ? 2 : 6,
  timeout: 60_000,
  // API หน่วง 200–1,500 ms ต่อ request
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? [["github"], ["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: mainUrl,
    trace: "retain-on-failure",
    // เวลาบนหน้าจอต้องเป็นเวลาไทยเสมอ แม้เครื่องผู้ใช้อยู่เขตเวลาอื่น
    timezoneId: "America/New_York",
  },
  projects: [
    { name: "chromium", testIgnore: /price-changed/, use: chrome },
    {
      // bump-prices เปลี่ยนราคาทั้ง server จึงแยก server และรันทีละเทสต์
      name: "price-changed",
      testMatch: /price-changed/,
      fullyParallel: false,
      use: { ...chrome, baseURL: `http://localhost:${PRICE_SERVER_PORT}` },
    },
    ...(allBrowsers
      ? [
          { name: "firefox", testMatch: /checkout/, use: devices["Desktop Firefox"] },
          { name: "webkit", testMatch: /checkout/, use: devices["Desktop Safari"] },
        ]
      : []),
  ],
  webServer: [server(SERVER_PORT), server(PRICE_SERVER_PORT)],
});
