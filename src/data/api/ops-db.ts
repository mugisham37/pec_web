"use client";

import { useQuery } from "@tanstack/react-query";
import { EMPTY_OPS_DB, loadContext, serverId, type OpsDb, type OpsScreen } from "../remote/ops-context.ts";

/** The records one screen reads; `id` is a record (or approval) that must be in it however old. */
export function useOpsDb(screen: OpsScreen = "inbox", id?: string): OpsDb {
  const record = id && serverId(id);
  return useQuery({ queryKey: ["ops-context", screen, record], queryFn: () => loadContext(screen, record) }).data ?? EMPTY_OPS_DB;
}

/**
 * For the app shell, on every page: no context read. Badges come from `useLiveBadges`,
 * and the context never carried roles, notifications or preferences.
 */
export function useShellDb(): OpsDb {
  return EMPTY_OPS_DB;
}
