import { Skeleton } from "@/components/ui/skeleton";
import { gameGridClass } from "./game-card";

/** ขนาดเท่ากับของจริง หน้าจึงไม่ขยับเมื่อข้อมูลมาถึง */
export function GameGridSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div className={gameGridClass}>
        {Array.from({ length: 12 }, (_, index) => (
          <div key={index} className="overflow-hidden rounded-lg border border-default bg-surface">
            <Skeleton className="aspect-8/5 rounded-none!" />
            <div className="flex h-41.5 flex-col p-3 md:h-45.5 md:p-4">
              <Skeleton className="h-3.5 w-11/12" />
              <Skeleton className="mt-2 h-3.5 w-3/5" />
              <Skeleton className="mt-4 h-5 w-14" />
              <Skeleton className="mt-3 h-3 w-4/5" />
              <Skeleton className="mt-auto h-4 w-3/5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CatalogSkeleton({ label }: { label: string }) {
  return (
    <>
      <div aria-hidden className="flex flex-col gap-3 md:gap-4">
        <div className="flex flex-col gap-3 md:flex-row md:gap-4">
          <Skeleton className="h-12 flex-1 rounded-md! max-md:flex-none" />
          <Skeleton className="h-12 rounded-md! md:w-55" />
        </div>
        <Skeleton className="hidden h-11 w-2/3 rounded-full! md:block" />
      </div>
      <div className="mt-8">
        <GameGridSkeleton label={label} />
      </div>
    </>
  );
}
