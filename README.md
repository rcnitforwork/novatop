# NovaTop

เว็บพอร์ทัลเติมเกม: เลือกเกม → ชำระเงิน → ติดตามออเดอร์แบบ realtime
สร้างด้วย Next.js 16 (App Router), TypeScript และ Tailwind CSS v4

> **สถานะ:** จบเฟส 5 เลือกเกม ชำระเงิน และติดตามออเดอร์ได้ครบแล้ว
> ยังไม่มี E2E, CI และ Live Demo (เฟส 6)

## วิธีรัน

ต้องมี Node.js 26

```bash
npm install
cp .env.example .env.local   # แล้วเติมค่า ดูคำอธิบายในไฟล์
npm run dev                  # http://localhost:3000
```

ในเครื่องไม่ต้องตั้ง Redis ก็ได้ จะเก็บ state ใน memory แทน แต่บน Vercel ต้องตั้ง

| คำสั่ง | ใช้ทำอะไร |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | ตรวจ type |
| `npm test` | Unit test |
| `npm run build` แล้ว `npm start` | รันแบบ production |
| `node scripts/generate-covers.mjs` | สร้างภาพปกเกมใหม่ |

### ลองชำระเงิน

1. เลือกแพ็กเกจในหน้าเกม แล้วกดไปหน้าชำระเงิน
2. Login ด้วยอีเมลใดก็ได้ ใช้ OTP `123456`
3. ใส่ Player ID เป็นตัวเลข 6–12 หลัก เช่น `12345689`
4. เลือก PromptPay แล้วกด "จำลองการสแกนจ่าย" ในหน้า QR ส่วนบัตรและ Wallet ชำระสำเร็จเองในไม่กี่วินาที

### ลองติดตามออเดอร์

เปิดเมนู "ออเดอร์ของฉัน" ทุกบัญชีมีออเดอร์ตัวอย่าง 10,000 รายการ ออเดอร์ในภาพดีไซน์ค้นด้วยหมายเลขได้

| สถานะ | Order ID |
|---|---|
| สำเร็จ (มีรหัสเติมเกมและปุ่มพิมพ์ใบเสร็จ) | `ORD-2587965432159-458` |
| รอชำระเงิน (ยกเลิกได้) | `ORD-2587965430871-204` |
| ล้มเหลวก่อนตัดเงิน (ลองชำระอีกครั้งได้) | `ORD-2587965418820-617` |

ทั้งหมดเป็นการจำลอง ไม่มีการตัดเงินจริง และ QR ใช้จ่ายเงินไม่ได้

## ทำอะไรไปแล้ว

| ระดับ | งาน | สถานะ |
|---|---|---|
| MUST | สองภาษา, ธีม Light / Dark / System | เสร็จ |
| MUST | กฎราคาและ state machine พร้อม unit test | เสร็จ |
| MUST | Mock API, SSE และ dev endpoint | เสร็จ SSE ผ่านบน Vercel Preview แล้ว |
| MUST | Catalog: ค้นหา กรอง เรียง ทุกค่าอยู่ใน URL | เสร็จ |
| MUST | Game Detail และ sanitize HTML | เสร็จ |
| MUST | Metadata, `sitemap.xml`, `robots.txt` | เสร็จ |
| SHOULD | โหลดเพิ่มด้วย cursor ใช้คีย์บอร์ดได้ | เสร็จ |
| SHOULD | Breadcrumb, JSON-LD, ภาพ OG ต่อเกม | เสร็จ |
| SHOULD | Security headers | เสร็จ |
| MUST | Login ด้วย Email + OTP และกลับหน้าเดิมอย่างปลอดภัย | เสร็จ |
| MUST | Checkout 3 ขั้น, คูปอง, QR 15 นาที | เสร็จ |
| MUST | กดชำระซ้ำหรือ refresh แล้วได้ออเดอร์เดียว, ยืนยันใหม่เมื่อราคาเปลี่ยน | เสร็จ ยังไม่มี E2E ใน repo (เฟส 6) |
| SHOULD | ย้าย focus เมื่อเปลี่ยนขั้น และบอกขั้นให้ Screen Reader | เสร็จ |
| MUST | ตาราง 10,000 แถว, กรอง ค้นหา เรียง ทุกค่าอยู่ใน URL | เสร็จ |
| MUST | สถานะ realtime ผ่าน SSE และประกาศให้ Screen Reader | เสร็จ หน้าจอยังไม่ได้ทดสอบบน Vercel |
| MUST | ยกเลิกแบบ optimistic และย้อนกลับเมื่อ server ปฏิเสธ | เสร็จ |
| MUST | Order Detail พร้อม Timeline แบบ realtime | เสร็จ |
| SHOULD | Export CSV สูงสุด 10,000 แถว | เสร็จ ยังไม่ได้เปิดไฟล์ใน Excel จริง |
| SHOULD | กราฟ 30 วันและสัดส่วนสถานะ พร้อมตารางทางเลือก | เสร็จ |
| SHOULD | พิมพ์ใบเสร็จ A4 | เสร็จ ทดสอบโดยสร้าง PDF ใน Edge |
| BONUS | เปิดดูแบบ Offline (PWA), Command Palette | ไม่ได้ทำ |
| MUST | E2E, CI, Live Demo | ยังไม่ทำ (เฟส 6) |

