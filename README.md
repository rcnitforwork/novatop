# NovaTop

เว็บพอร์ทัลเติมเกม: เลือกเกม → ชำระเงิน → ติดตามออเดอร์แบบ realtime
สร้างด้วย Next.js 16 (App Router), TypeScript และ Tailwind CSS v4

<!-- TODO(ผู้พัฒนา): ใส่ลิงก์จริงก่อนส่งงาน ลิงก์ Claude Design ต้องเปิดได้โดยไม่ต้องขอสิทธิ์ -->

| ลิงก์ | URL |
|---|---|
| Live Demo | _ยังไม่ได้เติม_ |
| Claude Design (Design Tokens, Component Sheet, ทุกหน้าจอ) | _ยังไม่ได้เติม_ |
| Prototype ของ Checkout | _ยังไม่ได้เติม_ |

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
| `npm run test:coverage` | Unit test พร้อม coverage ของ `src/lib/` ไม่ผ่านถ้าต่ำกว่า 80% |
| `npm run build` แล้ว `npm start` | รันแบบ production |
| `npm run test:e2e` | E2E ด้วย Playwright ต้อง `npm run build` ก่อน |
| `node scripts/generate-covers.mjs` | สร้างภาพปกเกมใหม่ |

ครั้งแรกที่รัน E2E ให้ติดตั้งเบราว์เซอร์ด้วย `npx playwright install chromium` E2E เปิด server เองและเก็บ state ใน memory เสมอ จึงไม่แตะ Redis แม้ `.env.local` จะตั้งไว้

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
| MUST | กดชำระซ้ำหรือ refresh แล้วได้ออเดอร์เดียว, ยืนยันใหม่เมื่อราคาเปลี่ยน | เสร็จ มี E2E |
| SHOULD | ย้าย focus เมื่อเปลี่ยนขั้น และบอกขั้นให้ Screen Reader | เสร็จ |
| MUST | ตาราง 10,000 แถว, กรอง ค้นหา เรียง ทุกค่าอยู่ใน URL | เสร็จ |
| MUST | สถานะ realtime ผ่าน SSE และประกาศให้ Screen Reader | เสร็จ มี E2E |
| MUST | ยกเลิกแบบ optimistic และย้อนกลับเมื่อ server ปฏิเสธ | เสร็จ |
| MUST | Order Detail พร้อม Timeline แบบ realtime | เสร็จ |
| SHOULD | Export CSV สูงสุด 10,000 แถว | เสร็จ ยังไม่ได้เปิดไฟล์ใน Excel จริง |
| SHOULD | กราฟ 30 วันและสัดส่วนสถานะ พร้อมตารางทางเลือก | เสร็จ |
| SHOULD | พิมพ์ใบเสร็จ A4 | เสร็จ E2E ตรวจว่าได้หนึ่งหน้า A4 ยังไม่ได้พิมพ์ลงกระดาษ |
| MUST | E2E: ชำระสำเร็จ, กดซ้ำได้ออเดอร์เดียว, `PRICE_CHANGED` | เสร็จ |
| MUST | GitHub Actions บน Pull Request | เสร็จ |
| SHOULD | axe ใน E2E ไม่พบปัญหา serious / critical | เสร็จ ตรวจหน้าหลักและทุกขั้นของ Checkout ทั้งสองธีม |
| SHOULD | Coverage ของ `src/lib/` ≥ 80% | เสร็จ (บรรทัด 98%, branch 93%) |
| MUST | Live Demo | รอ deploy Production |
| SHOULD | Component Test และ Storybook | ไม่ได้ทำ |
| BONUS | Offline (PWA), Command Palette, `POST /api/vitals` | ไม่ได้ทำ |

### สิ่งที่ตัดออก และเหตุผล

