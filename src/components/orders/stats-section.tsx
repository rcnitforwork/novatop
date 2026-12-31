"use client";

import clsx from "clsx";
import { ChartColumn, ChevronDown } from "lucide-react";
import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useOrdersText } from "./orders-text";

export function StatsSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="grid gap-4 table:grid-cols-2">
      <p role="status" className="sr-only">
        {label}
      </p>
      <Skeleton className="h-96 rounded-lg!" />
      <Skeleton className="h-96 rounded-lg!" />
    </div>
  );
}

function LoadingChunk() {
  return <StatsSkeleton label={useOrdersText().orders.stats.loading} />;
}

const OrderStatsPanel = dynamic(() => import("./stats-panel").then((module) => module.StatsPanel), {
  ssr: false,
  loading: LoadingChunk,
});

/** ปิดไว้ก่อน ตารางจึงอยู่บนสุด และไม่โหลดทั้งโค้ดกราฟและข้อมูลจนกว่าจะเปิด */
export function StatsSection() {
  const { stats: t } = useOrdersText().orders;
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <section aria-label={t.title} className="mt-4 md:mt-5">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md font-medium text-brand-primary"
      >
        <ChartColumn aria-hidden className="size-5" />
        {open ? t.hide : t.show}
        <ChevronDown aria-hidden className={clsx("size-5 transition-transform motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      {open && (
        <div id={panelId} className="mt-2 mb-5">
          <OrderStatsPanel />
        </div>
      )}
    </section>
  );
}
