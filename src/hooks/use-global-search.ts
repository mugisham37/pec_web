"use client";

import { useQuery as useServerQuery } from "@tanstack/react-query";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useSession } from "@/components/auth/session";
import { useDb } from "@/data/api";
import { IS_API } from "@/data/api/source";
import { searchServer } from "@/data/remote/search";
import {
  buildSearchIndex,
  pageDocs,
  searchDocs,
  SCOPE_KINDS,
  type SearchDoc,
  type SearchHit,
  type SearchResult,
  type SearchScope,
} from "@/data/selectors/search";
import { allNavFor } from "@/lib/nav";

export type QuickAction = { label: string; href: string; keywords?: string[] };

const EMPTY: SearchResult = {
  hits: [],
  counts: { all: 0, money: 0, records: 0, people: 0, actions: 0 },
};

/** `GET /search` 250 ms after typing stops (api mode; the server needs 2+ characters). */
function useServerHits(query: string) {
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);
  const enabled = IS_API && q.length >= 2 && query.trim().length >= 2;
  const res = useServerQuery({ queryKey: ["search", q], queryFn: () => searchServer(q), enabled });
  return { hits: enabled ? res.data : undefined, pending: IS_API && (res.isFetching || q !== query.trim()) };
}

/** Adds server records to the locally ranked pages and actions. */
function withServerHits(local: SearchResult, server: SearchHit[] | undefined, scope: SearchScope): SearchResult {
  if (!server?.length) return local;
  const counts = { ...local.counts, all: local.counts.all + server.length };
  for (const s of Object.keys(SCOPE_KINDS) as (keyof typeof SCOPE_KINDS)[])
    counts[s] += server.filter((h) => SCOPE_KINDS[s].includes(h.kind)).length;
  const mine = scope === "all" ? server : server.filter((h) => SCOPE_KINDS[scope].includes(h.kind));
  return { ...local, counts, hits: [...local.hits, ...mine].sort((a, b) => b.score - a.score) };
}

/**
 * Records + pages + quick actions, permission-filtered before ranking and counting.
 * The index is memoised on the db snapshot; the query is deferred so typing stays responsive.
 */
export function useGlobalSearch(
  query: string,
  scope: SearchScope,
  actions: readonly QuickAction[] = [],
) {
  const db = useDb();
  const { user } = useSession();
  const records = useMemo(() => (IS_API ? [] : buildSearchIndex(db)), [db]);
  const pages = useMemo(
    () => (user ? pageDocs(user, allNavFor(user)) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- roles feed permission checks
    [user, db.roles],
  );
  const actionDocs = useMemo<SearchDoc[]>(
    () =>
      actions.map((a) => ({
        id: `action:${a.href}:${a.label}`,
        kind: "action",
        module: "settings",
        title: a.label,
        subtitle: "Action",
        href: a.href,
        keywords: a.keywords ?? [],
        checked: true,
      })),
    [actions],
  );
  const docs = useMemo(
    () => [...records, ...pages, ...actionDocs],
    [records, pages, actionDocs],
  );
  const q = useDeferredValue(query);
  const result = useMemo(
    () => (user && q.trim() ? searchDocs(docs, user, q, scope) : EMPTY),
    [docs, user, q, scope],
  );
  const server = useServerHits(query);
  const merged = useMemo(() => withServerHits(result, server.hits, scope), [result, server.hits, scope]);
  return { result: merged, docs, user, db, pending: q !== query || server.pending };
}
