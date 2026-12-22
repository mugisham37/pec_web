"use client";

import { useCallback, useEffect, useState, useSyncExternalStore, type DependencyList } from "react";
import { getDb, getServerDb, subscribe, type DB } from "../db.ts";

export type QueryState<T> = { data: T | undefined; error: Error | undefined; loading: boolean; retry: () => void };

/** The live store snapshot; re-renders on every write. */
export function useDb(): DB {
  return useSyncExternalStore(subscribe, getDb, getServerDb);
}

/**
 * Runs an async api call and re-runs it when deps change or the store changes.
 * Keeps the last data while refetching so panels don't flash back to skeletons.
 */
export function useQuery<T>(fn: () => Promise<T>, deps: DependencyList): QueryState<T> {
  const db = useDb();
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState<Omit<QueryState<T>, "retry">>({ data: undefined, error: undefined, loading: true });
  useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading flag must flip when inputs change
    setState((s) => ({ ...s, loading: true, error: undefined }));
    fn().then(
      (data) => live && setState({ data, error: undefined, loading: false }),
      (error: unknown) => live && setState((s) => ({ data: s.data, error: error instanceof Error ? error : new Error(String(error)), loading: false })),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- caller supplies deps for fn
  }, [...deps, db, nonce]);
  const retry = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, retry };
}

/** Wraps a mutation with pending/error state for buttons and forms. */
export function useMutation<A extends unknown[], R>(fn: (...args: A) => Promise<R>) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<Error>();
  const run = useCallback(
    async (...args: A) => {
      setPending(true);
      setError(undefined);
      try {
        return await fn(...args);
      } catch (e) {
        setError(e instanceof Error ? e : new Error(String(e)));
        throw e;
      } finally {
        setPending(false);
      }
    },
    [fn],
  );
  return { run, pending, error };
}
