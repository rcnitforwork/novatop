/** แพ็กเกจที่กำลังซื้อ ชื่อเกมเป็นภาษาของหน้าแล้ว */
export interface CheckoutItem {
  readonly gameSlug: string;
  readonly gameName: string;
  readonly packageId: string;
  readonly packageName: string;
  /** ราคาปัจจุบันก่อนส่วนลดและค่าธรรมเนียม (สตางค์) */
  readonly price: number;
}

export type CheckoutSelection =
  | { readonly type: "available"; readonly item: CheckoutItem }
  | { readonly type: "soldOut"; readonly gameSlug: string }
  | { readonly type: "missing" };

/** ชื่อ query เดียวกับที่หน้าเกมใช้ */
export function gamePackageHref(locale: string, gameSlug: string, packageId?: string): string {
  const query = packageId === undefined ? "" : `?${new URLSearchParams({ package: packageId })}`;
  return `/${locale}/games/${gameSlug}${query}`;
}

/** เริ่มชำระเงินใหม่ด้วยราคาปัจจุบัน ได้ออเดอร์และ Idempotency-Key ใหม่เสมอ */
export function checkoutHref(locale: string, gameSlug: string, packageId: string): string {
  return `/${locale}/checkout?${new URLSearchParams({ game: gameSlug, package: packageId })}`;
}
