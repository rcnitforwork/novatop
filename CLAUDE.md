# NovaTop — Project Instructions for Claude Code

เว็บพอร์ทัลเติมเกมครบวงจร: Catalog → Checkout → Live Order Center (Deadline: 2027-01-01 19:49)

## ลำดับความสำคัญของแหล่งอ้างอิง
1. `design-ref/FRONTEND_EXAM.pdf` — โจทย์ตัวจริง เป็น Source of Truth (**ห้าม commit**)
2. ไฟล์นี้ — สรุปโจทย์และข้อตกลงของโปรเจกต์
3. ภาพดีไซน์ 01–05B — ใช้อ้างอิงหน้าตา ถ้าตัวเลข สถานะ  หรือกฎธุรกิจขัดกับโจทย์ ให้ยึดโจทย์

ถ้าพบว่าไฟล์นี้ขัดกับโจทย์ ให้แจ้งผู้ใช้และแก้ไฟล์นี้ ระดับความสำคัญของงาน: `[MUST]` ขาดไม่ได้, `[SHOULD]` มีผลกับคะแนนมาก, `[BONUS]` ทำเมื่อส่วนอื่นเสร็จแล้ว

**ไม่ผ่านทันทีถ้า:** ไม่ใช้ Next.js + TypeScript, build ไม่ผ่าน, ไม่มี Live Demo หรือกดชำระเงินซ้ำแล้วได้หลายออเดอร์
**คะแนนถูกจำกัดไม่เกิน 60 ถ้า:** เอกสารอธิบายไม่ตรงกับสิ่งที่โค้ดทำจริง

## Tech Stack & ข้อกำหนดบังคับ
- Node.js 26 (เครื่องพัฒนาใช้ 26.13.0) กำหนด `engines.node` เป็น `26.x` ให้ตรงกันทั้งเครื่อง, CI และ Vercel
- Next.js 16 (App Router) + TypeScript `strict: true` — อ่านเอกสารใน `node_modules/next/dist/docs/` ก่อนใช้ API ของ Next (ดู `AGENTS.md`)
- **ห้ามใช้ `any` โดยไม่มีเหตุผลกำกับ** ถ้าจำเป็นต้องมีคอมเมนต์อธิบายที่บรรทัดนั้น
- Zod v4 สำหรับ validate ข้อมูลที่ขอบระบบ (API, form, SSE) — ใช้ API ของ v4 ไม่ใช่ v3
- ใช้ `src/proxy.ts` (Next 16 เลิกใช้ชื่อ `middleware.ts`)
- `next.config.ts` เปิด `cacheComponents: true` จึงใช้ route segment config `dynamicParams`, `dynamic`, `revalidate`, `fetchCache` ไม่ได้ → locale ที่ไม่รู้จักให้ใช้ `hasLocale` + `notFound()`
- Tailwind CSS v4 (ใช้ `@import "tailwindcss";` และ `@theme` ใน `src/app/globals.css` — ห้ามสร้าง `tailwind.config.js` แบบ v3)
- คัดลอกค่า token ลง `src/app/globals.css` โดยตรง ห้าม `@import` จาก `design-ref/`
- ห้ามใช้ template หรือ starter ที่มีหน้าจอเหล่านี้อยู่แล้ว และอธิบายเหตุผลการเลือก library ใน `ARCHITECTURE.md`

## โฟลเดอร์ดีไซน์อ้างอิง (`design-ref/` — ไม่ Commit ขึ้น GitHub)
- `design-ref/FRONTEND_EXAM.pdf` — โจทย์
- `design-ref/novatop-tokens.css` — ตัวแปรสี/spacing/radius (Light & Dark)
- `design-ref/novatop-tailwind-theme.css` — mapping สำหรับ `@theme` ของ Tailwind v4
- `design-ref/01-Design-Tokens/` — ภาพอ้างอิงสี, ฟอนต์, spacing, CSS variables
- `design-ref/02-Component-Sheet/` — component หลักและสถานะต่างๆ
- `design-ref/03-Public-Screens/` — Header, Catalog, Game Detail (Desktop/Mobile, Light/Dark)
- `design-ref/03B-System-States/` — Catalog Mobile, Loading Skeleton, Empty, Error 429/500, Offline
- `design-ref/04-Login-Checkout/` — OTP Login และ Checkout 3 ขั้น
- `design-ref/05-Order-Center/` — ตาราง 10,000 แถว, ตัวกรอง 8 สถานะ, Cancel Modal, Dark Mode
- `design-ref/05B-Order-Detail/` — หน้ารายละเอียด COMPLETED, PENDING_PAYMENT (ในภาพเขียน `PENDING`), FAILED

