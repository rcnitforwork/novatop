# การใช้ AI ในโปรเจกต์ NovaTop

เอกสารนี้บันทึกว่าใช้ AI ทำอะไร สั่งอย่างไร AI ผิดตรงไหน และแก้อย่างไร อัปเดตเมื่อจบแต่ละเฟส

## เครื่องมือ

| เครื่องมือ | ใช้ทำอะไร |
|---|---|
| Claude Design | ออกแบบหน้าจอ 01–05B และ design tokens (สี, ฟอนต์, ระยะห่าง) |
| Claude Code (Claude Opus 5.6) | วางแผน เขียนโค้ด เขียนเทสต์ และร่างเอกสาร |
| Gemini | ช่วยผู้พัฒนารีวิวแผน, diff โค้ด และเอกสาร |

## วิธีทำงาน

1. AI เสนอแผนก่อนเขียนโค้ด ผู้พัฒนาตรวจและสั่งแก้จนอนุมัติ (แผนเฟส 1 ไม่ผ่าน 3 รอบ อนุมัติรอบที่ 4)
2. AI ทำทีละขั้น และหยุดให้ผู้พัฒนาตรวจก่อน commit ยกเว้นเฟส 2 ขั้นที่ 4–7 ที่ผู้พัฒนาสั่งให้ทำต่อเนื่อง โดยแยก commit และต้องผ่านการตรวจทุกขั้น
3. ทุกขั้นที่มีโค้ดต้องผ่าน `build`, `lint`, `typecheck` และเทสต์ที่มีอยู่ในขั้นนั้น
4. ถ้าเอกสารขัดกัน ให้ยึดโจทย์ก่อน แล้วจึงเป็น `CLAUDE.md` และภาพดีไซน์

## งานออกแบบ

ภาพที่ได้จาก AI: Design Tokens, Component Sheet, Header/Catalog/Game Detail, สถานะของระบบ, Login/Checkout, Order Center และ Order Detail

**Prompt สำคัญที่ใช้ใน Claude Design**

ไฟล์งาน "NovaTop design system foundation" มี 7 หน้า ผู้พัฒนาสั่ง Claude Design ด้วย prompt 5 ชุดตามลำดับ ข้อความด้านล่างเป็นต้นฉบับ

**สิ่งที่สั่งแก้ระหว่างออกแบบ** (อยู่ใน prompt ที่ 2, 4 และ 5)

- ป้ายสถานะ `COMPLETED` และ `FAILED` ให้เป็น "สำเร็จ" และ "ล้มเหลว", รูปแบบ Order ID, สกุลเงินจาก $ เป็น ฿ และเพิ่ม mapping ของฟอนต์กับ radius ใน `@theme`
- หน้า `03B — System States` และ Catalog บนมือถือที่ขาดไปจากขั้นที่ 3 ต้องสั่งซ้ำสองครั้ง

<details>
<summary>Prompt 1: Design Tokens</summary>

```text
Create a complete Design System Foundation page for "NovaTop" — a modern, trustworthy game top-up web application (Catalog → Checkout → Live Order Center) supporting Thai (TH) and English (EN).

Build an organized "01 — Design Tokens" canvas containing:
1. Color Tokens (Semantic naming — MUST use the exact same CSS variable names for both Light Mode and Dark Mode side-by-side):
   - Surfaces: --bg-canvas, --bg-surface, --bg-surface-elevated, --bg-subtle
   - Text: --text-primary, --text-secondary, --text-muted, --text-inverse
   - Borders: --border-default, --border-strong, --border-focus
   - Brand: --brand-primary, --brand-primary-hover, --brand-primary-subtle
   - Semantic Status (ensure ALL text/icon-on-background combinations strictly pass WCAG 2.2 AA contrast >= 4.5:1 in BOTH Light and Dark themes):
     --status-pending-bg/fg, --status-paid-bg/fg, --status-processing-bg/fg, --status-completed-bg/fg, --status-failed-bg/fg, --status-expired-bg/fg, --status-cancelled-bg/fg, --status-refunded-bg/fg
   - Focus Ring: --ring-focus (high visibility 2px ring with 2px offset)
2. Typography Scale (Bilingual TH + EN):
   - Primary font: "IBM Plex Sans Thai" (with Inter/system fallback) for Thai & English, Monospace: "JetBrains Mono" for Order IDs, prices, and codes.
   - CRITICAL Thai typography rules: letter-spacing MUST be 0 (never add letter-spacing to Thai text), and line-height must be >= 1.5 for body / >= 1.35 for headings so Thai upper/lower vowels and tone marks (เช่น ไม้โท สระอี สระอุ ในคำว่า "ผู้ซื้อ", "ปุ่มยืนยัน", "กำลังเติม") are never clipped.
   - Show sample specimens in both Thai and English for Display, H1, H2, H3, Body, Small, Caption, and Tabular Numerals (font-variant-numeric: tabular-nums) for prices.
3. Spacing Scale (--space-1 to --space-12: 4px, 8px, 12px, 16px, 20px, 24px, 32px, 40px, 48px) and Border Radius Scale (--radius-sm: 6px, --radius-md: 10px, --radius-lg: 14px, --radius-xl: 20px, --radius-full: 9999px).
4. Include a clean copyable CSS Variables reference block on the sheet so these exact tokens can be synced 1:1 into Next.js CSS/Tailwind.
```

</details>

<details>
<summary>Prompt 2: แก้ Design Tokens และสร้าง Component Sheet</summary>

```text
Before proceeding, please make 3 small fixes to "01 - Design Tokens" to match the specification:
1. Update the Thai labels for COMPLETED to "สำเร็จ" (not "เติมสำเร็จ") and FAILED to "ล้มเหลว" (not "เติมไม่สำเร็จ").
2. Update the Order ID example to the exact format ORD-2587965432159-458 (instead of NT-20261228-0417).
3. Update the Tabular Numerals currency examples to Thai Baht (฿) instead of USD ($), and add --font-sans, --font-mono, and --radius-* mappings into the Tailwind v4 @theme inline block.

After updating those, proceed to Step 2 and create the "02 — Component Sheet" artboard using these exact tokens in both Light and Dark themes (all 6 states: default, hover, focus, disabled, loading, error where applicable) for:
Button, Input, Select/Multi-select, Status Badge (all 8 statuses with distinct icons + exact Thai labels), Stepper (3 steps), Modal (Cancel Confirm + 409 PRICE_CHANGED), Toast, and Order Table Row (with masked Player ID 12****89, copyable ORD-2587965432159-458, and Thai timestamp 06/11/2026 15:42 น.).
```

