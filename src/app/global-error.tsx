"use client";

import "./globals.css";
import { RouteErrorPage } from "@/components/shell/route-states";

/** Root layout crashed: own document, no providers. Tokens come from globals.css. */
export default function GlobalError(p: { error: unknown; retry?: () => void; reset?: () => void }) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-canvas font-sans text-ink antialiased">
        <title>Something went wrong · PEC</title>
        <main className="grid min-h-dvh place-items-center px-4">
          <RouteErrorPage {...p} />
        </main>
      </body>
    </html>
  );
}