## Business Rules (โจทย์ข้อ 3 — ต้องตรงทุกจุด)

### ราคา (ข้อ 3.1)
เก็บและคำนวณเป็นจำนวนเต็ม **"สตางค์"** ห้ามใช้ floating-point คำนวณเงิน และปัดเศษแบบ **half-up ทีละขั้น** ตามลำดับนี้:
1. `discount` = ส่วนลดคูปอง (แบบ % ให้ปัดเศษก่อน แล้วค่อยใช้เพดาน)
2. `afterDiscount` = `subtotal − discount` (ต่ำสุดคือ 0)
3. `fee` คิดจาก `afterDiscount`
   - PromptPay: 0
   - บัตรเครดิต/เดบิต: 2.5%
   - Wallet: 1% แต่ไม่ต่ำกว่า `500` สตางค์ (ใช้ขั้นต่ำแม้ `afterDiscount` เป็น 0 เพราะโจทย์ไม่ได้ยกเว้น)
4. `total` = `afterDiscount + fee`
5. `vatIncluded` = `total × 7 / 107`

หน้า Checkout ต้องแสดงตัวเลขจาก Server (Quote API) เท่านั้น ห้ามคำนวณเองฝั่ง client

| คูปอง | ส่วนลด | ยอดขั้นต่ำ (ก่อนหักส่วนลด) | error code |
|---|---|---|---|
| `SAVE10` | 10% สูงสุด `5000` สตางค์ | `10000` สตางค์ | `COUPON_MIN_NOT_MET` |
| `FLAT30` | `3000` สตางค์ | `20000` สตางค์ | `COUPON_MIN_NOT_MET` |
| `EXPIRED` | 10% | ไม่มี | `COUPON_EXPIRED` (ตอบ error เสมอ) |
| `ONEUSE` | `2000` สตางค์ | ไม่มี | `COUPON_ALREADY_USED` (ใช้ได้ครั้งเดียวต่อผู้ใช้) |
| อื่นๆ | – | – | `COUPON_NOT_FOUND` |

Test vectors ที่ต้องผ่าน (บาท):

| กรณี | ส่วนลด | หลังหัก | ค่าธรรมเนียม | สุทธิ | VAT |
|---|---:|---:|---:|---:|---:|
| 999.00 + SAVE10 + บัตร (ตัวอย่างในโจทย์) | 50.00 | 949.00 | 23.73 | 972.73 | 63.64 |
| 999.00 + SAVE10 + PromptPay | 50.00 | 949.00 | 0.00 | 949.00 | 62.08 |
| 999.00 + SAVE10 + Wallet | 50.00 | 949.00 | 9.49 | 958.49 | 62.70 |
| 84.60 + Wallet | 0.00 | 84.60 | 5.00 | 89.60 | 5.86 |
| 349.00 + บัตร | 0.00 | 349.00 | 8.73 | 357.73 | 23.40 |
| 1,049.00 + SAVE10 + บัตร (ราคาใหม่ในดีไซน์) | 50.00 | 999.00 | 24.98 | 1,023.98 | 66.99 |
| 1,048.95 + SAVE10 + บัตร (999.00 หลัง bump 5% จริง) | 50.00 | 998.95 | 24.97 | 1,023.92 | 66.99 |

### State Machine (ข้อ 3.2)

