# NovaTop — Project Instructions for Claude Code

เว็บพอร์ทัลเติมเกม (Deadline: 2027-01-01 19:49) พัฒนาตามชุดดีไซน์ 01–05B ในโฟลเดอร์ `design-ref/`

## Tech Stack & ข้อกำหนดบังคับ
- Next.js (App Router) + TypeScript (`strict: true`)
- Tailwind CSS v4 (ใช้ `@import "tailwindcss";` และ `@theme` ใน `src/app/globals.css` — ห้ามสร้าง `tailwind.config.js` แบบ v3)
- Theme: Light / Dark / System ด้วย `next-themes` (ใส่ `suppressHydrationWarning` บน `<html>`)
- i18n: รองรับ `/th` (ภาษาหลัก) และ `/en`
- Accessibility: มาตรฐาน WCAG AA (คอนทราสต์ตัวอักษร >= 4.5:1, keyboard navigation, focus ring ชัด, `aria-live` สำหรับแจ้งเตือน/SSE)
- ความปลอดภัย: sanitize HTML บนหน้า Game Detail ก่อนเรนเดอร์

## โฟลเดอร์ดีไซน์อ้างอิง (`design-ref/` — ไม่ Commit ขึ้น GitHub)
- `design-ref/novatop-tokens.css` — ตัวแปรสี/spacing/radius (Light & Dark)
- `design-ref/novatop-tailwind-theme.css` — mapping สำหรับ `@theme` ของ Tailwind v4
- `design-ref/01-Design-Tokens/` — ภาพอ้างอิงสี, ฟอนต์, spacing, CSS variables
- `design-ref/02-Component-Sheet/` — component หลักและสถานะต่างๆ
- `design-ref/03-Public-Screens/` — Header, Catalog, Game Detail (Desktop/Mobile, Light/Dark)
- `design-ref/03B-System-States/` — Catalog Mobile, Loading Skeleton, Empty, Error 429/500, Offline
- `design-ref/04-Login&Checkout/` — OTP Login และ Checkout 3 ขั้น (ถ้าเปลี่ยนชื่อโฟลเดอร์ให้แก้บรรทัดนี้เป็น `04-Login-Checkout`)
- `design-ref/05-Order-Center/` — ตาราง 10,000 แถว, ตัวกรอง 8 สถานะ, Cancel Modal, Dark Mode
- `design-ref/05B-Order-Detail/` — หน้ารายละเอียด COMPLETED, PENDING, FAILED

## Business Logic & Test Vectors (ห้ามเพี้ยน)
- **ราคาทั้งหมดคำนวณเป็นจำนวนเต็ม "สตางค์" (integer)** และปัดเศษแบบ **half-up** เท่านั้น ห้ามใช้ floating-point คำนวณเงินตรงๆ
- แพ็กเกจตัวอย่าง `Starfall Legends` (บาท): `84.60`, `99.99`, `100.00`, `150.00`, `199.99`, `200.00`, `349.00`, `999.00` (1,200 Crystals), `2,990.00` (3,800 Crystals — Out of stock / Disabled)
- คูปอง `SAVE10`: ลด 10% สูงสุด `฿50.00` (`5000` สตางค์)
- ค่าธรรมเนียมบัตรเครดิต/เดบิต: `2.5%` จากราคาหลังหักส่วนลด (PromptPay / Wallet ไม่มีค่าธรรมเนียม)
- VAT `7%` แบบรวมในราคา (คำนวณจากยอดสุทธิ × 7 ÷ 107 ปัดแบบ half-up)
- สูตรที่ต้องผ่าน Unit Test 100%:
  1. `999.00` + `SAVE10` + บัตรเครดิต → ลด `50.00`, หลังหัก `949.00`, ค่าบัตร `23.73`, สุทธิ `972.73`, VAT `63.64`
  2. `999.00` + `SAVE10` + PromptPay/Wallet → สุทธิ `949.00`, VAT `62.08`
  3. `349.00` + บัตรเครดิต → ค่าบัตร `8.73`, สุทธิ `357.73`, VAT `23.40`
  4. `409 PRICE_CHANGED` (`1,049.00` + `SAVE10` + บัตรเครดิต) → หลังหัก `999.00`, ค่าบัตร `24.98`, สุทธิ `1,023.98`
