import { Skeleton } from "@/components/ui/skeleton";
import type { ClientDictionary } from "@/i18n/client";
import { gameGridClass, summaryColumnClass } from "./layout";

interface SkeletonProps {
  readonly t: ClientDictionary["game"];
}

/** จำนวนแพ็กเกจรู้ล่วงหน้า จึงจองพื้นที่ได้พอดีและหน้าไม่ขยับเมื่อราคามาถึง */
export function PackagePurchaseSkeleton({ t, count }: SkeletonProps & { count: number }) {
  return (
    <>
      <div aria-busy="true" className="mt-10 pb-6 md:mt-0">
        <h2 className="text-h3 font-semibold">{t.choosePackage}</h2>
        <p role="status" className="sr-only">
          {t.loading}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3">
          {Array.from({ length: count }, (_, index) => (
            <div key={index} className="flex h-28 flex-col justify-between rounded-md border border-default bg-surface p-4">
              <Skeleton className="h-3.5 w-3/5" />
              <Skeleton className="h-5 w-1/2" />
            </div>
          ))}
        </div>
      </div>
      <div aria-hidden className={summaryColumnClass}>
        <div className="flex h-81 flex-col rounded-lg border border-default bg-surface p-6">
          <p className="text-h3 font-semibold">{t.summary}</p>
          <Skeleton className="mt-6 h-3.5" />
          <Skeleton className="mt-6 h-3.5" />
          <Skeleton className="mt-8 h-7" />
          <Skeleton className="mt-auto h-12 rounded-md!" />
        </div>
      </div>
      <div aria-hidden className="sticky bottom-0 -mx-4 h-18.25 border-t border-default bg-surface md:hidden" />
    </>
  );
}

/** ใช้ตอนเปลี่ยนหน้าในเว็บ ก่อนที่จะรู้ว่าเป็นเกมไหน */
export function GameSkeleton({ t }: SkeletonProps) {
  return (
    <>
      <Skeleton className="h-5.75 w-56" />
      <Skeleton className="-mx-4 mt-3 h-45 rounded-none! md:mx-0 md:mt-7 md:h-80 md:rounded-xl!" />
      <div className={gameGridClass}>
        <div>
          <Skeleton className="h-9 w-3/5" />
          <Skeleton className="mt-4 h-5 w-32" />
          <Skeleton className="mt-10 h-3.5" />
          <Skeleton className="mt-4 h-3.5 w-2/5" />
          <Skeleton className="mt-4 h-3.5 w-3/4" />
        </div>
        <PackagePurchaseSkeleton t={t} count={6} />
      </div>
    </>
  );
}