</details>

<details>
<summary>Prompt 3: Header, Catalog, Game Detail และ System States</summary>

```text
Great, "02 — Component Sheet" is approved. Now proceed to Step 3: create the Public Screens using the exact NovaTop Design System tokens and components, in BOTH Desktop (1440px) and Mobile (390px) viewports (use Light mode as primary, plus include at least one Dark mode preview of Catalog or Game Detail so both themes are visible in context).

1. Shared Global Header:
   - NovaTop logo, nav links ("หน้าแรก / Catalog" and "ออเดอร์ของฉัน"), Language switcher (TH / EN), Theme switcher (Light / Dark / System), and Login / User profile menu.

2. Catalog Page (/[locale]) — Desktop (1440) & Mobile (390):
   - Search bar with clear button, Filter controls for Platform (Mobile, PC, Console) and Category (RPG, MOBA, FPS, Sandbox), Sort dropdown ("ยอดนิยม", "ราคา", "ชื่อ").
   - Active filter chips reflecting URL state + "ล้างตัวกรอง" button.
   - Responsive Game Card Grid featuring popular games including "Starfall Legends", "Pixel Kingdom", AND at least one game with a very long Thai title such as "ตำนานนักรบผู้พิชิตดินแดนแห่งแสงดาวและห้วงมิติอันไร้ที่สิ้นสุด ภาคปฐมบท" truncated neatly to 2 lines with ellipsis without breaking card height or clipping Thai upper/lower vowels (use --thai-clip-pad / line-height >= 1.5).
   - Keyboard-accessible Load More / Cursor Pagination footer.

3. Game Detail Page (/[locale]/games/starfall-legends) — Desktop (1440) & Mobile (390):
   - Breadcrumb: หน้าแรก > RPG > Starfall Legends.
   - Game banner, title, platform/category badges, and clean sanitized HTML description block (bold text, bullet list, safe link).
   - Package Selection Grid for "Starfall Legends" using exact prices in Thai Baht (฿): ฿84.60, ฿99.99, ฿100.00, ฿150.00, ฿199.99, ฿200.00, ฿349.00, ฿999.00 (selected state), and ฿2,990.00 (DISABLED / Out of Stock state clearly labeled "สินค้าหมดชั่วคราว" and non-clickable).
   - Summary bar / CTA button "ดำเนินการเติมเกม" showing the selected package price (฿999.00).

4. System States Showcase ("03B — System States", Desktop & Mobile):
   - Loading State: Skeleton cards and package placeholders matching exact layout (preventing layout shift).
   - Empty State: 0 search/filter results with clear icon/message and "ล้างตัวกรองทั้งหมด" action.
   - Error State: Server 500 / Rate Limit 429 error card with friendly Thai copy and "ลองอีกครั้ง" button (never a blank screen).
   - Offline State: Offline banner + fallback state indicating no internet connection.
```

</details>

<details>
<summary>Prompt 4: System States ที่ขาด, Login, Checkout และหน้าออเดอร์</summary>

```text
Great job on the Step 3 screens! To finish the entire design package cleanly and quickly, please generate the remaining screens using the exact NovaTop tokens and components:

1. Missing from Step 3 — "03B — System States" (Desktop 1440 & Mobile 390, Light mode):
   - Loading Skeleton (Catalog grid + Game Detail packages matching layout shift-free)
   - Empty State (0 results + "ล้างตัวกรองทั้งหมด" button)
   - Error State (500 / 429 card with friendly Thai copy + "ลองอีกครั้ง" button)
   - Offline State (top banner + fallback message)
   - Also include a quick Mobile 390 view of the main Catalog grid (not just the filter sheet).

2. Step 4 — Login (OTP) & Checkout 3-Step Flow (Desktop 1440 & Mobile 390, Light primary):
   - Login Page (/[locale]/login): email or phone input, "ส่งรหัส OTP" button, 6-digit OTP input state (hint for test code 123456), validation error & resend countdown.
   - Checkout Page (/[locale]/checkout) with 3-step Stepper ("1. ยืนยัน Player ID", "2. วิธีชำระเงิน & คูปอง", "3. ยืนยัน & ชำระเงิน"):
     * Step 1: Player ID input, verify loading/success state (showing found nickname), invalid error state, race-condition safe messaging.
     * Step 2: Payment method selector (PromptPay, บัตรเครดิต / เดบิต, NovaTop Wallet), coupon input ("SAVE10" applied showing -฿50.00 cap), live price breakdown matching exact math: ฿999.00 - ฿50.00 = ฿949.00, card fee (2.5%) ฿23.73, Net ฿972.73 (incl. VAT ฿63.64).
     * Step 3: Order review summary, "ยืนยัน & ชำระเงิน" button (loading/idempotency locked state), PromptPay QR view with 15:00 countdown timer, plus the 409 PRICE_CHANGED modal trigger state.

3. Step 5 — Order Center & Order Detail (Desktop 1440 & Mobile 390, Light primary + Dark preview of Order Center if space allows):
   - Order Center (/[locale]/orders): Search bar, Status multi-select filter (all 8 statuses), date range, CSV Export button for selected rows, live SSE connection indicator ("เชื่อมต่อสด" / "กำลังเชื่อมต่อใหม่"), table showing ORD-2587965432159-458 with copy button, masked Player ID (12****89), package, ฿ price, status badge, Thai timestamp (06/11/2026 15:42 น.), actions ("ดูรายละเอียด" / "ยกเลิก" only on cancellable rows), Cancel confirm modal, and pagination/row count for 10,000 orders. On Mobile 390, convert rows into clean stacked Order Cards.
   - Order Detail (/[locale]/orders/ORD-2587965432159-458): Full status header + timeline (audit log of state transitions with timestamps), masked Player ID, payment breakdown (matching checkout), copyable Order ID & top-up code (7KQ4-M2XD-91TB), retry/cancel actions where valid.
```

</details>

<details>
<summary>Prompt 5: System States, Order Center และ Order Detail</summary>

