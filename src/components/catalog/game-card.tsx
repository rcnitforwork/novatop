import Image from "next/image";
import Link from "next/link";
import type { ClientDictionary } from "@/i18n/client";
import type { Locale } from "@/i18n/config";
import { formatBaht } from "@/i18n/format";
import type { GameSummary } from "@/lib/game";

interface GameCardProps {
  readonly game: GameSummary;
  readonly locale: Locale;
  readonly t: Pick<ClientDictionary, "catalog" | "platform" | "category">;
  /** การ์ดที่เห็นทันทีเมื่อเปิดหน้า โหลดภาพเลยไม่ต้องรอ lazy-load */
  readonly eager?: boolean;
}

/** ใช้ได้ทั้งฝั่ง server (หน้าแรก) และ client (โหลดเพิ่มเติม) จึงรับข้อความผ่าน props */
export function GameCard({ game, locale, t, eager = false }: GameCardProps) {
  return (
    <li className="flex">
      <Link
        href={`/${locale}/games/${game.slug}`}
        className="group flex w-full flex-col overflow-hidden rounded-lg border border-default bg-surface transition-shadow hover:shadow-md"
      >
        <Image
          src={`/games/${game.slug}.svg`}
          alt=""
          width={560}
          height={350}
          loading={eager ? "eager" : "lazy"}
          className="aspect-8/5 w-full object-cover"
        />
        <div className="flex flex-1 flex-col p-3 md:p-4">
          {/* ห้ามใส่ความสูงขั้นต่ำหรือ padding-bottom ที่ h2 เพราะบรรทัดที่ 3 จะโผล่ใต้จุดไข่ปลา ใช้ line-height กันสระแหว่งแทน */}
          <div className="min-h-13 md:min-h-14.5">
            <h2 className="line-clamp-2 text-small leading-[1.75] font-semibold wrap-anywhere group-hover:text-brand-primary md:text-body md:leading-[1.75]">
              {game.name[locale]}
            </h2>
          </div>
          <p className="mt-2 w-fit rounded-sm bg-subtle px-2 text-caption font-semibold text-secondary">
            {t.category[game.category]}
          </p>
          <p className="mt-1.5 text-caption text-muted">
            {game.platforms.map((platform) => t.platform[platform]).join(", ")}
          </p>
          <p className="mt-auto pt-2">
            <span className="mr-1 text-caption text-secondary">{t.catalog.startingFrom}</span>{" "}
            <span className="price text-small font-semibold md:text-h3">
              {formatBaht(game.startingPrice, locale)}
            </span>
          </p>
        </div>
      </Link>
    </li>
  );
}

export const gameGridClass = "grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-6 lg:grid-cols-4";