| สถานะ | ภาษาไทย | เปลี่ยนไปเป็นได้ |
|---|---|---|
| `PENDING_PAYMENT` | รอชำระเงิน | `PAID`, `EXPIRED`, `CANCELLED`, `FAILED` |
| `PAID` | ชำระเงินแล้ว | `PROCESSING`, `REFUNDED` |
| `PROCESSING` | กำลังเติม | `COMPLETED`, `FAILED` |
| `COMPLETED` | สำเร็จ | `REFUNDED` |
| `FAILED` | ล้มเหลว | `REFUNDED` |
| `EXPIRED` | หมดอายุ | (สถานะสุดท้าย) |
| `CANCELLED` | ยกเลิกแล้ว | (สถานะสุดท้าย) |
| `REFUNDED` | คืนเงินแล้ว | (สถานะสุดท้าย) |

- Client ต้องไม่ยอมรับการเปลี่ยนสถานะที่ไม่อยู่ในตารางนี้
- `canCancel` = เฉพาะ `PENDING_PAYMENT`; `isTerminal` = ไม่มีทางออก; `isSseActive` = `!isTerminal`

### Realtime SSE (ข้อ 3.3)
- `GET /api/orders/stream` ส่ง `{ orderId, status, seq, at }` (`at` เป็น ISO UTC) โปรเจกต์นี้รองรับ `reason?: string` เพิ่ม
- Mock Server ต้องจำลอง และ client ต้องรับมือ:
  - event สลับลำดับ: เชื่อ `seq` ที่สูงกว่า (`seq` เพิ่มขึ้นเสมอต่อออเดอร์)
  - event ซ้ำ: ไม่อัปเดตและไม่แจ้งเตือนซ้ำ
  - transition ผิดกฎ: ไม่นำไปใช้และบันทึก warning
  - ตัดการเชื่อมต่อทุก ~60 วินาที: reconnect เองด้วย `Last-Event-ID` และแสดงสถานะการเชื่อมต่อให้ผู้ใช้เห็น

### รูปแบบข้อมูล (ข้อ 3.4)
- Order ID: `ORD-<13 digits>-<3 digits>`
- Player ID: ตัวเลข 6–12 หลัก ในตารางต้อง mask เป็น `12****89`
- **ห้ามใส่ข้อมูลส่วนตัว (Email, Player ID) ใน URL**
- เวลา: `06/11/2026 15:42 น.` เขตเวลา `Asia/Bangkok` ปี ค.ศ. เสมอ ไม่ว่าเครื่องผู้ใช้ตั้ง timezone ใด

### ข้อมูลจำลอง
- OTP `123456`, ชื่อผู้เล่น `MintStar`, รหัสเติมเกม `7KQ4-M2XD-91TB`
- Order ID ตัวอย่าง: สำเร็จ `ORD-2587965432159-458`, รอชำระ `ORD-2587965430871-204`, ล้มเหลว `ORD-2587965418820-617`

## ข้อกำหนดร่วมทุกเฟส (โจทย์ข้อ 5)

**i18n และ Theme (5.1)**
- [MUST] `/th` (ภาษาหลัก) และ `/en`, `<html lang>` เปลี่ยนตามภาษา, จัดรูปแบบเงิน วันที่ และตัวเลขด้วย `Intl`
- [MUST] Light / Dark / System ด้วย `next-themes` ไม่กะพริบเมื่อ hard reload (`suppressHydrationWarning` บน `<html>`)
- [SHOULD] ฟอนต์รองรับไทย ไม่ใส่ letter-spacing ให้ข้อความไทย และ line-height ไม่ตัดสระบนล่าง

**Accessibility (5.2) — WCAG 2.2 AA**
- [MUST] ทำ Checkout ครบด้วยคีย์บอร์ดอย่างเดียว, focus ring ชัด, รองรับ `prefers-reduced-motion`
- [MUST] Form error ผูกกับ input ด้วย `aria-describedby` และเมื่อ submit ไม่ผ่านให้ย้าย focus ไปช่องแรกที่ผิด
- [SHOULD] ตาราง virtualization คง `aria-rowcount` / `aria-rowindex`; axe ไม่พบปัญหา serious/critical
- [SHOULD] คอนทราสต์ตัวอักษร >= 4.5:1 ทั้งสองธีม และสถานะต้องมี icon กับข้อความ ไม่ใช้สีอย่างเดียว

