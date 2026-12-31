import sanitizeHtml from "sanitize-html";

const LINK_PROTOCOLS = new Set(["http:", "https:"]);

/** เฉพาะ URL เต็มแบบ http(s) ที่เหลือ เช่น javascript:, data: และ //evil.com คืน null */
function toSafeUrl(href: string | undefined): string | null {
  if (!href || !URL.canParse(href)) return null;
  const url = new URL(href);
  return LINK_PROTOCOLS.has(url.protocol) ? url.href : null;
}

/**
 * คำอธิบายเกมจาก API เป็น HTML ที่เชื่อถือไม่ได้ ตามโจทย์ให้แสดงได้แค่ p, b, i, ul, li, a
 * แท็กอื่นถูกตัดออกแต่เก็บข้อความไว้ ยกเว้น script และ style ที่ตัดทั้งเนื้อหา
 * attribute ถูกตัดทั้งหมด ยกเว้นของลิงก์ที่ปลอดภัย
 */
export function sanitizeDescription(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: ["p", "b", "i", "ul", "li", "a"],
    allowedAttributes: { a: ["href", "target", "rel"] },
    allowedSchemes: ["http", "https"],
    allowProtocolRelative: false,
    transformTags: {
      a: (_tagName, attributes): sanitizeHtml.Tag => {
        const href = toSafeUrl(attributes.href);
        // span ไม่อยู่ในรายการที่อนุญาต ลิงก์อันตรายจึงเหลือแค่ข้อความ
        if (!href) return { tagName: "span", attribs: {} };
        return {
          tagName: "a",
          attribs: { href, target: "_blank", rel: "noopener noreferrer nofollow" },
        };
      },
    },
  });
}
