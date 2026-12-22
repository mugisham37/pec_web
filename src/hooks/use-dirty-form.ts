"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { changedKeys, changeSummary } from "@/lib/dirty-form";
import { registerPanelGuard } from "@/lib/panel-guard";

export type DirtyGuard = { open: boolean; cancel: () => void; confirm: () => void };

/**
 * Settings-page form state: draft vs saved copy, which fields changed, and the same
 * "Discard changes?" leave guard SidePanel uses (panel-guard + browser unload).
 * Render `<DiscardChangesDialog guard={form.guard} />` once on the page.
 */
export function useDirtyForm<T extends Record<string, unknown>>(initial: T, labels: Partial<Record<keyof T, string>> = {}) {
  const [saved, setSaved] = useState(initial);
  const [values, setValues] = useState(initial);
  const [pending, setPending] = useState<() => void>();

  const changed = useMemo(() => changedKeys(saved, values), [saved, values]);
  const dirty = changed.length > 0;
  const changedLabels = changed.map((k) => labels[k] ?? k);

  useEffect(() => {
    if (!dirty) return;
    registerPanelGuard((go) => setPending(() => go));
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", unload);
    return () => {
      registerPanelGuard(null);
      window.removeEventListener("beforeunload", unload);
    };
  }, [dirty]);

  const set = useCallback(<K extends keyof T>(key: K, value: T[K]) => setValues((v) => ({ ...v, [key]: value })), []);
  const reset = useCallback(() => setValues(saved), [saved]);
  /** After a successful save: the draft (or `next`) becomes the saved copy. */
  const commit = useCallback((next?: T) => {
    const v = next ?? values;
    setSaved(v);
    setValues(v);
  }, [values]);
  /** Run `go` now, or after "Discard changes?" is confirmed. */
  const requestLeave = useCallback((go: () => void) => (dirty ? setPending(() => go) : go()), [dirty]);

  const guard: DirtyGuard = {
    open: !!pending,
    cancel: () => setPending(undefined),
    confirm: () => {
      const go = pending;
      setPending(undefined);
      setValues(saved);
      registerPanelGuard(null);
      go?.();
    },
  };

  return {
    values,
    saved,
    set,
    setValues,
    reset,
    commit,
    dirty,
    changed,
    changedLabels,
    summary: changeSummary(changedLabels),
    isChanged: (key: keyof T) => changed.includes(key as keyof T & string),
    requestLeave,
    guard,
  };
}