**Performance (5.3)**
- [MUST] Lighthouse Mobile ของ Catalog และ Game Detail: Performance >= 90, LCP < 2.5s, CLS < 0.1
- [SHOULD] First-load JS ของ Catalog <= 180 KB (gzip); ใช้ `next/image` พร้อมขนาด; lazy-load กราฟและ QR
- [BONUS] ส่ง Web Vitals ไป `POST /api/vitals` แล้วสรุปในหน้า Orders

**Security และ Error (5.5, 5.6)**
- [MUST] Sanitize HTML จาก API, ป้องกัน Open Redirect หลัง Login
- [MUST] `error.tsx` / `not-found.tsx` ใช้งานได้จริง ไม่มีหน้าขาว มีปุ่ม Retry และแยกข้อความ Network / Server / Validation / Rate limit
- [SHOULD] Security Headers: CSP, `X-Content-Type-Options`, `Referrer-Policy`, `frame-ancestors`; ป้องกัน CSV Injection

## ขอบเขตแต่ละเฟส

### เฟส 1 — Core Foundation
Design tokens, theme, i18n, `pricing.ts`, `state-machine.ts`, Unit Test, `AI_USAGE.md`

### เฟส 2 — Mock API (ข้อ 4)
- [MUST] ใช้งานได้จริงบน Live Demo และอธิบายใน `ARCHITECTURE.md` ว่าเก็บ state (ออเดอร์ใหม่, Idempotency Key) ที่ไหน และทำไมถึงถูกต้องบน Serverless

| Method | Path | หมายเหตุ |
|---|---|---|
| GET | `/api/games` | `q, platform, category, sort, cursor, limit` |
| GET | `/api/games/:slug` | รวมแพ็กเกจ และคำอธิบาย HTML |
| POST | `/api/player/verify` | `200 {nickname}` / `404` / `422` |
| POST | `/api/quote` | ราคาแยกรายการ, `quoteId`, `expiresAt` (อายุ 5 นาที) |
| POST | `/api/orders` | Header `Idempotency-Key`; key เดิมคืนออเดอร์เดิม; `409 PRICE_CHANGED` |
| GET | `/api/orders` | `status[], q, from, to, sort, page, limit` (ต้อง Login; `q` ค้นเฉพาะ Order ID) |
| GET | `/api/orders/summary` | เพิ่มจากโจทย์: กราฟ 30 วัน (ยอดเงินนับเฉพาะ `COMPLETED`) |
| GET | `/api/orders/:id` | |
| POST | `/api/orders/:id/cancel` | `409` ถ้าสถานะเปลี่ยนไปแล้ว |
| POST | `/api/orders/:id/simulate-payment` | เพิ่มจากโจทย์: จำลองการสแกน PromptPay |
| GET | `/api/orders/stream` | SSE ตามข้อ 3.3 |
| POST | `/api/auth/otp/request`, `/api/auth/otp/verify`, `/api/auth/logout` | session ใน cookie `httpOnly` |

- ทุก request หน่วงแบบสุ่ม 200–1,500 ms
- Dev endpoint ทั้งหมดใช้ `key=<DEV_REVIEW_KEY>` โดยอ่านค่าจาก `process.env.DEV_REVIEW_KEY` ฝั่ง server เท่านั้น (ค่าจริงอยู่ในโจทย์ ให้เก็บใน `.env.local` และ Vercel Env Vars ห้ามเขียนลงโค้ดหรือเอกสารใน repo และห้ามตั้งชื่อขึ้นต้นด้วย `NEXT_PUBLIC_`):
  - `GET /api/__dev/chaos?on=1&key=...` — 15% ตอบ `500` และ 5% ตอบ `429` พร้อม `Retry-After`
  - `POST /api/__dev/bump-prices?key=...` — ขึ้นราคาทุกแพ็กเกจ 5%
  - `POST /api/__dev/set-status?id=<orderId>&status=<STATUS>&key=...` — เปลี่ยนสถานะแล้วส่ง SSE ทันทีด้วย `seq` ถัดไป **โดยไม่ตรวจ State Machine ฝั่ง server** และตอบกลับ event ที่ส่ง
  - `POST /api/__dev/reset?key=...` — เพิ่มจากโจทย์: ล้าง state กลับเป็น seed
