"use client";

import type { SortingState } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { useQuery } from "@/data/api/use-query";
import type { Page, PageParams } from "@/data/http/client";
import { withFirstPage } from "@/lib/first-page";
import { parseAsString, useQueryState } from "@/lib/url-state";

/**
 * Server list behind a DataTable: `?sort=name` / `?sort=-date` in the URL, a cursor stack for
 * previous/next, filters passed through under their URL names. Needs a <Suspense> boundary.
 * Spread `table` into <DataTable>.
 */
export function useCursorList<P extends Page<unknown>, F extends Record<string, unknown>>(
  fetch: (params: F & PageParams) => Promise<P>,
  filters: F,
  limit = 20,
) {
  const [sort, setSort] = useQueryState("sort", { ...parseAsString, default: "" });
  const key = JSON.stringify([filters, sort, limit]);
  const [pages, setPages] = useState<{ key: string; stack: string[] }>({ key, stack: [] });
  // New filters or sort start again at page 1.
  const stack = pages.key === key ? pages.stack : [];
  const cursor = stack.at(-1);
  const query = useQuery(() => fetch({ ...filters, sort: sort || undefined, limit, cursor }), [key, cursor]);
  // Counts, totals and KPIs come with the first page only: keep them for the later ones.
  const [first, setFirst] = useState<{ key: string; data: P }>();
  if (!cursor && !query.loading && query.data && query.data !== first?.data) setFirst({ key, data: query.data });
  const data = useMemo(
    () => (cursor && query.data && first?.key === key ? withFirstPage(first.data, query.data) : query.data),
    [cursor, query.data, first, key],
  );
  const next = data?.nextCursor;
  return {
    ...query,
    data,
    total: data?.total,
    table: {
      data: (data?.items ?? []) as P["items"],
      loading: query.loading && !data,
      sorting: sort ? [{ id: sort.replace(/^-/, ""), desc: sort.startsWith("-") }] : [],
      onSortingChange: ([s]: SortingState) => setSort(s ? `${s.desc ? "-" : ""}${s.id}` : ""),
      cursor: {
        hasPrev: stack.length > 0,
        hasNext: Boolean(next) && !query.loading,
        onPrev: () => setPages({ key, stack: stack.slice(0, -1) }),
        onNext: () => next && setPages({ key, stack: [...stack, next] }),
      },
    },
  };
}

/** Every row behind the current filters, for CSV exports and bulk actions. */
export async function everyPage<T, F extends object>(fetch: (params: F & PageParams) => Promise<Page<T>>, params: F & { sort?: string }): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  do {
    const page = await fetch({ ...params, limit: 100, cursor });
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return items;
}
