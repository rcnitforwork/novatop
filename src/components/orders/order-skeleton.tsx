import { Skeleton } from "@/components/ui/skeleton";

export function OrderListSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="mt-2">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div className="hidden rounded-lg border border-default bg-surface table:block">
        <div className="h-12 rounded-t-lg bg-subtle" />
        {Array.from({ length: 10 }, (_, row) => (
          <div key={row} className="flex h-16 items-center border-t border-default px-4">
            <Skeleton className="h-3.5 w-full" />
          </div>
        ))}
      </div>
      <div className="space-y-3 table:hidden">
        {Array.from({ length: 4 }, (_, card) => (
          <div key={card} className="h-51 rounded-lg border border-default bg-surface p-4">
            <Skeleton className="h-4 w-3/5" />
            <Skeleton className="mt-5 h-6 w-1/4" />
            <Skeleton className="mt-6 h-4 w-2/5" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function OrderCenterSkeleton({ title, label }: { title: string; label: string }) {
  return (
    <>
      <h1 className="text-h2 font-bold md:text-h1">{title}</h1>
      <div className="mt-4 h-11 md:mt-5" />
      <div className="mt-3 flex flex-col gap-3 md:flex-row">
        <Skeleton className="h-12 rounded-md! md:flex-1" />
        <Skeleton className="h-12 rounded-md! md:w-116" />
      </div>
      <div className="mt-3 h-15" />
      <OrderListSkeleton label={label} />
    </>
  );
}
