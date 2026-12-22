"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ErrorState, NotFoundState } from "@/components/blocks/states";
import { Skeleton } from "@/components/ui/skeleton";
import { useDb } from "@/data/api";
import { useOnline } from "@/hooks/use-online";
import { errorId as makeErrorId } from "@/lib/mobile";
import { notify } from "@/lib/feedback";

/** AppShell listens for this and opens the command palette (S62 "Search instead"). */
export const OPEN_PALETTE_EVENT = "pec:open-palette";
/** Opens Ctrl K, optionally prefilled (`detail` = query). */
export const openPalette = (query = "") =>
  window.dispatchEvent(new CustomEvent(OPEN_PALETTE_EVENT, { detail: query }));

/** Last path segment as words: "/finance/kigali-stage" → "kigali stage". */
export const lastSegmentQuery = (path: string) =>
  decodeURIComponent(path.split("/").filter(Boolean).at(-1) ?? "").replace(/[-_+]+/g, " ").trim();

/** 404 inside the shell: sidebar and top bar stay, so navigation keeps working. */
export function NotFoundPage({ shell = true }: { shell?: boolean }) {
  const path = usePathname();
  return (
    <NotFoundState
      path={path}
      onSearch={shell ? () => openPalette(lastSegmentQuery(path)) : undefined}
    />
  );
}

/**
 * 500 for a route segment. Try again (`retry`, Next 16.5; `reset` fallback) with a spinner, Copy error details,
 * Error ID from the digest. Two failed retries add "Still failing. Share the error ID with <admin>".
 */
export function RouteErrorPage({
  error,
  retry,
  reset,
  supportName,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
  supportName?: string;
}) {
  const path = usePathname();
  const digest =
    error instanceof Error
      ? (error as Error & { digest?: string }).digest
      : undefined;
  const [id] = useState(() => makeErrorId(`${path}|${Date.now()}`, digest));
  const [tries, setTries] = useState(0);
  const [retrying, setRetrying] = useState(false);
  useEffect(() => {
    // shortcut: console only, no telemetry; add Sentry when pec_server exists.
    console.error(`[PEC ${id}]`, error);
  }, [error, id]);

  const again = () => {
    setRetrying(true);
    setTries((n) => n + 1);
    (retry ?? reset)?.();
    // Success unmounts this; another failure re-renders it and the timer clears the spinner.
    setTimeout(() => setRetrying(false), 1500);
  };
  const copy = async () => {
    const details = {
      errorId: id,
      path,
      time: new Date().toISOString(),
      digest,
      message: error instanceof Error ? error.message : String(error),
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(details, null, 2));
      notify.success("Error details copied");
    } catch {
      notify.error("Couldn't copy. Select the error ID instead.");
    }
  };
  return (
    <ErrorState
      size="page"
      title="This page didn't load"
      description="It's on our side, not yours. Your last saved changes are safe."
      errorId={id}
      onRetry={again}
      retrying={retrying}
      failures={tries}
      supportName={supportName}
      onCopy={copy}
    />
  );
}

/** In-shell error: names the system admin as support. */
export function ShellErrorPage(p: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  const db = useDb();
  const admin = db.users.find(
    (u) => u.role === "system-admin" && u.status === "active",
  );
  return <RouteErrorPage {...p} supportName={admin?.name} />;
}

/** Route loading: page header + 6 rows. Fades in after 300 ms so fast loads never flash. */
export function RouteLoading() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="animate-in fill-mode-both fade-in delay-300 duration-200"
    >
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-56 max-w-[70vw]" />
        </div>
        <Skeleton className="h-9 w-32 max-sm:w-full" />
      </div>
      <div className="rounded-card border border-line bg-surface">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="flex items-center gap-3 border-b border-line px-4 py-3.5 last:border-0"
          >
            <Skeleton className="size-8 shrink-0 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="h-4 w-20 max-sm:hidden" />
          </div>
        ))}
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

/** Offline → online: the banner goes away and a toast says so (S62). */
export function useBackOnlineToast() {
  const online = useOnline();
  const [was, setWas] = useState(online);
  if (was !== online) {
    setWas(online);
    if (online)
      queueMicrotask(() =>
        notify.success("Back online", "Your changes are being sent."),
      );
  }
}
