"use client";

import { ErrorState } from "@/components/blocks/states";

export default function Error({ reset }: { reset: () => void }) {
  return <ErrorState size="page" onRetry={reset} />;
}