- Order ID format: `ORD-<13 digits>-<3 digits>`
- Masked Player ID format: `12****89`
- รูปแบบเวลาไทย: `06/11/2026 15:42 น.`
- สถานะออเดอร์ครบ 8 สถานะ:
  - `PENDING` — รอชำระเงิน
  - `PAID` — ชำระเงินแล้ว
  - `PROCESSING` — กำลังเติม
  - `COMPLETED` — สำเร็จ
  - `FAILED` — ล้มเหลว
  - `EXPIRED` — หมดอายุ
  - `CANCELLED` — ยกเลิกแล้ว
  - `REFUNDED` — คืนเงินแล้ว
- ข้อมูลจำลองทดสอบ: OTP `123456`, ชื่อผู้เล่น `MintStar`, รหัสเติมเกม `7KQ4-M2XD-91TB`, ตัวอย่าง Order ID:
  - สำเร็จ: `ORD-2587965432159-458`
  - รอชำระ: `ORD-2587965430871-204`
  - ล้มเหลว: `ORD-2587965418820-617`

## จุดที่ต้องปรับให้ดีกว่าภาพดีไซน์ตอนลงโค้ดจริง
1. เมนูบน Header แยกป้ายตาม locale: TH ใช้ `หน้าแรก`, EN ใช้ `Catalog` (ไม่แสดง `หน้าแรก / Catalog` พร้อมกัน)
2. การ์ด `สรุปรายการ` บน Desktop (Game Detail & Checkout) ตั้งเป็น `sticky`
3. ชื่อเกมไทยยาวใช้ `line-clamp-2` พร้อม `line-height >= 1.5` และ `padding-bottom` กันสระบน–ล่างแหว่ง
4. หน้า OTP: เพิ่มตัวนับถอยหลังก่อนกดส่งรหัสใหม่, รองรับ paste เลข 6 หลัก, ใส่ `autocomplete="one-time-code"`, `aria-invalid`, `role="alert"`
5. Checkout Step 1 กัน race condition (ทิ้ง response เก่าเมื่อ Player ID เปลี่ยน); Step 3 ระหว่าง loading / idempotency lock ให้ disable ลิงก์ `แก้ไข` ฝั่งซ้ายด้วย
6. Cancel Confirm Modal ตั้ง `initialFocus` ไปที่ปุ่มปลอดภัย `เก็บคำสั่งซื้อไว้` และเช็กคอนทราสต์สีแดงบนพื้นชมพูให้ผ่าน 4.5:1 ทั้ง Light/Dark
7. System States (`03B`): Error `429` อ่าน `Retry-After` มานับถอยหลังและ disable ปุ่มลองอีกครั้งชั่วคราว; Offline banner ใช้ `role="alert"`/`aria-live="polite"` และคงแคชเดิมถ้ามี; Skeleton ใส่ `aria-busy="true"` และรองรับ `prefers-reduced-motion`
8. Order Detail (`05B`): เปิด SSE เฉพาะสถานะที่ยังไม่เป็นปลายทาง, กรอบกล่องรหัสเติมเกมใช้เส้นประเหมือนกันทั้ง Desktop/Mobile, แจ้ง `aria-live="polite"` เมื่อคัดลอกสำเร็จ, ปุ่ม `ลองชำระอีกครั้ง` ใน `FAILED` ต้องสร้างออเดอร์ใหม่พร้อม `Idempotency-Key` ใหม่ (ไม่ย้อนสถานะผิดกฎ State Machine), และแสดงการ์ด QR PromptPay ฝั่งซ้ายใต้ประวัติสถานะในสถานะ `PENDING` บน Desktop

## กติกาการทำงาน
- ทำทีละเฟสตามที่ผู้ใช้สั่งเท่านั้น (ห้ามทำข้ามเฟส)
- เริ่มทุกเฟสด้วยการเสนอแผนไฟล์ที่จะสร้าง/แก้ และรอผู้ใช้อนุมัติก่อนแก้ไขไฟล์
- เมื่อเขียนโค้ดให้ระบุ path ชัดเจนและเขียนโค้ดเต็มไฟล์ (ไม่ย่อ)
- จบแต่ละเฟสให้สรุปคำสั่งเช็ก (`npm test`, `npm run build`) และประเด็นที่ต่างจากดีไซน์เพื่อให้บันทึกใน `AI_USAGE.md`
- ห้าม Commit โฟลเดอร์ `design-ref/` หรือไฟล์ `.env` / secrets ขึ้น GitHub