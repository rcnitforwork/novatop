import { vi } from "vitest";

// connection() ใช้ได้เฉพาะตอนที่ Next เป็นผู้รับ request ส่วนเทสต์เรียก Route Handler โดยตรง
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection: async () => {},
}));
