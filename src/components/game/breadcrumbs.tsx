import { ChevronRight } from "lucide-react";
import Link from "next/link";

export interface Crumb {
  readonly name: string;
  readonly href: string;
}

/** รายการสุดท้ายคือหน้าปัจจุบัน จึงไม่เป็นลิงก์ */
export function Breadcrumbs({ label, crumbs }: { label: string; crumbs: readonly Crumb[] }) {
  return (
    <nav aria-label={label}>
      <ol className="flex items-center gap-2 text-small text-secondary">
        {crumbs.map(({ name, href }, index) => {
          const isCurrent = index === crumbs.length - 1;
          return (
            <li key={href} className={isCurrent ? "flex min-w-0 items-center gap-2" : "flex shrink-0 items-center gap-2"}>
              {index > 0 && <ChevronRight aria-hidden className="size-4 shrink-0" />}
              {isCurrent ? (
                <span aria-current="page" className="truncate font-medium text-primary">
                  {name}
                </span>
              ) : (
                <Link href={href} className="hover:text-primary hover:underline">
                  {name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
