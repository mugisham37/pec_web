"use client";

import { keepPreviousData, useMutation as useTanstackMutation, useQuery as useTanstackQuery } from "@tanstack/react-query";
import { useCallback, useId, useState, useSyncExternalStore, type DependencyList } from "react";
import { getDb, getServerDb, subscribe, type DB } from "../db.ts";

export type QueryState<T> = { data: T | undefined; error: Error | undefined; loading: boolean; retry: () => void };

/** The live store snapshot; re-renders on every write. */
export function useDb(): DB {
  return useSyncExternalStore(subscribe, getDb, getServerDb);
}

let version = 0;
const nextVersion = () => ++version;

/**
 * Runs an async api call and re-runs it when deps change or the store changes (server writes
 * invalidate through the query client). Keeps the last data while refetching.
 */
export function useQuery<T>(fn: () => Promise<T>, deps: DependencyList): QueryState<T> {
  const db = useDb();
  const id = useId();
  // Deps are compared by reference, like an effect; they need not be serialisable.
  const next = [...deps, db];
  const [key, setKey] = useState(() => ({ deps: next, v: nextVersion() }));
  if (next.length !== key.deps.length || next.some((d, i) => !Object.is(d, key.deps[i]))) setKey({ deps: next, v: nextVersion() });
  const v = key.v;
  const q = useTanstackQuery({
    queryKey: ["local", id, v],
    // Wrapped: TanStack rejects `undefined` as data.
    queryFn: async () => ({ value: await fn() }),
    placeholderData: keepPreviousData,
    structuralSharing: false,
    gcTime: 0,
  });
  const { refetch } = q;
  const retry = useCallback(() => void refetch(), [refetch]);
  return { data: q.data?.value, error: q.isFetching ? undefined : (q.error ?? undefined), loading: q.isFetching || q.isPending, retry };
}

/** Wraps a mutation with pending/error state for buttons and forms. */
export function useMutation<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  const m = useTanstackMutation<R, Error, A>({ mutationFn: (args) => fn(...args) });
  const { mutateAsync } = m;
  const run = useCallback((...args: A) => mutateAsync(args), [mutateAsync]);
  return { run, pending: m.isPending, error: m.error ?? undefined };
}
