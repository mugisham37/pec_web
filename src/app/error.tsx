"use client";

import { RouteErrorPage } from "@/components/shell/route-states";

export default function Error(p: { error: unknown; retry?: () => void; reset?: () => void }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4">
      <RouteErrorPage {...p} />
    </main>
  );
}
