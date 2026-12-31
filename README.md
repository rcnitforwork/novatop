# NovaTop

เว็บพอร์ทัลเติมเกม: เลือกเกม → ชำระเงิน → ติดตามออเดอร์แบบ realtime
สร้างด้วย Next.js 16 (App Router), TypeScript และ Tailwind CSS v4

> **สถานะ:** จบเฟส 3 มี Mock API ครบ, Header, Catalog และ Game Detail แล้ว
> หน้า Login, Checkout และ Order Center ยังไม่ได้ทำ ลิงก์ไปหน้าเหล่านี้จึงขึ้น 404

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

## ทำอะไรไปแล้ว

| ระดับ | งาน | สถานะ |
|---|---|---|
| MUST | สองภาษา, ธีม Light / Dark / System | เสร็จ |
| MUST | กฎราคาและ state machine พร้อม unit test | เสร็จ |
| MUST | Mock API, SSE และ dev endpoint | เสร็จ ยังไม่ได้ลองบน Vercel |
| MUST | Catalog: ค้นหา กรอง เรียง ทุกค่าอยู่ใน URL | เสร็จ |
| MUST | Game Detail และ sanitize HTML | เสร็จ |
| MUST | Metadata, `sitemap.xml`, `robots.txt` | เสร็จ |
| SHOULD | โหลดเพิ่มด้วย cursor ใช้คีย์บอร์ดได้ | เสร็จ |
| SHOULD | Breadcrumb, JSON-LD, ภาพ OG ต่อเกม | เสร็จ |
| SHOULD | Security headers | เสร็จ |
| MUST | Login, Checkout | ยังไม่ทำ (เฟส 4) |
| MUST | Order Center, Order Detail | ยังไม่ทำ (เฟส 5) |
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
| Sitemap, robots | static ตอน build | ข้อมูลเกมอยู่ในโค้ด |
| ภาพ OG | สร้างเมื่อมีคนเรียก แล้วให้ CDN เก็บไว้ 1 วัน | ไม่ต้องสร้าง 66 ภาพทุกครั้งที่ build |

## ผลวัด

วัดบนเครื่องพัฒนาด้วย `next start` และ state ใน memory (Lighthouse 13.9.1 แบบ Mobile หน้าละ 2 รอบ ได้คะแนนเท่ากัน) **ยังไม่ได้วัดบน Vercel ที่ใช้ Redis จริง**

| หน้า | Performance | Accessibility | Best Practices | SEO | LCP | CLS | JS (gzip) |
|---|---:|---:|---:|---:|---:|---:|---:|
| `/th` | 100 | 100 | 100 | 100 | 1.6 s | 0 | 159 KB |
| `/th/games/starfall-legends` | 100 | 100 | 100 | 100 | 1.4 s | 0 | 157 KB |

## เอกสารอื่น

- [ARCHITECTURE.md](ARCHITECTURE.md): โครงสร้าง, การเก็บ state และเหตุผลของการตัดสินใจ
- [AI_USAGE.md](AI_USAGE.md): ใช้ AI ทำอะไร ผิดตรงไหน และแก้อย่างไร

ฟอนต์ IBM Plex Sans Thai ใน `assets/fonts/` ใช้สัญญาอนุญาต SIL Open Font License
