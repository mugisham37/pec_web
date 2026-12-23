"use client";

import { IS_API } from "@/data/api/source";
import { useOrgDb } from "@/data/api/org-db";
import Link from "next/link";
import { useCan, useSession } from "@/components/auth/session";
import { PageHeader } from "@/components/blocks/entity-header";
import { EmptyState, NoResultsState } from "@/components/blocks/states";
import { ModuleBadge, type ModuleKey } from "@/components/ui/indicators";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { myActivity } from "@/data/api/profile";
import { addDays, now, today } from "@/data/clock";
import { auditModule } from "@/domain/audit";
import type { Module } from "@/domain/permissions";
import { formatDate } from "@/lib/format";
import { dayGroupLabel } from "@/lib/records-kit";
import { parseAsEnum, parseAsString, useQueryState } from "@/lib/url-state";

const BADGE: Partial<Record<Module, ModuleKey>> = {
  "real-estate": "real-estate",
  events: "events",
  ecommerce: "ecommerce",
  transactions: "finance",
  invoices: "finance",
  accounts: "finance",
  budgets: "finance",
  reconciliation: "finance",
  reports: "finance",
  taxes: "tax",
  "settings.taxes": "tax",
  requisitions: "operations",
  approvals: "operations",
  contracts: "operations",
  documents: "operations",
  users: "people",
  "audit-log": "security",
};
const RANGES = ["7d", "30d", "all"] as const;
const PAGE = 120;

/** S58 `/profile/activity`: my own audit trail (visibleAuditEvents ∩ me), grouped by day. */
export function MyActivityPage() {
  const { user } = useSession();
  const db = useOrgDb();
  const fullLog =
    useCan("audit-log", "view") &&
    user &&
    db.roles &&
    ![
      "accountant",
      "department-manager",
      "department-staff",
      "door-staff",
    ].includes(user.role);
  const [q, setQ] = useQueryState("q", { ...parseAsString, default: "" });
  const [range, setRange] = useQueryState("range", { ...parseAsEnum(RANGES), default: "30d" as const });
  if (!user) return null;
  const from =
    range === "all" ? "" : addDays(today(), range === "7d" ? -7 : -30);
  // The server already returns only my events.
  const all = IS_API ? db.auditEvents : myActivity(db, user);
  const needle = q.trim().toLowerCase();
  const rows = all.filter(
    (e) =>
      e.at.slice(0, 10) >= from &&
      (!needle || `${e.summary} ${e.entityRef}`.toLowerCase().includes(needle)),
  );
  const shown = rows.slice(0, PAGE);
  const groups = new Map<string, typeof shown>();
  for (const e of shown)
    groups.set(e.at.slice(0, 10), [
      ...(groups.get(e.at.slice(0, 10)) ?? []),
      e,
    ]);
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="My activity"
        description="Everything you did in PEC, from the tamper-evident audit log. Only you and auditors see this list."
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <SearchInput
          aria-label="Search my activity"
          placeholder="Search what you did…"
          value={q}
          onChange={(e) => void setQ(e.target.value || null)}
          className="h-11 sm:max-w-sm md:h-9"
        />
        <SegmentedControl
          aria-label="Period"
          value={range}
          onChange={(r) => void setRange(r)}
          segments={[
            { value: "7d", label: "7 days" },
            { value: "30d", label: "30 days" },
            { value: "all", label: "All" },
          ]}
        />
      </div>
      {!all.length ? (
        <EmptyState
          title="Nothing yet"
          description="When you create, approve or change something, it shows up here."
        />
      ) : !rows.length ? (
        <NoResultsState
          what="activity"
          onClear={() => (void setQ(null), void setRange(null))}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {[...groups].map(([day, events]) => (
            <section key={day} aria-label={dayGroupLabel(day, now())}>
              <h2 className="mb-2 text-xs font-semibold tracking-wider text-ink-4 uppercase">
                {dayGroupLabel(day, now())}
              </h2>
              <ol className="divide-y divide-divider overflow-hidden rounded-card border border-line bg-surface shadow-xs">
                {events.map((e) => {
                  const m = BADGE[auditModule(e)] ?? "settings";
                  const body = (
                    <>
                      <time
                        dateTime={e.at}
                        className="w-12 shrink-0 pt-0.5 font-mono text-xs text-ink-4 tabular-nums"
                      >
                        {e.at.slice(11, 16)}
                      </time>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-ink">
                          {e.summary}
                        </span>
                        <span className="block truncate text-xs text-ink-4">
                          {e.entityRef}
                          {e.onBehalfOf && e.onBehalfOf !== user.id
                            ? " · on behalf of a colleague"
                            : ""}
                          {e.device ? ` · ${e.device}` : ""}
                        </span>
                      </span>
                      <ModuleBadge
                        module={m}
                        className="shrink-0 max-sm:hidden"
                      />
                    </>
                  );
                  return (
                    <li key={e.id}>
                      {fullLog ? (
                        <Link
                          href={`/audit-log?event=${e.id}`}
                          className="flex min-h-12 items-start gap-3 px-4 py-3 outline-none hover:bg-subtle focus-visible:bg-subtle"
                        >
                          {body}
                        </Link>
                      ) : (
                        <div className="flex min-h-12 items-start gap-3 px-4 py-3">
                          {body}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
          {rows.length > PAGE ? (
            <p className="text-center text-xs text-ink-4">
              Showing the latest {PAGE} of {rows.length}. Narrow the period or
              search to see older ones.
            </p>
          ) : null}
          <p className="text-xs text-ink-4">
            Last entry {formatDate(all[0]!.at, "medium")}. Entries can&apos;t be
            edited or deleted.
          </p>
        </div>
      )}
    </div>
  );
}
