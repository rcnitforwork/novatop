import { createRandom } from "./random";

/** ผู้เล่นในภาพดีไซน์ */
const knownPlayers = new Map([
  ["12345689", "MintStar"],
  ["90123412", "PixelPim"],
  ["56781230", "ReefRunner"],
]);

export const knownPlayerIds: readonly string[] = [...knownPlayers.keys()];

/** ชื่อที่ขึ้นต้นด้วย = + - @ มีไว้ทดสอบการกัน CSV Injection ตามโจทย์ */
const nicknames = [
  "NovaKnight",
  "น้องส้มจี๊ด",
  "ShadowFox",
  "=SUM(A1:A9)",
  "เทพซ่าส์99",
  "LunaBelle",
  "+BossMode",
  "IronPanda",
  "-NoobMaster-",
  "มังกรหลับ",
  "@dmin",
  "KiwiStorm",
  "SilentArrow",
  "ข้าวปั้น",
  "Zephyr",
  "EmberWolf",
] as const;

/** Player ID เดิมได้ชื่อเดิมเสมอ ผู้เรียกต้องตรวจรูปแบบ (ตัวเลข 6–12 หลัก) มาก่อน */
export function nicknameFor(playerId: string): string {
  return (
    knownPlayers.get(playerId) ??
    // ตัดให้เหลือ 32 บิตใน createRandom ได้ เพราะต้องการแค่ค่าที่คงที่ต่อ ID
    createRandom(Number(playerId)).pick(nicknames)
  );
}
