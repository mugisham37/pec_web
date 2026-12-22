"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { guardPanel } from "./panel-guard";
import { parseAsString, withParam, type Parser } from "./url-parsers";

export * from "./url-parsers";

type Options<T> = Parser<T> & {
  default: T;
  /** "push" adds a history entry so Back undoes it (open panels); default "replace". */
  history?: "push" | "replace";
};
type Setter<T> = (value: T | null | ((prev: T) => T | null)) => void;

/**
 * One query-string value as React state. Setting the default (or null) removes the key.
 * Pages that use it must sit under a <Suspense> boundary (useSearchParams).
 */
export function useQueryState<T>(key: string, opts: Options<T>): [T, Setter<T>] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = params.get(key);
  const { parse, serialize, default: fallback, history = "replace" } = opts;
  const value = useMemo(() => (raw === null ? fallback : (parse(raw) ?? fallback)), [raw, parse, fallback]);
  const set = useCallback<Setter<T>>(
    (next) => {
      const v = typeof next === "function" ? (next as (p: T) => T | null)(value) : next;
      const s = v === null || serialize(v) === serialize(fallback) ? null : serialize(v);
      const url = `${pathname}${withParam(window.location.search, key, s)}`;
      if (history === "push") router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [value, serialize, fallback, pathname, key, history, router],
  );
  return [value, set];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- heterogeneous option map; values are re-typed below
type AnyOptions = Options<any>;
type ValuesOf<S extends Record<string, AnyOptions>> = { [K in keyof S]: S[K] extends Options<infer T> ? T : never };

/** Several keys at once, updated in one navigation. Define `spec` outside the component (stable). */
export function useQueryStates<S extends Record<string, AnyOptions>>(spec: S) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const values = Object.fromEntries(
    Object.entries(spec).map(([k, o]) => {
      const raw = params.get(k);
      return [k, raw === null ? o.default : (o.parse(raw) ?? o.default)];
    }),
  ) as ValuesOf<S>;
  const set = useCallback(
    (patch: { [K in keyof S]?: ValuesOf<S>[K] | null }, history: "push" | "replace" = "replace") => {
      let search = window.location.search;
      for (const [k, v] of Object.entries(patch)) {
        const o = spec[k];
        search = withParam(search, k, v === null || v === undefined || o.serialize(v) === o.serialize(o.default) ? null : o.serialize(v));
      }
      const url = `${pathname}${search}`;
      if (history === "push") router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [spec, pathname, router],
  );
  return [values, set] as const;
}

/**
 * `?unit=A-102` style panel state: [open id, open(id), close()]. Opening pushes history so
 * Back closes the panel. Pages using it need a <Suspense> boundary.
 */
export function usePanelParam(key: string) {
  const [value, set] = useQueryState(key, { ...parseAsString, default: "", history: "push" });
  // Guarded: a dirty form panel asks "Discard changes?" before the record swaps or closes.
  const open = useCallback((id: string) => guardPanel(() => set(id)), [set]);
  const close = useCallback(() => guardPanel(() => set(null)), [set]);
  return [value || undefined, open, close] as const;
}
