"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ReactNode } from "react";

/**
 * script ของ next-themes ต้องรันจาก HTML ที่ server ส่งมา เพื่อตั้งธีมก่อน paint แรก
 * ฝั่ง client ตั้งเป็น text/plain เพราะ React เตือนเมื่อ render <script> ที่รันได้
 * (วิธีจากเอกสาร Next: guides/preventing-flash-before-hydration)
 */
const scriptProps = {
  type: typeof window === "undefined" ? "text/javascript" : "text/plain",
};

export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider
      attribute="data-theme"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      scriptProps={scriptProps}
    >
      {children}
    </NextThemesProvider>
  );
}
