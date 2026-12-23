"use client";

import { useQuery } from "@tanstack/react-query";
import { EMPTY_OPS_DB, loadContext, type OpsDb } from "../remote/ops-context.ts";

/** The records operations and home screens read: the server's context. */
export function useOpsDb(): OpsDb {
  return useQuery({ queryKey: ["ops-context"], queryFn: loadContext }).data ?? EMPTY_OPS_DB;
}

/**
 * For the app shell, on every page: no context read. Badges come from `useLiveBadges`,
 * and the context never carried roles, notifications or preferences.
 */
export function useShellDb(): OpsDb {
  return EMPTY_OPS_DB;
}