- **Component Test และ Storybook:** เวลาที่เหลือใช้กับ E2E, axe และ CI ก่อน เพราะตรวจ component ในหน้าจอจริงพร้อม API และครอบคลุมเงื่อนไข MUST ส่วนภาพรวมของ component ดูได้จาก Component Sheet ในงานออกแบบ
- **PWA / Service Worker:** cache ที่ผิดพลาดอาจแสดงราคาหรือสถานะเก่า ซึ่งเสี่ยงกว่าประโยชน์ที่ได้ ตอนนี้มีแถบแจ้งเมื่อออฟไลน์
- **Command Palette:** ค้นหาด้วย Order ID ได้แล้วใน Order Center
- **`/api/vitals`:** ต้องเก็บข้อมูลเพิ่มใน Redis ซึ่งมีโควตาจำกัด จึงวัดด้วย Lighthouse แทน และ**ไม่มีค่า INP จากผู้ใช้จริง**

### ยังไม่ได้ตรวจ

- รอตรวจบน Production: `bump-prices` กับ Redis จริง, เปิดไฟล์ CSV ใน Excel และพิมพ์ใบเสร็จลงกระดาษ
- Safari, มือถือเครื่องจริง และ Screen Reader จริง (รัน Checkout บน Firefox และ WebKit ของ Playwright ผ่านแล้ว แต่ WebKit ไม่ใช่ Safari ตัวจริง)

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

### Lighthouse

วัดหลังเฟส 5 บนเครื่องพัฒนาด้วย `next start` และ state ใน memory (Lighthouse 13.9.1 แบบ Mobile หน้าละ 3 รอบ) **ยังไม่ใช่ผลจาก Production**

| หน้า | รอบ | Performance | Accessibility | Best Practices | SEO | LCP | CLS | TBT |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| `/th` | 1 | 98 | 100 | 100 | 100 | 2.33 s | 0 | 85 ms |
| | 2 | 99 | 100 | 100 | 100 | 1.92 s | 0 | 69 ms |
| | 3 | 99 | 100 | 100 | 100 | 1.60 s | 0 | 95 ms |
| `/th/games/starfall-legends` | 1 | 100 | 100 | 100 | 100 | 1.37 s | 0 | 64 ms |
| | 2 | 100 | 100 | 100 | 100 | 1.07 s | 0 | 66 ms |
| | 3 | 99 | 100 | 100 | 100 | 1.37 s | 0 | 137 ms |

ทุกรอบผ่านเกณฑ์ Performance ≥ 90, LCP < 2.5 s และ CLS < 0.1

### ขนาด JavaScript ของ Catalog (gzip)

| วิธีนับ | ขนาด |
|---|---:|
| ไฟล์ที่ HTML อ้างถึง (First-load JS) | 161 KiB |
| รวมไฟล์ที่โหลดเพิ่มเองหลังเปิดหน้า | 170 KiB |
| ที่ Lighthouse เห็น ซึ่งรวม HTTP header | 179 KiB |

เกณฑ์คือ 180 KB หน้านี้จึงเหลือที่ว่างไม่มาก

### ผล `next build`

Next 16 ไม่แสดงขนาด JS ในผล build แล้ว จึงนับเองตามตารางด้านบน

```text
▲ Next.js 16.5.3 (Turbopack)
✓ Compiled successfully
✓ Generating static pages (103/103)

Route (app)
◐ /[locale]                          th, en
◐ /[locale]/games/[slug]             64 หน้า
◐ /[locale]/login, /checkout, /orders, /orders/[id]
ƒ /[locale]/opengraph-image, /[locale]/games/[slug]/opengraph-image
ƒ /api/*
○ /robots.txt, /sitemap.xml

○ Static   ◐ Partial Prerender   ƒ Dynamic   (ย่อจากผลจริง)
```

## เอกสารอื่น

- [ARCHITECTURE.md](ARCHITECTURE.md): โครงสร้าง, การเก็บ state และเหตุผลของการตัดสินใจ
- [AI_USAGE.md](AI_USAGE.md): ใช้ AI ทำอะไร ผิดตรงไหน และแก้อย่างไร

ฟอนต์ IBM Plex Sans Thai ใน `assets/fonts/` ใช้สัญญาอนุญาต SIL Open Font License
