import { notFound } from "next/navigation";

/** รับทุก path ที่ไม่มีหน้า เพื่อให้หน้า 404 มี Header, ภาษา และธีมเหมือนหน้าอื่น */
export default function UnknownPage() {
  notFound();
}