## SEO

**หน้าไหนให้ index**

| หน้า | index | วิธี |
|---|---|---|
| `/th`, `/en` | ใช่ | อยู่ใน sitemap, canonical ไม่รวมตัวกรอง หน้าที่กรองแล้วจึงไม่นับเป็นหน้าซ้ำ |
| `/th/games/*`, `/en/games/*` | ใช่ | อยู่ใน sitemap, มี hreflang `th`, `en`, `x-default` |
| `/orders`, `/checkout`, `/login` | ไม่ | header `X-Robots-Tag: noindex, nofollow` |
| หน้า 404 | ไม่ | ตอบสถานะ 404 และ `noindex` |
| `/api/*` | ไม่ | `Disallow` ใน `robots.txt` |
| Preview บน Vercel | ไม่ | `robots.txt` ปิดทั้งเว็บ และ canonical ชี้ไปที่ Production |

`robots.txt` **ไม่ได้** `Disallow` หน้า orders, checkout และ login โดยตั้งใจ เพราะถ้า crawler เข้าหน้าไม่ได้ก็จะไม่เห็น `noindex` และ URL ยังอาจติดผลค้นหาจากลิงก์ที่อื่น

**Rendering strategy**

| หน้า | วิธี | เหตุผล |
|---|---|---|
| Catalog | หัวข้อเป็น static ส่วนรายการเกม render ที่ server ทุก request แล้ว stream ตามมา | รายการขึ้นกับ URL และราคาปัจจุบัน |
| Game Detail | ชื่อ ภาพ คำอธิบาย และ metadata เป็น static ทั้ง 64 หน้า ส่วนราคาอ่านทุก request | หน้าแสดงเร็ว แต่ราคาต้องไม่เก่าหลัง `bump-prices` |
| Login | หัวและกรอบเป็น static ส่วนฟอร์มอ่าน cookie ทุก request | คนที่ Login แล้วต้องถูกส่งต่อทันที |
| Checkout | หัวข้อเป็น static ส่วนแพ็กเกจอ่านที่ server ทุก request ขั้นตอนทำงานในเบราว์เซอร์ | ราคาต้องเป็นปัจจุบัน และข้อมูลที่กรอกต้องไม่อยู่ใน URL |
| Order Center, Order Detail | กรอบเป็น static ส่วน session ตรวจที่ server ทุก request ข้อมูลโหลดจากเบราว์เซอร์ผ่าน API | ข้อมูลเป็นของแต่ละบัญชีและเปลี่ยนตลอด จึงไม่ใส่ใน HTML |
| Sitemap, robots | static ตอน build | ข้อมูลเกมอยู่ในโค้ด |
| ภาพ OG | สร้างเมื่อมีคนเรียก แล้วให้ CDN เก็บไว้ 1 วัน | ไม่ต้องสร้าง 66 ภาพทุกครั้งที่ build |

## ผลวัด

วัดบนเครื่องพัฒนาด้วย `next start` และ state ใน memory (Lighthouse 13.9.1 แบบ Mobile หน้าละ 2 รอบ ได้คะแนนเท่ากัน) ตารางนี้วัดเมื่อจบเฟส 3 **ยังไม่ได้วัดซ้ำหลังเฟส 4 และ 5 และยังไม่ได้วัดบน Vercel ที่ใช้ Redis จริง**

| หน้า | Performance | Accessibility | Best Practices | SEO | LCP | CLS | JS (gzip) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/th` | 100 | 100 | 100 | 100 | 1.6 s | 0 | 159 KB |
| `/th/games/starfall-legends` | 100 | 100 | 100 | 100 | 1.4 s | 0 | 157 KB |

หลังเฟส 5 นับขนาดไฟล์ JS ที่ HTML อ้างถึงแล้วบีบด้วย gzip ได้ 161 KB (Catalog) และ 159 KB (Game Detail) ยังต่ำกว่าเกณฑ์ 180 KB ของ Catalog ส่วน Order Center 216 KB และ Order Detail 202 KB ซึ่งโจทย์ไม่ได้กำหนดเพดาน วิธีนับต่างจาก Lighthouse จึงเทียบกับตารางตรงๆ ไม่ได้

## เอกสารอื่น

- [ARCHITECTURE.md](ARCHITECTURE.md): โครงสร้าง, การเก็บ state และเหตุผลของการตัดสินใจ
- [AI_USAGE.md](AI_USAGE.md): ใช้ AI ทำอะไร ผิดตรงไหน และแก้อย่างไร

ฟอนต์ IBM Plex Sans Thai ใน `assets/fonts/` ใช้สัญญาอนุญาต SIL Open Font License
