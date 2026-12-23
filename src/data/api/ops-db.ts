"use client";

import { useQuery as useServerQuery } from "@tanstack/react-query";
import { EMPTY_OPS_DB, loadContext, type OpsDb } from "../remote/ops-context.ts";
import type { DB } from "../schema.ts";
import { IS_API } from "./source.ts";
import { useDb } from "./use-query.ts";

/** The records operations and home screens read: the demo store, or the server's context in api mode. */
export function useOpsDb(): DB | OpsDb {
  const demo = useDb();
  const server = useServerQuery({ queryKey: ["ops-context"], queryFn: loadContext, enabled: IS_API });
  return IS_API ? (server.data ?? EMPTY_OPS_DB) : demo;
}

/**
 * For the app shell, on every page: no context read in api mode. Badges come from `useLiveBadges`,
 * and the context never carried roles, notifications or preferences.
 */
export function useShellDb(): DB | OpsDb {
  const demo = useDb();
  return IS_API ? EMPTY_OPS_DB : demo;
}
