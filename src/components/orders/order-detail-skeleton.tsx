import { cardClass } from "@/components/checkout/layout";
import { Skeleton } from "@/components/ui/skeleton";

export function OrderDetailSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div className={`${cardClass} mt-4 h-52 md:mt-6`}>
        <Skeleton className="h-6 w-28 rounded-full!" />
        <Skeleton className="mt-5 h-8 w-1/2" />
        <Skeleton className="mt-4 h-4 w-3/5" />
      </div>
      <div className="mt-5 grid gap-5 md:mt-6 md:grid-cols-[minmax(0,1fr)_20rem] md:gap-6 lg:grid-cols-[minmax(0,1fr)_25rem]">
        <div className={`${cardClass} h-80`}>
          <Skeleton className="h-6 w-2/5" />
        </div>
        <div className={`${cardClass} h-80`}>
          <Skeleton className="h-6 w-2/5" />
        </div>
      </div>
    </div>
  );
}
