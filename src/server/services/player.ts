import { z } from "zod";
import { ApiError } from "../http";
import { nicknameFor } from "../seed/players";

export const playerIdSchema = z.string().trim().regex(/^\d{6,12}$/, "Player ID must be 6-12 digits");

export const playerVerifySchema = z.object({ playerId: playerIdSchema });

/** กติกาจำลอง: ID ที่ลงท้ายด้วย 000 คือไม่มีผู้เล่น */
export function findNickname(playerId: string): string {
  if (playerId.endsWith("000")) {
    throw new ApiError(404, "PLAYER_NOT_FOUND", "Player does not exist");
  }
  return nicknameFor(playerId);
}
