"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GlobalSearch, isScope } from "@/components/sections/shared/global-search";
import { useQuickActions } from "@/components/shell/quick-actions";
import type { SearchScope } from "@/data/selectors/search";
import { parseAsString, useQueryState } from "@/lib/url-state";

const scopeParser = {
  parse: (v: string): SearchScope | null => (isScope(v) ? v : null),
  serialize: (v: SearchScope) => v,
};

/** Full results page: every hit (no per-group cap), scope in the URL, query synced on a short delay. */
export function SearchResultsPage() {
  const router = useRouter();
  const [q, setQ] = useQueryState("q", { ...parseAsString, default: "" });
  const [scope, setScope] = useQueryState<SearchScope>("scope", { ...scopeParser, default: "all" });
  const [draft, setDraft] = useState(q);
  const [synced, setSynced] = useState(q);
  if (q !== synced) {
    // Back/forward or a new "Show all" changed the URL: follow it.
    setSynced(q);
    setDraft(q);
  }
  const quickActions = useQuickActions();
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 max-md:-mx-4 max-md:-my-6 max-md:w-auto">
      <h1 className="text-xl font-semibold text-ink max-md:sr-only">Search</h1>
      <GlobalSearch
        variant="page"
        query={draft}
        onQueryChange={(v) => {
          setDraft(v);
          setSynced(v);
          setQ(v || null);
        }}
        scope={scope}
        onScopeChange={setScope}
        onOpen={(href, newTab) =>
          newTab ? window.open(href, "_blank", "noopener") : router.push(href)
        }
        quickActions={quickActions}
      />
    </div>
  );
}
