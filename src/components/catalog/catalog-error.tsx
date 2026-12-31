"use client";

import { useRouter } from "next/navigation";
import { ErrorState } from "@/components/ui/error-state";
import type { ErrorKind } from "@/lib/request-error";

interface CatalogErrorProps {
  readonly kind: ErrorKind;
  readonly code: string;
  readonly retryAfterSeconds?: number;
}

export function CatalogError(props: CatalogErrorProps) {
  const router = useRouter();
  return <ErrorState {...props} onRetry={() => router.refresh()} />;
}
