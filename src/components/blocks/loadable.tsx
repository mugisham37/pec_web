"use client";

import { useInfiniteQuery, type UseQueryResult } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState, NotFoundState } from "@/components/blocks/states";
import type { Page } from "@/data/http/client";
import { ApiError } from "@/data/http/errors";
import { useT } from "@/lib/i18n";

export function Loading({ rows = 3 }: { rows?: number }) {
  const t = useT();
  return (
    <div role="status" aria-label={t("Loading")} className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-16 w-full rounded-card" />
      ))}
    </div>
  );
}

export function Failed({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const t = useT();
  if (error instanceof ApiError && error.code === "not-found") return <NotFoundState size="panel" homeHref="/" action={<Button variant="outline" onClick={onRetry}>{t("Try again")}</Button>} description={t("It may not be available yet, or the link is old.")} />;
  return <ErrorState onRetry={onRetry} description={error instanceof Error ? error.message : undefined} />;
}

/** Loading, error and not-found for one query; renders `children` with the data. */
export function Loadable<T>({ q, rows, children }: { q: UseQueryResult<T>; rows?: number; children: (data: T) => React.ReactNode }) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.isError) return <Failed error={q.error} onRetry={() => void q.refetch()} />;
  return <Loading rows={rows} />;
}

/** A cursor-paged list with every state and "Load more". */
export function Paged<T>({
  queryKey,
  load,
  empty,
  children,
}: {
  queryKey: readonly unknown[];
  load: (cursor?: string) => Promise<Page<T>>;
  empty: { title: string; description?: string; action?: React.ReactNode };
  children: (items: T[]) => React.ReactNode;
}) {
  const t = useT();
  const q = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => load(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  if (!q.data) return q.isError ? <Failed error={q.error} onRetry={() => void q.refetch()} /> : <Loading />;
  const items = q.data.pages.flatMap((p) => p.items);
  if (!items.length) return <EmptyState {...empty} />;
  return (
    <>
      {children(items)}
      {q.hasNextPage ? (
        <div className="mt-6 text-center">
          <Button variant="outline" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
            {t("Load more")}
          </Button>
        </div>
      ) : null}
    </>
  );
}
