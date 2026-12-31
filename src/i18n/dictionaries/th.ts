export const th = {
  brand: "NovaTop",
  nav: {
    home: "หน้าแรก",
    orders: "ออเดอร์ของฉัน",
    account: "บัญชีของฉัน",
    login: "เข้าสู่ระบบ",
    logout: "ออกจากระบบ",
  },
  theme: {
    label: "ธีม",
    light: "สว่าง",
    dark: "มืด",
    system: "ตามระบบ",
  },
  language: {
    label: "ภาษา",
    th: "ไทย",
    en: "English",
  },
  orderStatus: {
    PENDING_PAYMENT: "รอชำระเงิน",
    PAID: "ชำระเงินแล้ว",
    PROCESSING: "กำลังเติม",
    COMPLETED: "สำเร็จ",
    FAILED: "ล้มเหลว",
    EXPIRED: "หมดอายุ",
    CANCELLED: "ยกเลิกแล้ว",
    REFUNDED: "คืนเงินแล้ว",
  },
  paymentMethod: {
    PROMPTPAY: { name: "PromptPay", fee: "สแกน QR ไม่มีค่าธรรมเนียม" },
    CARD: { name: "บัตรเครดิต / เดบิต", fee: "มีค่าธรรมเนียม 2.5%" },
    WALLET: {
      name: "NovaTop Wallet",
      fee: "มีค่าธรรมเนียม 1% (ขั้นต่ำ ฿5.00)",
    },
  },
  couponError: {
    COUPON_NOT_FOUND: "ไม่พบคูปองนี้ ตรวจสอบรหัสแล้วลองอีกครั้ง",
    COUPON_EXPIRED: "คูปองนี้หมดอายุแล้ว",
    COUPON_ALREADY_USED: "คุณใช้คูปองนี้ไปแล้ว",
    COUPON_MIN_NOT_MET: "ยอดซื้อยังไม่ถึงขั้นต่ำของคูปองนี้",
  },
};

/** ภาษาอื่นต้องมี key ตรงกับไฟล์นี้ทุกตัว ไม่อย่างนั้น typecheck จะไม่ผ่าน */
export type Dictionary = typeof th;
