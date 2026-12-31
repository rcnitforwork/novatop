import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    setupFiles: ["./vitest.setup.ts"],
    // จำกัดไว้ใน src เพื่อไม่ให้ Vitest หยิบไฟล์ของ Playwright ในเฟส 6 มารัน
    include: ["src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts"],
      exclude: ["src/lib/**/*.test.ts"],
      reporter: ["text", "html"],
      // โจทย์ข้อ 5.7: business logic ต้องไม่ต่ำกว่า 80%
      thresholds: { statements: 80, branches: 80, functions: 80, lines: 80 },
    },
  },
});
