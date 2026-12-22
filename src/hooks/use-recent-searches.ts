"use client";

import { useCallback, useSyncExternalStore } from "react";

const MAX = 8;
const EVENT = "pec:recent-searches";
const key = (userId: string) => `pec.search.recent.${userId}`;

function read(userId: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key(userId)) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

const cache = new Map<string, { raw: string | null; list: string[] }>();
function snapshot(userId: string) {
  const raw = localStorage.getItem(key(userId));
  const hit = cache.get(userId);
  if (hit && hit.raw === raw) return hit.list;
  const list = read(userId);
  cache.set(userId, { raw, list });
  return list;
}
const EMPTY: string[] = [];

/** Last 8 searches per user (localStorage `pec.search.recent.<userId>`). shortcut: browser-only, move to server prefs later. */
export function useRecentSearches(userId: string | undefined) {
  const list = useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVENT, cb);
      window.addEventListener("storage", cb);
      return () => {
        window.removeEventListener(EVENT, cb);
        window.removeEventListener("storage", cb);
      };
    },
    () => (userId ? snapshot(userId) : EMPTY),
    () => EMPTY,
  );
  const remember = useCallback(
    (q: string) => {
      const t = q.trim();
      if (!userId || t.length < 2) return;
      const next = [t, ...read(userId).filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, MAX);
      localStorage.setItem(key(userId), JSON.stringify(next));
      window.dispatchEvent(new Event(EVENT));
    },
    [userId],
  );
  const clear = useCallback(() => {
    if (!userId) return;
    localStorage.removeItem(key(userId));
    window.dispatchEvent(new Event(EVENT));
  }, [userId]);
  return { recent: list, remember, clear };
}
