"use client";

import { useEffect } from "react";
import { ErrorState } from "@/components/ui/error-state";
import { useOnline } from "@/components/ui/use-online";
import { kindFromUnknown } from "@/lib/request-error";

interface ErrorPageProps {
  readonly error: unknown;
  readonly retry: () => void;
}

export default function ErrorPage({ error, retry }: ErrorPageProps) {
  const online = useOnline();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" className="flex flex-1 items-center px-4 py-12">
      <ErrorState kind={kindFromUnknown(error, online)} heading="h1" onRetry={retry} />
    </main>
  );
}