```text
Step 4 is approved! Let's finish the remaining screens in one final pass using the exact NovaTop tokens and components (Light primary + Dark preview on Order Center):

1. "03B — System States" (Desktop 1440 & Mobile 390):
   - Loading Skeleton (Catalog grid & Game Detail packages matching exact layout to prevent CLS)
   - Empty State (0 search/filter results + "ล้างตัวกรองทั้งหมด" button)
   - Error State (500 / 429 card with friendly Thai copy + "ลองอีกครั้ง" button)
   - Offline State (top offline banner + fallback notice)
   - Quick Mobile 390 view of the main Catalog card grid (2 columns or clean stack).

2. "05 — Order Center" (/[locale]/orders) — Desktop 1440 (Light & Dark) & Mobile 390:
   - Search bar, Status multi-select filter (all 8 statuses), date range filter, CSV Export button for selected rows, and live SSE status pill ("เชื่อมต่อสด" / "กำลังเชื่อมต่อใหม่").
   - Table (Desktop) showing ORD-2587965432159-458 with checkbox + copy button, masked Player ID (12****89), package, ฿ price, status badge, Thai timestamp (06/11/2026 15:42 น.), and actions ("ดูรายละเอียด" / "ยกเลิก" enabled only for cancellable statuses). Show pagination/summary for 10,000 orders.
   - Mobile 390: clean stacked Order Cards with the same key info and actions.

3. "05B — Order Detail" (/[locale]/orders/ORD-2587965432159-458) — Desktop 1440 & Mobile 390:
   - Status header badge + vertical transition Timeline / audit log with Thai timestamps.
   - Masked Player ID (12****89), copyable Order ID & top-up code (7KQ4-M2XD-91TB), payment breakdown matching checkout (฿999.00 - ฿50.00 = ฿949.00, card fee ฿23.73, Net ฿972.73, VAT ฿63.64).
   - Valid action buttons (e.g., "ยกเลิกคำสั่งซื้อ" / "ดาวน์โหลดใบเสร็จ" / "ลองชำระอีกครั้ง").
```

</details>

**ลิงก์งานออกแบบ และ Prototype ของ Checkout**

