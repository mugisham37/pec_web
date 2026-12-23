"use client";

import { createContext, useContext, type ReactNode } from "react";
import { ErrorState } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { loadMine } from "@/data/remote/profile";
import { loadOrg } from "@/data/remote/settings";
import type { DB } from "@/data/schema";
import { errorText } from "@/lib/feedback";
import { IS_API } from "./source";
import { useDb, useQuery } from "./use-query";

/** A store-shaped object holding only what the server sent: every other table is empty, never seed data. */
export const serverDb = (part: object = {}) => new Proxy(part, { get: (t, k) => (k in t ? Reflect.get(t, k) : []) }) as DB;

const Ctx = createContext<DB | null>(null);
const LOADERS = { mine: loadMine, org: loadOrg };

/** Api mode: loads the server slice before the screens under it render. Demo mode: nothing. */
export function OrgGate({ part, fallback, children }: { part: keyof typeof LOADERS; fallback?: ReactNode; children: ReactNode }) {
  return IS_API ? (
    <Loaded part={part} fallback={fallback}>
      {children}
    </Loaded>
  ) : (
    children
  );
}

function Loaded({ part, fallback = <LinesSkeleton rows={6} />, children }: { part: keyof typeof LOADERS; fallback?: ReactNode; children: ReactNode }) {
  const q = useQuery<object>(LOADERS[part], [part]);
  if (q.data) return <Ctx.Provider value={serverDb(q.data)}>{children}</Ctx.Provider>;
  if (q.error) return <ErrorState title="Couldn't load this page" description={errorText(q.error)} onRetry={q.retry} />;
  return fallback;
}

/** The demo store, or the slice from the nearest `OrgGate`. */
export function useOrgDb(): DB {
  const local = useDb();
  const server = useContext(Ctx);
  return IS_API ? (server ?? serverDb()) : local;
}
