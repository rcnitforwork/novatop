import type { MetadataRoute } from "next";
import { getSiteUrl, isPreviewDeployment } from "@/server/env";

/**
 * ไม่ได้ Disallow /orders, /checkout และ /login เพราะ crawler ต้องเข้าหน้าได้จึงจะเห็น
 * X-Robots-Tag: noindex (next.config.ts) ถ้าปิดกั้นไว้ URL ยังอาจติดผลค้นหาจากลิงก์ที่อื่น
 */
export default function robots(): MetadataRoute.Robots {
  if (isPreviewDeployment()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${getSiteUrl()}/sitemap.xml`,
  };
}