- env ที่ต้องมีบน Vercel: `DEV_REVIEW_KEY`, `SESSION_SECRET` (อย่างน้อย 32 ตัวอักษร), `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (ในเครื่องไม่ตั้ง Redis จะใช้ memory) ส่วน `SITE_URL` ตั้งเฉพาะเมื่อใช้โดเมนของตัวเอง
- ทุก endpoint ใน `/api/orders` ต้อง Login; ข้อผิดพลาดใช้รูปแบบ `{ error: { code, message, details? } }` และหน้าจอเลือกข้อความจาก `code`
- `/api/orders/stream` ไม่ตอบ `500`/`429` จาก Chaos Mode แต่ตัดการเชื่อมต่อก่อนเวลาแทน เพราะ `EventSource` ไม่ต่อใหม่ถ้าไม่ได้ `200`
- รายละเอียดการเก็บ state และข้อจำกัดอยู่ใน `ARCHITECTURE.md`
- ⚠️ path มีขีดล่าง **สองตัว** (`__dev`) ตามโจทย์ แต่ Next.js ไม่ route โฟลเดอร์ที่ขึ้นต้นด้วย `_` ต้องตั้งชื่อโฟลเดอร์เป็น `src/app/api/%5F%5Fdev/`
- Seed:
  - เกมไม่น้อยกว่า 30 เกม และมีชื่อไทยยาวมากอย่างน้อย 1 เกม
  - `starfall-legends`: `84.60`, `99.99`, `100.00`, `150.00`, `199.99`, `200.00`, `349.00`, `999.00` (1,200 Crystals), `2,990.00` (3,800 Crystals — สินค้าหมด)
  - `pixel-kingdom`: ใช้คำอธิบาย HTML ที่มี XSS ตามโจทย์ข้อ 4 ทุกตัวอักษร
  - ออเดอร์ 10,000 รายการแบบ deterministic (seed คงที่) ครบทุกสถานะ บางรายการมี nickname ขึ้นต้นด้วย `=`, `+`, `-` หรือ `@`

### เฟส 3 — Header, Catalog, Game Detail (ข้อ 2.1, 2.2, 5.4)
- [MUST] Catalog `/[locale]`: ค้นหา (debounce), กรอง platform/category, เรียงยอดนิยม/ราคา/ชื่อ; ทุกค่าอยู่ใน URL และปุ่ม Back ถูกต้อง; รายชื่อเกม render จาก Server
- [SHOULD] Infinite scroll หรือ cursor pagination ที่ใช้คีย์บอร์ดได้
- [MUST] Game Detail `/[locale]/games/[slug]`: เลือกแพ็กเกจ (สินค้าหมดกดไม่ได้และบอกเหตุผล), ราคา, ปุ่มไป Checkout; HTML แสดงได้เฉพาะ `p, b, i, ul, li, a`
- [SHOULD] Breadcrumb, JSON-LD (`Product` + `Offer` + `BreadcrumbList`), OG Image แบบ dynamic ต่อเกม
- [MUST] Metadata ต่อหน้า: title, description, canonical, hreflang th/en/x-default, Open Graph ด้วย URL ของ Production จริง
- [MUST] `sitemap.xml`, `robots.txt`; ห้าม index `/orders`, `/checkout`, `/login`

### เฟส 4 — Login และ Checkout (ข้อ 2.3, 2.4)
- [MUST] Login Email + OTP; ทุกหน้าใน `/orders` ต้อง Login ก่อน แล้ว redirect กลับหน้าเดิม
- [MUST] ขั้น 1: ตรวจ Player ID แบบ async (debounce) แสดงชื่อในเกม และผลต้องเป็นของค่าล่าสุดเสมอ
- [MUST] ขั้น 2: PromptPay / บัตรเครดิต (mock) / Wallet, คูปองพร้อม error แยกประเภท, สรุปราคาจาก Quote API
- [MUST] ขั้น 3: กดซ้ำได้ออเดอร์เดียว (`Idempotency-Key`); `409 PRICE_CHANGED` แสดง Modal เทียบราคาและให้ยืนยันอีกครั้ง; PromptPay แสดง QR พร้อมนับถอยหลัง 15 นาทีแล้วแสดงหมดอายุ
- [MUST] Refresh หรือ Back/Next ข้อมูลไม่หาย และ Refresh หลังชำระแล้วไม่สร้างออเดอร์ซ้ำ
- [SHOULD] เปลี่ยนขั้นแล้วย้าย focus ไปหัวข้อ และ Screen Reader อ่านได้ว่าอยู่ขั้นที่เท่าไรจากทั้งหมด

### เฟส 5 — Order Center และ Order Detail (ข้อ 2.5, 2.6)
- [MUST] 10,000 แถวต่อผู้ใช้ scroll ลื่น DOM ไม่ render ทุกแถว; กรองหลายสถานะ/ช่วงวันที่/Order ID และเรียงคอลัมน์ได้ ทุกค่าอยู่ใน URL
- [MUST] SSE realtime พร้อมประกาศให้ Screen Reader; Order ID มีปุ่ม Copy
- [MUST] ยกเลิกเฉพาะ `PENDING_PAYMENT` ผ่าน Confirm Dialog (focus trap, Esc, คืน focus) แบบ optimistic และ rollback เมื่อ Server ปฏิเสธ
- [SHOULD] Export CSV (สูงสุด 10,000 แถว) UI ไม่ค้าง, Excel อ่านไทยได้, กัน CSV Injection
- [SHOULD] กราฟยอดเติมรายวัน 30 วันและสัดส่วนสถานะ พร้อมตารางหรือคำอธิบายทางเลือก
- [MUST] Order Detail `/[locale]/orders/[id]`: Timeline แบบ realtime; [SHOULD] Print stylesheet A4
- [BONUS] Offline (PWA / Service Worker), Command Palette (`⌘K` / `Ctrl+K`)

### เฟส 6 — Testing, CI, Deploy, เอกสาร (ข้อ 5.7 และการส่งงาน)
- [MUST] Playwright E2E: Checkout สำเร็จ, กดชำระซ้ำได้ 1 ออเดอร์, `PRICE_CHANGED`
- [MUST] GitHub Actions บน Pull Request: lint → typecheck → unit test → build → E2E
- [SHOULD] axe ใน E2E, Coverage ของ `src/lib/` >= 80%, Component Test และ Storybook พร้อม deploy
- [MUST] Live Demo ที่ Chaos Mode และ dev endpoint ใช้งานได้
- ตัดออกแล้ว: Component Test, Storybook, PWA, Command Palette, `/api/vitals` (เหตุผลอยู่ใน `README.md`)
- [MUST] ส่งลิงก์ Claude Design ที่เปิดได้โดยไม่ต้องขอสิทธิ์ (Design Tokens, Component Sheet, ทุกหน้าจอ Desktop/Mobile, Prototype ของ Checkout) และ repo ต้องเป็น Public หรือเชิญ reviewer
- `README.md`: วิธีรัน, สิ่งที่ทำ/ไม่ได้ทำตามระดับ, คำตอบ SEO (หน้าไหน index และกันด้วยวิธีใด, rendering strategy ของแต่ละหน้า), ผล Lighthouse และ `next build`
- `ARCHITECTURE.md`: แผนภาพโครงสร้าง, เส้นแบ่ง Server/Client Component, วิธี sync token, ADR อย่างน้อย 3 เรื่อง
- `AI_USAGE.md`: งานที่ใช้ AI (ดีไซน์และโค้ด), prompt สำคัญ, จุดที่ AI ผิดแล้วแก้

## จุดที่ต้องปรับให้ดีกว่าภาพดีไซน์ตอนลงโค้ดจริง
1. เมนูบน Header แยกป้ายตาม locale: TH ใช้ `หน้าแรก`, EN ใช้ `Catalog` (ไม่แสดง `หน้าแรก / Catalog` พร้อมกัน)
2. การ์ด `สรุปรายการ` บน Desktop (Game Detail & Checkout) ตั้งเป็น `sticky`
3. ชื่อเกมไทยยาวใช้ `line-clamp-2` พร้อม `line-height >= 1.5` และ `padding-bottom` กันสระบน–ล่างแหว่ง
4. หน้า OTP: เพิ่มตัวนับถอยหลังก่อนกดส่งรหัสใหม่, รองรับ paste เลข 6 หลัก, ใส่ `autocomplete="one-time-code"`, `aria-invalid`, `role="alert"`
5. Checkout Step 1 กัน race condition (ทิ้ง response เก่าเมื่อ Player ID เปลี่ยน); Step 2 แสดงค่าธรรมเนียม Wallet 1% (ขั้นต่ำ ฿5.00) ซึ่งภาพดีไซน์ไม่ได้ระบุ; Step 3 ระหว่าง loading / idempotency lock ให้ disable ลิงก์ `แก้ไข` ฝั่งซ้ายด้วย
6. Cancel Confirm Modal ตั้ง `initialFocus` ไปที่ปุ่มปลอดภัย `เก็บคำสั่งซื้อไว้` และเช็กคอนทราสต์สีแดงบนพื้นชมพูให้ผ่าน 4.5:1 ทั้ง Light/Dark
7. System States (`03B`): Error `429` อ่าน `Retry-After` มานับถอยหลังและ disable ปุ่มลองอีกครั้งชั่วคราว; Offline banner ใช้ `role="alert"`/`aria-live="polite"` และคงแคชเดิมถ้ามี; Skeleton ใส่ `aria-busy="true"` และรองรับ `prefers-reduced-motion`
8. Order Detail (`05B`):
   - เปิด SSE ตาม `isSseActive` ซึ่งรวม `COMPLETED` และ `FAILED` เพราะยังไป `REFUNDED` ได้
   - `FAILED` มาได้สองทาง ให้ดูจากประวัติสถานะ: จาก `PENDING_PAYMENT` (ยังไม่ตัดเงิน) แสดงข้อความ "ยังไม่มีการตัดเงิน" และปุ่ม `ลองชำระอีกครั้ง`; จาก `PROCESSING` (ตัดเงินแล้ว) **ห้าม**แสดงทั้งสองอย่าง ให้แจ้งเรื่องการคืนเงินแทน
   - ปุ่ม `ลองชำระอีกครั้ง` ต้องสร้างออเดอร์ใหม่พร้อม `Idempotency-Key` ใหม่ ห้ามย้อนสถานะเดิม
   - กรอบกล่องรหัสเติมเกมใช้เส้นประเหมือนกันทั้ง Desktop/Mobile และแจ้ง `aria-live="polite"` เมื่อคัดลอกสำเร็จ
   - บน Desktop สถานะ `PENDING_PAYMENT` แสดงการ์ด QR PromptPay ฝั่งซ้ายใต้ประวัติสถานะ

## กติกาการทำงาน
- ทำทีละเฟสตามที่ผู้ใช้สั่งเท่านั้น (ห้ามทำข้ามเฟส)
- เริ่มทุกเฟสด้วยการเสนอแผนไฟล์ที่จะสร้าง/แก้ และรอผู้ใช้อนุมัติก่อนแก้ไขไฟล์
- เมื่อเขียนโค้ดให้ระบุ path ชัดเจนและเขียนโค้ดเต็มไฟล์ (ไม่ย่อ)
- จบแต่ละเฟสให้สรุปคำสั่งเช็ก (`npm run lint`, `npm run typecheck`, `npm test`, `npm run build`) และประเด็นที่ต่างจากดีไซน์เพื่อให้บันทึกใน `AI_USAGE.md`
- โจทย์ต้องการ commit history จริงตามลำดับงาน: จบแต่ละขั้นให้เสนอข้อความ commit และ commit เมื่อผู้ใช้สั่ง ห้ามรวมทั้งงานเป็น commit เดียว
- ห้าม Commit โฟลเดอร์ `design-ref/` (รวมไฟล์โจทย์) หรือไฟล์ `.env` / secrets ขึ้น GitHub
