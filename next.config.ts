import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

/**
 * script-src ต้องมี 'unsafe-inline' เพราะหน้า static ใส่ nonce ต่อ request ไม่ได้
 * การกัน XSS หลักจึงอยู่ที่การ sanitize HTML ส่วน CSP ช่วยกันการโหลดสคริปต์จากที่อื่น
 */
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // fontkit อ่านไฟล์ข้อมูลของตัวเองตอน import จึง bundle ไม่ได้
  serverExternalPackages: ["fontkit"],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
    {
      // หน้าส่วนตัวห้าม index แต่ยังให้ crawler เข้าได้ ไม่อย่างนั้นจะไม่เห็น noindex
      source: "/:locale(th|en)/:page(orders|checkout|login)/:rest*",
      headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
    },
  ],
};

export default nextConfig;
