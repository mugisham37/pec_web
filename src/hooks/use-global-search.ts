"use client";

import { useDeferredValue, useMemo } from "react";
import { useSession } from "@/components/auth/session";
import { useDb } from "@/data/api";
import {
  buildSearchIndex,
  pageDocs,
  searchDocs,
  type SearchDoc,
  type SearchResult,
  type SearchScope,
} from "@/data/selectors/search";
import { allNavFor } from "@/lib/nav";

export type QuickAction = { label: string; href: string; keywords?: string[] };

const EMPTY: SearchResult = {
  hits: [],
  counts: { all: 0, money: 0, records: 0, people: 0, actions: 0 },
};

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
  const records = useMemo(() => buildSearchIndex(db), [db]);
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
  return { result, docs, user, db, pending: q !== query };
}
