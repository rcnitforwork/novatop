import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    // จำกัดไว้ใน src เพื่อไม่ให้ Vitest หยิบไฟล์ของ Playwright ในเฟส 6 มารัน
    include: ["src/**/*.test.ts"],
  },
});
