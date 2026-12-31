import { Skeleton } from "@/components/ui/skeleton";
import { cardClass, checkoutGridClass } from "./layout";

export function CheckoutSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div className="mt-4 grid grid-cols-3 md:mt-6">
        {[1, 2, 3].map((step) => (
          <div key={step} className="flex flex-col items-center">
            <Skeleton className="size-11 rounded-full!" />
            <Skeleton className="mt-3 h-3.5 w-3/5" />
          </div>
        ))}
      </div>
      <div className={checkoutGridClass}>
        <div className={`${cardClass} h-70`}>
          <Skeleton className="h-6 w-2/5" />
          <Skeleton className="mt-8 h-3.5 w-1/5" />
          <Skeleton className="mt-3 h-12 rounded-md!" />
        </div>
        <div className={`${cardClass} h-70`}>
          <Skeleton className="h-6 w-2/5" />
          <Skeleton className="mt-4 h-12.5 w-20" />
          <Skeleton className="mt-8 h-7" />
        </div>
      </div>
    </div>
  );
}
