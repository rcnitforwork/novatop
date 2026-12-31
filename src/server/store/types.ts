import type { OrderEvent, OrderStatus } from "@/lib/state-machine";
import type { StoredOrder } from "../order-record";

export interface StoreSettings {
  readonly chaos: boolean;
  /** จำนวนครั้งที่ขึ้นราคา 5% */
  readonly priceBumps: number;
}

/** event ใน stream พร้อมข้อมูลที่ server ใช้เอง ห้ามส่ง ownerId ให้ client */
export interface StreamEvent {
  readonly event: OrderEvent;
  /** null คือออเดอร์ seed ซึ่งทุกบัญชีเห็นร่วมกัน */
  readonly ownerId: string | null;
  /** event จาก set-status ต้องส่งตรงๆ โดยไม่จำลองปัญหาการส่ง */
  readonly fromDev: boolean;
}

export interface CreateOrderInput {
  readonly order: StoredOrder & { readonly ownerId: string };
  readonly idempotencyKey: string;
  /** จำนวนครั้งที่ขึ้นราคา ณ ตอนที่คำนวณราคาของออเดอร์นี้ */
  readonly expectedPriceBumps: number;
  /** คูปองที่ใช้ได้ครั้งเดียวต่อผู้ใช้ null คือไม่มีคูปองแบบนี้ */
  readonly singleUseCoupon: string | null;
}

export type CreateOrderResult =
  | { readonly outcome: "created" }
  /** มีออเดอร์ของ key นี้อยู่แล้ว */
  | { readonly outcome: "replayed"; readonly orderId: string }
  | { readonly outcome: "priceChanged" }
  | { readonly outcome: "couponUsed" }
  /** เลขออเดอร์ซ้ำ ให้สุ่มใหม่แล้วลองอีกครั้ง */
  | { readonly outcome: "idTaken" };

export interface UpdateOrderInput {
  readonly order: StoredOrder;
  /** seq ก่อนแก้ ถ้าไม่ตรงกับที่เก็บอยู่แปลว่ามีคนอื่นแก้ไปแล้ว */
  readonly expectedSeq: number;
  readonly events: readonly OrderEvent[];
  readonly fromDev?: boolean;
  /**
   * true คือคำสั่งจากผู้ใช้ (ยกเลิก, จ่ายเงิน) ถ้าออเดอร์ในขณะนั้นเลย nextStatusAt แล้ว
   * จะไม่แก้และตอบ "due" ตรวจในขั้นเดียวกับการบันทึก จึงจ่ายเงินหลังหมดอายุไม่ได้
   */
  readonly rejectIfDue?: boolean;
}

export type UpdateOrderResult =
  | "updated"
  /** ออเดอร์ถูกแก้ไปก่อนแล้ว */
  | "conflict"
  /** ถึงเวลาเปลี่ยนสถานะเองแล้ว ต้องเดินสถานะนั้นก่อน */
  | "due";

export interface EventCursor {
  readonly cursor: string;
  /** true คือ event ช่วงที่หลุดไปถูกลบจาก stream แล้ว client ต้องโหลดข้อมูลใหม่ */
  readonly missedEvents: boolean;
}

export interface EventBatch {
  /** ตำแหน่งสำหรับอ่านครั้งถัดไป */
  readonly cursor: string;
  readonly events: readonly StreamEvent[];
  /** ออเดอร์ที่ถึงเวลาเปลี่ยนสถานะเอง */
  readonly dueOrderIds: readonly string[];
  /** true สำหรับผู้อ่านคนเดียวในแต่ละช่วงเวลา ให้ขยับออเดอร์จำลองหนึ่งครั้ง */
  readonly shouldSimulate: boolean;
}

export type OtpStartResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly retryAfterSeconds: number };

export type OtpAttemptResult =
  | { readonly outcome: "accepted" }
  | { readonly outcome: "wrong"; readonly attemptsLeft: number }
  | { readonly outcome: "locked" }
  /** ไม่เคยขอรหัส รหัสหมดอายุ หรือใช้รหัสไปแล้ว */
  | { readonly outcome: "missing" };

/**
 * ที่เก็บ state ทั้งหมดของ Mock API
 * createOrder, updateOrder และ attemptOtp ต้อง atomic แม้ถูกเรียกพร้อมกันจากหลาย instance
 */
export interface MockStore {
  getSettings(): Promise<StoreSettings>;
  setChaos(enabled: boolean): Promise<void>;
  /** คืนจำนวนครั้งหลังเพิ่มแล้ว */
  bumpPrices(): Promise<number>;

  /** เฉพาะออเดอร์ที่ถูกสร้างหรือแก้ไข ออเดอร์ seed ที่ยังไม่ถูกแก้จะได้ null */
  getOrder(id: string): Promise<StoredOrder | null>;
  /** ออเดอร์ของผู้ใช้ และออเดอร์ seed ที่ถูกแก้แล้ว ไม่เรียงลำดับ */
  listOrders(ownerId: string): Promise<readonly StoredOrder[]>;
  findOrderIdByKey(ownerId: string, idempotencyKey: string): Promise<string | null>;
  isCouponUsed(ownerId: string, couponCode: string): Promise<boolean>;
  createOrder(input: CreateOrderInput): Promise<CreateOrderResult>;
  /** ถ้าผลไม่ใช่ "updated" จะไม่บันทึกอะไรเลย */
  updateOrder(input: UpdateOrderInput): Promise<UpdateOrderResult>;
  /** เลิกติดตามเวลาของออเดอร์ที่ไม่มีอยู่แล้ว */
  clearDue(orderId: string): Promise<void>;

  /** lastEventId เป็น null คือเริ่มฟังจากปัจจุบัน */
  openEvents(lastEventId: string | null): Promise<EventCursor>;
  /**
   * simulateEveryMs เป็น null คืออ่านเฉพาะ event ไม่ดูออเดอร์ที่ครบกำหนดและไม่จำลอง
   * เพราะ Upstash นับทุกคำสั่งใน Lua แยกกัน (อ่าน event อย่างเดียว 2 คำสั่ง, ครบทุกอย่าง 4 คำสั่ง)
   */
  readEvents(cursor: string, now: number, simulateEveryMs: number | null): Promise<EventBatch>;

  startOtp(userKey: string, ttlSeconds: number, cooldownSeconds: number): Promise<OtpStartResult>;
  attemptOtp(userKey: string, isCorrect: boolean, maxAttempts: number): Promise<OtpAttemptResult>;

  /** ล้าง state ทั้งหมดกลับไปเป็นข้อมูล seed */
  reset(): Promise<void>;
}

export const EMPTY_CURSOR = "0-0";
/** จำนวน event ที่เก็บไว้ให้ client ที่หลุดไปกลับมาอ่านต่อ */
export const MAX_STREAM_EVENTS = 2000;
export const EVENT_BATCH_SIZE = 100;
export const DUE_BATCH_SIZE = 10;

const eventIdPattern = /^\d{1,16}-\d{1,16}$/;

/** Last-Event-ID มาจาก client จึงต้องตรวจก่อนส่งเข้า store */
export function isEventCursor(value: string): boolean {
  return eventIdPattern.test(value);
}

/** event แรกของออเดอร์ใหม่ */
export function creationEvent(order: StoredOrder): OrderEvent {
  const status: OrderStatus = order.status;
  return { orderId: order.id, status, seq: order.seq, at: order.createdAt };
}