- งานออกแบบทั้งหมด: [NovaTop design system foundation](https://claude.ai/artifact/1Qrbz3eBcsGQbfRhw8K9iL#play-694ae70eac50)
- Prototype: ใช้ลิงก์เดียวกัน เปิดหน้า "04 — Login & Checkout" แล้วกดปุ่ม Play (▷)

ผู้พัฒนาทดสอบแล้วว่าเปิดในหน้าต่าง Incognito ได้โดยไม่ต้องขอสิทธิ์ และใน Prototype กดเปลี่ยนหน้าได้ทุกหน้า รวมทุกขั้นของ Checkout

## เฟส 1 — Core Foundation

### งานที่ AI ทำ

| งาน | ไฟล์ |
|---|---|
| Design tokens และธีม Light / Dark / System | `src/app/globals.css`, `src/components/theme-provider.tsx`, `src/app/[locale]/layout.tsx` |
| สองภาษา การ redirect และการจัดรูปแบบเงิน/เวลา | `src/i18n/`, `src/proxy.ts` |
| คำนวณราคา คูปอง ค่าธรรมเนียม และ VAT | `src/lib/pricing.ts` |
| สถานะออเดอร์และการรับ event จาก SSE | `src/lib/state-machine.ts` |
| Unit test 227 ข้อ | `src/**/*.test.ts` |

### Prompt สำคัญ

สรุปจากคำสั่งจริง ไม่ได้คัดลอกมาทั้งข้อความ

- อ่านบริบทของโปรเจกต์ เสนอแผนไฟล์และตาราง transition ของเฟส 1 แล้วรออนุมัติก่อนแก้ไฟล์
- เปลี่ยนมายึดไฟล์โจทย์เป็น Source of Truth แล้วแก้ `CLAUDE.md` กับแผนให้ตรง ทั้ง state machine, คูปอง, การจัดรูปแบบด้วย `Intl`, token และเอกสาร
- คูณและหารเงินด้วย BigInt และปัดแบบ half-up
- ให้ event ที่มาสลับลำดับรอ event ที่ขาด จำกัดจำนวนที่เก็บ และห้ามแก้ state เดิม
- เอาค่าคีย์ของ dev endpoint ออกจากเอกสาร แล้วใช้ environment variable แทน

### จุดที่ AI ผิดหรือคลาดเคลื่อน แล้วแก้

**กฎธุรกิจ** แผนรอบแรกทำก่อนมีไฟล์โจทย์ โดยอิงบรีฟและภาพดีไซน์ จึงผิดหลายข้อ และแก้ทั้งหมดก่อนเขียนโค้ด

| สิ่งที่ผิด | ตามโจทย์ |
|---|---|
| ใช้สถานะ `PENDING` | `PENDING_PAYMENT` |
| AI แนะนำให้มี `PROCESSING → REFUNDED` | ไม่มีเส้นทางนี้ |
| ให้ `COMPLETED` และ `FAILED` เป็นสถานะสุดท้าย | ทั้งคู่ไป `REFUNDED` ได้ จึงต้องฟัง SSE ต่อ |
| Wallet ไม่มีค่าธรรมเนียม | 1% ขั้นต่ำ 5.00 บาท |
| มีคูปองเดียวคือ `SAVE10` | มี 4 ตัว และ error 4 แบบ |
| ต่อข้อความเงินเอง | ใช้ `Intl` |

**เทคนิค**

| ปัญหา | วิธีแก้ |
|---|---|
| แผนแรกทิ้ง event ที่ผิดกฎทันที ถ้า `PROCESSING` มาก่อน `PAID` ออเดอร์จะค้างที่ `PAID` | เก็บ event ไว้รอ แล้วลองใหม่เมื่อ event ที่ขาดมาถึง |
| แผนที่อนุมัติแล้วยังมีช่องโหว่: ถ้า `FAILED` มาก่อน `PAID` สถานะถูกแต่ประวัติการตัดเงินหาย หน้าจออาจบอกผิดว่ายังไม่ตัดเงิน | AI พบหลังเขียนโค้ด จึงให้ `needsResync` เป็น `true` เมื่อ `seq` กระโดด เพื่อให้ดึงประวัติจาก API |
| mapping ของ Tailwind ที่ได้จากดีไซน์มี `--font-sans: var(--font-sans)` ซึ่งอ้างถึงตัวเอง | ชี้ไปที่ตัวแปรของ `next/font` โดยตรง และใส่ radius เป็นค่าจริง |
| `Intl` แสดง `-0` เป็น `-฿0.00` | แปลงเงินด้วยจำนวนเต็มและตัดเครื่องหมายของศูนย์ออก |
| เที่ยงคืนอาจแสดงเป็น `24:05` | กำหนด `hourCycle: "h23"` และมีเทสต์ |

**ภาพดีไซน์ที่ขัดกับโจทย์** (โค้ดยึดโจทย์)

- ป้ายสถานะใช้ `PENDING`
- Order Detail แบบ `FAILED` แสดง "ยังไม่มีการตัดเงิน" และปุ่มชำระใหม่เสมอ ซึ่งผิดเมื่อล้มเหลวหลังตัดเงินแล้ว (จะแก้ในเฟส 5)
- Checkout ขั้นที่ 2 ไม่บอกค่าธรรมเนียม Wallet จึงเพิ่มข้อความไว้ในพจนานุกรม
- ราคาใหม่ในภาพคือ 1,049.00 แต่ขึ้น 5% จาก 999.00 จริงได้ 1,048.95
- เมนูแสดง `หน้าแรก / Catalog` พร้อมกัน จึงแยกตามภาษา
- เมนูธีมในหน้าภาษาไทยเป็น Light / Dark / System จึงแปลเป็น "สว่าง / มืด / ตามระบบ"
- ป้าย `PENDING_PAYMENT` ภาษาอังกฤษเป็น "Pending" จึงใช้ "Pending payment" ให้ตรงกับชื่อสถานะ

### ผลตรวจเมื่อจบเฟส

- Unit test ผ่าน 227/227 และ `build`, `lint`, `typecheck` ผ่าน
- ธีมทดสอบในเบราว์เซอร์แบบ headless 6 กรณี ทั้ง production และ dev ธีมถูกตั้งแต่เฟรมแรก และไม่มี hydration error
- Redirect ของภาษาทดสอบกับ production server

**ยังไม่ได้ตรวจ:** การแสดงสระและวรรณยุกต์ไทยด้วยตา, คอนทราสต์สี และ Lighthouse เพราะยังไม่มีหน้าจอจริง

### การตัดสินใจที่ควรรู้

- **Wallet เมื่อยอดหลังหักส่วนลดเป็น 0** ยังคิดขั้นต่ำ 5.00 บาท เพราะโจทย์ไม่ได้ยกเว้น
- **`/` ไป `/th` เสมอ** ไม่เดาภาษาจากเบราว์เซอร์ เพื่อให้ URL เดียวกันได้ผลเหมือนกันทุกคน
- **รหัสคูปองต้องเป็นตัวพิมพ์ใหญ่ตรงตัว** ใน `pricing.ts` ส่วนการตัดช่องว่างและแปลงเป็นตัวใหญ่จะทำที่ API ในเฟส 2
- **`ONEUSE`** `pricing.ts` รับผลว่าเคยใช้แล้วผ่าน `couponUsedByUser` ส่วนการจำว่าใครใช้ไปแล้วจะทำที่ API ในเฟส 2

## เฟส 2 — Mock API

### งานที่ AI ทำ

| งาน | ไฟล์ |
|---|---|
| เกม 32 เกม และออเดอร์ 10,000 รายการแบบ deterministic | `src/server/seed/` |
| ที่เก็บ state แบบ Redis และ memory | `src/server/store/`, `src/server/env.ts` |
| Session, OTP, หน่วงเวลา และ Chaos Mode | `src/server/session.ts`, `src/server/signing.ts`, `src/server/http.ts` |
| API ของเกม, ผู้เล่น, quote และออเดอร์ | `src/server/services/`, `src/app/api/` |
| SSE และ dev endpoint | `src/server/services/order-stream.ts`, `src/app/api/%5F%5Fdev/` |
| เอกสารสถาปัตยกรรม | `ARCHITECTURE.md` |

### Prompt สำคัญ

สรุปจากคำสั่งจริง ไม่ได้คัดลอกมาทั้งข้อความ

- เสนอทางเลือกการเก็บ state ที่ถูกต้องบน Serverless ก่อนเขียนโค้ด (ผู้พัฒนาเลือก Upstash Redis, ให้การสร้างออเดอร์ต้อง Login และให้มีปุ่มจำลองการจ่าย PromptPay)
- แยกข้อมูลใน Redis ด้วย `VERCEL_ENV` ห้ามเช็กแค่ `NODE_ENV`
- เทียบเกม แพ็กเกจ คูปอง และวิธีจ่ายกับ quote ให้ครบ และตรวจเวลาหมดอายุใน Lua script เดียวกับการเปลี่ยนสถานะ
- กำหนด chaos ของ SSE ไม่ให้ client หลุดถาวร และทดสอบจริงด้วย `next start`

### จุดที่ AI ผิดหรือคลาดเคลื่อน แล้วแก้

| ปัญหา | วิธีแก้ |
|---|---|
| ทุก environment ใช้ prefix เดียวกันใน Redis การรันหรือ reset ในเครื่องจะไปแก้ข้อมูล Live Demo | แยก prefix ตาม `VERCEL_ENV` |
| แผนนับการอ่าน SSE หนึ่งรอบเป็น 1 คำสั่ง แต่ Upstash นับทุกคำสั่งใน Lua แยกกัน จึงใช้จริง 4 คำสั่ง | งานเดินสถานะทำทุก 3 รอบ เหลือเฉลี่ย ~2.7 คำสั่งต่อรอบ และแก้ตัวเลขในเอกสาร |
| ทดสอบ Lua กับ Redis จำลอง (`ioredis-mock`) แล้วตก 2 ข้อ เพราะตัวจำลองเทียบ ID ของ `XRANGE` เช่น `1-0` เป็นตัวเลข ได้ `NaN` และคืนค่าว่างเสมอ | ไม่แก้โค้ดตามตัวจำลอง ทดสอบกับ Upstash จริงแล้วผ่านทั้งสองข้อ และไม่ได้เพิ่มตัวจำลองในโปรเจกต์ |
| หลัง reset memory store คืนตำแหน่ง event ที่ถูกลบไปแล้ว ต่างจาก Redis | แก้ให้เริ่มจาก `0-0` และมีเทสต์ชุดเดียวกันสำหรับทั้งสองตัว |
| `connection()` ของ Next ใช้นอก request ไม่ได้ เทสต์ตก 10 ข้อ | mock เฉพาะใน `vitest.setup.ts` |
| แผนเขียนว่า seed สิ้นสุด 31/12/2026 แต่โค้ดสิ้นสุดปลายวันที่ 30/12/2026 | แก้เอกสารให้ตรงกับโค้ด |
| ตั้งเวลาขอ OTP ใหม่เป็น 30 วินาที แต่ภาพดีไซน์แสดง 00:42 | เปลี่ยนเป็น 60 วินาที |

**ภาพดีไซน์ที่ขัดกับโจทย์** (โค้ดยึดโจทย์)

- ช่องค้นหาออเดอร์เขียนว่าค้นด้วย Player ID ได้ แต่โจทย์ห้ามใส่ Player ID ใน URL จึงค้นได้เฉพาะ Order ID
- Player ID `1234` แสดงเป็น "ไม่พบ" แต่ตามกฎ 6–12 หลักเป็นรูปแบบผิด จึงได้ `422`
- ดีไซน์ระบุว่า ID ของ Starfall มี 8 หลัก แต่โจทย์กำหนด 6–12 หลัก
- หน้า Login ให้ใช้อีเมลหรือเบอร์โทร แต่โจทย์มีเฉพาะอีเมล
- Wallet แสดงยอดเงินและมีเมนูของตัวเอง แต่โจทย์ไม่มี และภาพไม่บอกค่าธรรมเนียม
- ภาพตัวกรองมีออเดอร์ 2 รายการที่ไม่อยู่ในภาพตารางหลัก จึงไม่ได้ใส่ใน seed

### ผลตรวจเมื่อจบเฟส

- Unit test ผ่าน 418/418 และ `build`, `lint`, `typecheck` ผ่าน
- เทสต์ของ store ผ่าน 62/62 (รันทั้ง memory และ Upstash จริง) รวมการสร้างออเดอร์พร้อมกัน 50 ครั้งด้วย key เดียว
- ยิงจริงกับ `next start` และ Upstash: สร้างพร้อมกัน 30 ครั้งได้ 1 ออเดอร์, `PRICE_CHANGED`, ยกเลิก/จ่ายเงิน, `set-status` ถึง SSE, ต่อด้วย `Last-Event-ID`, stream ถูกตัดที่ 57 วินาที และ Chaos Mode ได้ `500` 13.5–17% กับ `429` 3.5–5%

**ยังไม่ได้ตรวจ:** การทำงานบน Vercel จริง, flag `Secure` ของ cookie บน HTTPS จริง (มีแค่ unit test), ยอดคำสั่ง Redis จริง และ `EventSource` ในเบราว์เซอร์ (ทดสอบด้วย `curl` และ Node)

## เฟส 3 — Header, Catalog, Game Detail

ผู้พัฒนาสั่งให้ AI ทำต่อเนื่องจนจบเฟสโดยไม่ต้องรออนุมัติแผน แต่ต้องผ่าน `lint`, `typecheck`, `test`, `build` และแยก commit ทุกขั้น

### งานที่ AI ทำ

| งาน | ไฟล์ |
|---|---|
| ภาพปกเกม 32 เกม | `scripts/generate-covers.mjs`, `public/games/` |
| Header, เมนูมือถือ, หน้า error และ security headers | `src/components/layout/`, `src/components/ui/`, `next.config.ts` |
| Catalog | `src/components/catalog/`, `src/lib/catalog-query.ts` |
| Game Detail และการ sanitize HTML | `src/components/game/`, `src/server/sanitize-html.ts` |
| Metadata, JSON-LD, sitemap, robots และภาพ OG | `src/server/seo/`, `src/app/sitemap.ts`, `src/app/robots.ts` |

### Prompt สำคัญ

สรุปจากคำสั่งจริง ไม่ได้คัดลอกมาทั้งข้อความ

- ทำ Header, Catalog, Game Detail และ SEO ให้ตรงโจทย์และดีไซน์ ตรวจทั้งจอ 375px และเดสก์ท็อป
- ห้ามเปิด `EventSource` ใน Header หรือ layout เพื่อประหยัดโควตา Redis
- sanitize HTML ฝั่งโค้ดด้วย allowlist และพิสูจน์ด้วยข้อมูลของ `pixel-kingdom`
- base URL ของ SEO ต้องถูกทั้งใน Preview และ Production

### จุดที่ AI ผิดหรือคลาดเคลื่อน แล้วแก้

| ปัญหา | วิธีแก้ |
|---|---|
| cache ราคาแล้วล้างเมื่อ `bump-prices` แต่ผู้ใช้คนแรกยังเห็นราคาเก่า | อ่านราคาทุก request และให้เฉพาะส่วนอื่นเป็น static |
| เกมที่ไม่มีอยู่ตอบสถานะ 200 เพราะส่วน static ถูกส่งไปก่อน | ตรวจ slug ใน `src/proxy.ts` |
| Header ของผู้ใช้ที่ login แล้ว และรายการเกม ทำให้ server log มี error เพราะอ่านเวลาหรือสุ่มค่าก่อนมี request จริง หน้าจอดูปกติและ unit test จับไม่ได้ | เรียก `connection()` ก่อน พบจากการอ่าน server log |
| ภาพ OG วางวรรณยุกต์ใน "ที่" ทับสระ และชื่อไทยยาวล้นขอบ | ใช้ `fontkit` จัดตัวอักษร และตัดคำด้วย `Intl.Segmenter` มีเทสต์ |
| เศษบรรทัดที่สามโผล่ใต้จุดไข่ปลาของชื่อเกมไทยยาว แก้รอบแรกยังไม่หมด | เอา `padding-bottom` ออกแล้วเพิ่ม `line-height` เป็น 1.75 |
| `aria-label` ไม่ตรงกับข้อความบนปุ่มภาษาและเมนูบัญชี | ใช้ข้อความจริงร่วมกับข้อความสำหรับ Screen Reader |
| เส้นคั่นยอดรวมในการ์ดสรุปหักเป็นสองท่อน | จัดแต่ละแถวแยกกัน พบจากการดูภาพ |

### จุดที่ต่างจากดีไซน์

- ภาพปกเกมวาดใหม่เป็น SVG
- ไม่เลือกแพ็กเกจให้ล่วงหน้า ผู้ใช้ต้องเลือกเอง
- Catalog โหลดครั้งละ 12 เกม และบอกว่า "แสดงแล้ว X จาก Y เกม"
- ตัวเลือกการเรียงใช้ `<select>` ของเบราว์เซอร์ เพื่อให้คีย์บอร์ดและมือถือใช้ได้ทันที
- เมนูบัญชีไม่มี Wallet และข้อมูลส่วนตัว เพราะโจทย์ไม่มี
- ปุ่มของ error 429 นับถอยหลังตาม `Retry-After`

### ผลตรวจเมื่อจบเฟส

- Unit test ผ่าน 489/489 และ `build`, `lint`, `typecheck` ผ่าน
- ทดสอบใน Microsoft Edge แบบ headless: ค้นหา กรอง ปุ่ม Back โหลดเพิ่ม เลือกแพ็กเกจด้วยคีย์บอร์ด เปลี่ยนภาษาและธีม login/logout บน Header ออฟไลน์ และ error 500/429 แล้วกดลองใหม่
- axe ไม่พบปัญหาในหน้าที่ตรวจ ทั้งธีมสว่างและมืด
- HTML ของ `pixel-kingdom` เหลือ `<p>สร้าง<b>อาณาจักร</b>ของคุณ</p>โปรโมชัน` ไม่มี `onerror` หรือ `javascript:`
- Lighthouse Mobile ได้ 100 ทั้งสองหน้า และ JS ของ Catalog 159 KB (gzip) วัดในเครื่อง

**ยังไม่ได้ตรวจ:** Vercel จริง, หน้าเว็บในเบราว์เซอร์ที่ต่อ Upstash จริง (ลองแค่เปิดหน้าด้วย `curl` ได้ราคาครบ), Safari, Firefox, มือถือเครื่องจริง และ Screen Reader จริง

## เฟส 4 — Login และ Checkout

ผู้พัฒนาอนุมัติแผนพร้อมเพิ่มเงื่อนไขกันพลาด 5 ข้อ แล้วให้ AI ทำต่อเนื่อง โดยแยก 1 ขั้นต่อ 1 commit

### งานที่ AI ทำ

| งาน | ไฟล์ |
|---|---|
| API client, redirect ที่ปลอดภัย และเวลาของ server | `src/lib/request-error.ts`, `src/lib/safe-redirect.ts`, `src/lib/server-clock.ts` |
| Login และการกันหน้าที่ต้อง Login | `src/components/auth/`, `src/proxy.ts` |
| กฎของ draft, `Idempotency-Key` และการแปลผลเมื่อชำระไม่สำเร็จ | `src/lib/checkout.ts`, `src/lib/submit-order.ts` |
| Checkout 3 ขั้น, Modal ราคาเปลี่ยน และ QR | `src/components/checkout/` |
| การถามสถานะหลังชำระเงิน | `src/lib/order-poller.ts`, `src/lib/order-sync.ts` |

### Prompt สำคัญ

สรุปจากคำสั่งจริง ไม่ได้คัดลอกมาทั้งข้อความ

- ตรวจก่อนว่า API ผูก `Idempotency-Key` กับ payload หรือไม่ และใช้ key เดิมเฉพาะการส่งซ้ำที่ยังไม่รู้ผล
- redirect ต้องคงภาษาและ query string และกัน `//`, `/\` กับอักขระควบคุม
- นับถอยหลัง QR จากเวลาหมดอายุของ server ห้ามเริ่ม 15:00 ใหม่ฝั่ง client
- ถามสถานะทันทีเมื่อกลับมาที่แท็บ หยุดเมื่อ 401 หรือสถานะจบ และรอตาม `Retry-After`
- ห้ามเปิด SSE ในหน้า Login และ Checkout และห้ามทำให้เทสต์เดิม 489 ข้อพัง

### จุดที่ AI ผิดหรือคลาดเคลื่อน แล้วแก้

| ปัญหา | วิธีแก้ |
|---|---|
| คูปอง `ONEUSE` ที่ถูกใช้ไปแล้วโดนปฏิเสธตอนกดชำระ หน้าเด้งกลับขั้นที่ 2 แต่ไม่บอกเหตุผล เพราะหน้าจอ render ก่อนเหตุผลมาถึง unit test ผ่านหมด | อ่านเหตุผลจาก prop ทุกครั้งแทนการเก็บเป็นค่าเริ่มต้น พบจากการทดสอบสองแท็บในเบราว์เซอร์ |
| ช่องคูปองเรียก `setState` ใน effect ซึ่ง ESLint ห้าม | ให้ input เก็บค่าเอง |

### จุดที่ต่างจากดีไซน์

- Login ใช้อีเมลอย่างเดียวตามโจทย์
- Wallet แสดงค่าธรรมเนียม 1% (ขั้นต่ำ ฿5.00) แทนยอดเงินคงเหลือ เพราะโจทย์ไม่มีระบบยอดเงิน
- หน้า QR มีปุ่ม "จำลองการสแกนจ่าย (โหมดทดสอบ)" และบอกว่า QR ใช้จ่ายเงินจริงไม่ได้
- ปุ่มไปขั้นถัดไปของขั้นที่ 1 กดได้แม้ข้อมูลยังไม่ครบ เพื่อบอกข้อผิดพลาดและย้าย focus ไปช่องที่ผิด
- Modal ราคาเปลี่ยนเทียบทั้งราคาแพ็กเกจและยอดสุทธิ
- เพิ่มสถานะ "ยังไม่ทราบผลการชำระเงิน" ซึ่งดีไซน์ไม่มี

### ผลตรวจเมื่อจบเฟส

- Unit test ผ่าน 597/597 (เดิม 489) และ `build`, `lint`, `typecheck` ผ่าน
- ทดสอบใน Microsoft Edge แบบ headless กับ production build ในเครื่องที่เก็บ state ใน memory:
  - ชำระครบทั้ง 3 วิธี และกดซ้ำรัวๆ, refresh หรือคำตอบหาย ได้ออเดอร์เดียว
  - `ONEUSE`, Player ID ผิด (`422`), `PRICE_CHANGED`, `QUOTE_EXPIRED`, session หมดอายุระหว่างชำระ
  - เปิด Chaos Mode จริงแล้วชำระพร้อมกัน 8 บัญชี เจอ `500` 13 ครั้งและ `429` 3 ครั้ง สำเร็จทุกบัญชี บัญชีละ 1 ออเดอร์ ข้อมูลไม่หาย และไม่ส่งก่อน `Retry-After`
  - ใช้คีย์บอร์ดล้วนตั้งแต่ Login จนได้รหัสเติมเกม และจอกว้าง 320px ไม่ล้น
- axe ไม่พบปัญหาในหน้าที่ตรวจ

`QUOTE_EXPIRED`, session หมดอายุ และ error ใน Modal ใช้การจำลองคำตอบหรือเวลา ไม่ได้รอ 5 นาทีจริง สคริปต์ทดสอบเบราว์เซอร์ยังไม่อยู่ใน repo จะทำเป็น Playwright E2E ในเฟส 6

**ยังไม่ได้ตรวจ:** Checkout บน Vercel ที่ต่อ Upstash จริง, Lighthouse หลังเฟส 4, Safari, Firefox, มือถือเครื่องจริง และ Screen Reader จริง

## เฟส 5 — Order Center และ Order Detail

ผู้พัฒนาอนุมัติแผน 9 ขั้นพร้อมเพิ่มเงื่อนไขกันพลาด 6 ข้อ แล้วให้ AI ทำต่อเนื่อง โดยแยก 1 ขั้นต่อ 1 commit และห้าม push หรือ deploy เอง

### งานที่ AI ทำ

| งาน | ไฟล์ |
|---|---|
| ตัวกรองใน URL และการกัน Player ID | `src/lib/order-query.ts` |
| รวมสถานะจาก event, การโหลดใหม่ และการยกเลิก | `src/lib/order-sync.ts`, `src/lib/order-list.ts`, `src/lib/order-tracker.ts` |
| SSE ฝั่ง client | `src/lib/order-stream.ts`, `src/components/orders/use-order-stream.ts` |
| ตาราง, ตัวกรอง, ยกเลิก และหน้ารายละเอียด | `src/components/orders/` |
| Export CSV | `src/lib/order-csv.ts`, `src/lib/order-export.ts`, `src/lib/order-selection.ts` |
| กราฟสรุป | `src/server/services/order-summary.ts`, `src/components/orders/stats-*.tsx` |
| ใบเสร็จ A4 | `src/components/orders/order-receipt.tsx`, `src/app/globals.css` |

### Prompt สำคัญ

สรุปจากคำสั่งจริง ไม่ได้คัดลอกมาทั้งข้อความ

- ตรวจ API จริงก่อนวางแผน แล้วหยุดรออนุมัติ
- เปิด SSE เฉพาะหน้าที่ต้องใช้ ห้ามเปิดใน Header, Login และ Checkout และต้องปิดเมื่อออกจากหน้าหรือซ่อนแท็บ
- ตัวเลขล้วน 6–12 หลักในช่องค้นหาห้ามเขียนลง URL
- เมื่อ `seq` และสถานะตรงกัน ให้เติมเฉพาะฟิลด์ที่ว่าง ห้ามเขียนทับด้วย `null`
- ห้ามสร้างเวลาหมดอายุ 15 นาทีปลอมให้ออเดอร์ที่ไม่มีกำหนด
- CSV ต้องกันสูตรรวมกรณีมีช่องว่างนำหน้า, รอตาม `Retry-After` และยกเลิกกลางคันได้
- ห้ามแก้ logic ของ `Idempotency-Key`, การคำนวณราคา และการแยก Redis ด้วย `VERCEL_ENV`

### จุดที่ AI ผิดหรือคลาดเคลื่อน แล้วแก้

| ปัญหา | วิธีแก้ |
|---|---|
| งานของเฟส 4: ออเดอร์ seed แบบ PromptPay ที่ไม่มีกำหนดเวลา ขึ้นว่าหมดอายุในหน้าชำระเงิน | แสดงว่าไม่มีกำหนดเวลาชำระ พบตอนสำรวจโค้ดก่อนวางแผน |
| Screen Reader ไม่ได้ยินการเปลี่ยนสถานะ ถ้าการโหลดใหม่รู้สถานะก่อน event เพราะ event ที่ตามมาถูกนับเป็นของซ้ำ | แจ้งจากแถวที่สถานะเปลี่ยนจริง ไม่ว่าจะรู้จากทางไหน มีเทสต์ |
| แถบส่งออกใช้ class สีพื้นที่ไม่มีอยู่ (`bg-page`) พื้นจึงโปร่งใสเมื่อเลื่อนจอ ทั้ง lint, typecheck, build และเทสต์จับไม่ได้ | เปลี่ยนเป็น `bg-canvas` พบจากการอ่านไฟล์ธีม |
| ปุ่ม "โหลดแถวถัดไป" ที่ติดขอบล่างทับลิงก์ของแถวข้างหลัง axe รายงานเป็นปัญหาระดับ serious ตอนแรก AI มองว่าเป็นแค่ผลของตำแหน่งที่เลื่อน | ย้ายปุ่มไปตรงที่ไม่มีลิงก์อยู่ข้างใต้ แล้วตรวจซ้ำ 10 ขนาดจอ |
| ภาพทดสอบ 4 ไฟล์ติดเข้าไปใน commit | เอาออกจาก commit ก่อน push |

### จุดที่ต่างจากดีไซน์

- ตารางเลื่อนต่อเนื่อง ไม่มีเลขหน้าและตัวเลือกจำนวนต่อหน้า
- ค้นหาได้เฉพาะ Order ID ไม่รับ Player ID ตามที่โจทย์ห้ามใส่ใน URL
- ช่องวันที่ใช้ตัวเลือกวันที่ของเบราว์เซอร์
- มือถือรวมสถานะและวันที่ไว้ในหน้าต่างตัวกรองเดียว และมีตัวเลือกการเรียงแทนหัวคอลัมน์
- จอแคบกว่า 74rem ใช้การ์ดแทนตาราง
- เพิ่มกราฟสรุปที่ปิดไว้ก่อน เพราะโจทย์ต้องการแต่ไม่มีในภาพ
- ปุ่ม "ดาวน์โหลดใบเสร็จ" เปลี่ยนเป็น "พิมพ์ใบเสร็จ" เพราะเปิดหน้าต่างพิมพ์ของเบราว์เซอร์
- `FAILED` หลังตัดเงินแล้วแจ้งเรื่องคืนเงิน และไม่มีปุ่มลองชำระอีกครั้ง

### ผลตรวจเมื่อจบเฟส

- Unit test ผ่าน 724/724 (เดิม 597) และ `build`, `lint`, `typecheck` ผ่าน
- ทดสอบใน Microsoft Edge แบบ headless กับ production build ในเครื่องที่เก็บ state ใน memory:
  - DOM ไม่ถึง 40 แถว และเวลาต่อเฟรมขณะเลื่อนที่ p95 คือ 7.1 ms
  - หน้าแรก, หน้าเกม และ Checkout ไม่มี SSE หน้าออเดอร์มีหนึ่ง connection และปิดเมื่อซ่อนแท็บหรือออกจากหน้า
  - event ผิดกฎไม่ถูกใช้, ยกเลิกสำเร็จและย้อนกลับเมื่อได้ `409`, focus trap, Esc และการคืน focus
  - ส่งออก 10,000 แถวใช้ 5–6 วินาทีรวมเวลาหน่วงของ API เฟรมที่นานที่สุด 14 ms ไม่มี ID ซ้ำ และชื่อผู้เล่น 1,787 รายการถูกกันสูตร เปิด Chaos Mode แล้วยังได้ครบ
  - ใบเสร็จเป็น A4 หน้าเดียว ทั้งจากธีมสว่างและมืด
- axe ไม่พบปัญหาในหน้าที่ตรวจ Order Center ตรวจ 10 ขนาดจอใน 2 ภาษา

เน็ตหลุดระหว่างยกเลิก กับ `429` ที่รอนานและ `401` ระหว่างส่งออก ใช้การจำลองคำตอบ ส่วน `409` ได้จาก server จริง

**ยังไม่ได้ตรวจ:** หน้าออเดอร์บน Vercel ที่ต่อ Upstash จริง, เปิดไฟล์ CSV ใน Excel จริง, พิมพ์ลงกระดาษจริง, Lighthouse หลังเฟส 5, Safari, Firefox, มือถือเครื่องจริง และ Screen Reader จริง

## เฟส 6 — Testing, CI และเอกสาร

ผู้พัฒนาอนุมัติแผน 8 ขั้น เพิ่มเงื่อนไขกันพลาด 5 ข้อ และให้ push ได้เฉพาะ branch ของเฟสนี้ ส่วนการ merge เข้า main ผู้พัฒนาทำเอง หลังเฟส 5 ผู้พัฒนาทดสอบหน้าของเฟส 4 และ 5 บน Vercel Preview ที่ต่อ Upstash จริงแล้ว

### งานที่ AI ทำ

| งาน | ไฟล์ |
|---|---|
| E2E, axe และการใช้คีย์บอร์ด | `playwright.config.ts`, `e2e/` |
| เกณฑ์ coverage | `vitest.config.ts` |
| CI | `.github/workflows/ci.yml` |
| วัด Lighthouse และขนาด JS, ร่างเอกสาร | `README.md`, `ARCHITECTURE.md` |

### Prompt สำคัญ

สรุปจากคำสั่งจริง ไม่ได้คัดลอกมาทั้งข้อความ

- ตั้งตัวแปร Redis ใน E2E เป็นค่าว่าง ไม่ใช่ `undefined` และพิสูจน์ว่าได้โหมด memory
- เช็กเวอร์ชัน Node ของเครื่อง, CI และ Vercel ให้ตรงกันก่อนเขียน CI
- คง `Idempotency-Key` ไว้ไม่แก้ และย้ายเป็นข้อจำกัดที่ทราบแล้ว
- เอกสารห้ามเขียนเกินกว่าสิ่งที่ทดสอบจริง

### จุดที่ AI ผิดหรือคลาดเคลื่อน แล้วแก้

| ปัญหา | วิธีแก้ |
|---|---|
| E2E คาดว่าเน็ตหลุดแล้วหน้าเว็บส่งซ้ำเอง แต่ที่ออกแบบไว้คือให้ผู้ใช้กด "ตรวจสอบผลการชำระ" | แก้ที่เทสต์ ไม่แก้โค้ดชำระเงิน |
| axe ผ่านตั้งแต่รอบแรก AI จึงลองใส่ข้อความคอนทราสต์ต่ำ แต่เทสต์ยังผ่าน เพราะข้อความนั้นถูกส่วนอื่นบัง | เปลี่ยนสีหัวข้อจริงแทน เทสต์ล้มทุกหน้าที่ลองตามที่ควรเป็น |
| คำสั่ง `npm pkg set --dry-run` เขียนไฟล์จริง ทำให้ `engines` ถูกเพิ่มก่อนตรวจ Vercel | เอาออก ตรวจเอกสาร Vercel แล้วจึงตั้งเป็น `26.x` |
| งานของเฟส 5: ติ๊กสองสถานะติดกันเร็วๆ ในหน้าออเดอร์แล้วตัวแรกหาย เพราะคำนวณจากค่าที่ render ล่าสุด พบเมื่อ E2E ล้มบน CI ซึ่งช้ากว่าเครื่องพัฒนา | คำนวณจาก URL ล่าสุด และแสดงผลทันทีด้วย `useOptimistic` เทสต์ใหม่ล้มกับโค้ดเดิม |
| E2E ข้อ Back / Next / refresh ล้มเมื่อรันกับ Production ทั้งที่ผ่านในเครื่อง เพราะเทสต์ refresh ก่อนเบราว์เซอร์ย้ายหน้าเสร็จ | บันทึกลำดับเหตุการณ์จนแน่ใจว่าเว็บไม่ได้ย้ายขั้นเอง แล้วให้เทสต์รอเห็นขั้นที่ 3 ก่อน |
| `tsc` บน clone ใหม่ error เพราะยังไม่มี type ของ route | รัน `next typegen` ก่อน และซ้อมบน clone สะอาด |

### ผลตรวจเมื่อจบขั้นเอกสาร

- Unit test ผ่าน 725/725 และ coverage ของ `src/lib/` 98% ของบรรทัด
- E2E ผ่าน 21/21 บน Chromium และชุด Checkout ผ่าน 12/12 บน Firefox กับ WebKit ของ Playwright
- Lighthouse Mobile ในเครื่องหน้าละ 3 รอบ ผ่านเกณฑ์ทุกรอบ

### ผลตรวจบน Production

ผู้พัฒนา merge และ deploy เอง แล้วอนุญาตให้ AI ทดสอบบน Production AI รันสคริปต์ API, ชุด E2E, Chaos Mode และ Lighthouse จากนั้นปิด Chaos Mode และ `reset` ตัวเลขทั้งหมดอยู่ใน `README.md`

### ผู้พัฒนาตรวจด้วยตัวเอง

ผ่านทั้ง 5 ข้อที่ AI ตรวจแทนไม่ได้: เปิด CSV ใน Microsoft Excel บน Windows (ภาษาไทยปกติ และกันสูตรได้), พิมพ์ใบเสร็จลงกระดาษ A4 (หน้าเดียว ไม่มีรหัสเติมเกม), Safari บน iPhone, มือถือเครื่องจริง (iPhone 13 Pro Max) และ Screen Reader (Narrator บน Windows 11)

หัวข้อ "ยังไม่ได้ตรวจ" ในเฟสก่อนหน้าเป็นสถานะ ณ ตอนจบเฟสนั้น
