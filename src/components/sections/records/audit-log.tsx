"use client";

/**
 * S56 Audit log (and "My activity" for own-scope roles). Read-only: rows open a detail panel
 * (`?event=`), filters live in the URL, events are cut to the caller's scope by the API
 * (`visibleAuditEvents`) before anything is counted.
 */

import { createColumnHelper } from "@tanstack/react-table";
import {
  CalendarIcon,
  DownloadIcon,
  LockIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useSession } from "@/components/auth/session";
import { PageHeader } from "@/components/blocks/entity-header";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { ResponsiveSheet, SidePanel } from "@/components/blocks/overlays";
import {
  AuditEventDetail,
  AuditFilterBar,
  SavedViewsMenu,
  type AuditEventView,
  type AuditFilterKey,
  type AuditFilters,
  type SavedView,
  type SealState,
} from "@/components/blocks/records";
import { DateRangeField } from "@/components/blocks/settings";
import {
  EmptyState,
  ErrorState,
  NoResultsState,
} from "@/components/blocks/states";
import { SimpleSelect } from "@/components/sections/finance/parts";
import { copyLink } from "@/components/sections/operations/requisition-parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { ModuleBadge, RiskBadge } from "@/components/ui/indicators";
import { PersonAvatar } from "@/components/ui/identity";
import { SearchInput } from "@/components/ui/search-input";
import { Skeleton } from "@/components/ui/skeleton";
import { auditApi, useDb, useQuery } from "@/data/api";
import { now, today } from "@/data/clock";
import {
  AUDIT_ACTION_LABEL,
  AUDIT_GROUP_LABEL,
  AUDIT_RANGE_LABEL,
  auditGroup,
  auditRecordLink,
  auditSpan,
  filterAuditEvents,
  maskIp,
  type AuditGroup,
  type AuditRange,
} from "@/data/selectors/audit";
import type { AuditEvent } from "@/domain/people";
import { ROLE_LABELS } from "@/domain/people";
import { csvFileName, downloadCsv } from "@/lib/csv";
import { errorText, notify } from "@/lib/feedback";
import { formatDate } from "@/lib/format";
import { dayGroupLabel } from "@/lib/records-kit";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  usePanelParam,
  useQueryStates,
} from "@/lib/url-state";
import { cn } from "@/lib/utils";

const formatNumber = (n: number) => n.toLocaleString("en-US");
const RANGES = ["today", "7d", "30d", "month", "custom"] as const;
const list = { ...parseAsArrayOf(parseAsString), default: [] as string[] };
const SPEC = {
  range: { ...parseAsEnum(RANGES), default: "30d" as AuditRange },
  from: { ...parseAsString, default: "" },
  to: { ...parseAsString, default: "" },
  person: list,
  module: list,
  action: list,
  risk: list,
  q: { ...parseAsString, default: "" },
  view: { ...parseAsString, default: "" },
};
const KEYS: AuditFilterKey[] = ["person", "module", "action", "risk"];
const RISK_OPTIONS = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];
const MONEY_ACTIONS = ["approve", "pay", "transfer", "post", "file"];

/** Built-in views; "query" is the URL they apply. */
const BUILT_IN: (SavedView & { query: string })[] = [
  {
    id: "high-week",
    label: "High risk this week",
    builtIn: true,
    query: "range=7d&risk=high",
  },
  {
    id: "money",
    label: "Money moves",
    builtIn: true,
    query: `range=30d&action=${MONEY_ACTIONS.join(",")}`,
  },
  {
    id: "sign-ins",
    label: "Sign-ins & access",
    builtIn: true,
    query: "range=7d&module=security",
  },
];
type StoredView = SavedView & { query: string };
const viewsKey = (userId: string) => `pec:audit-views:${userId}`;
const readViews = (userId: string): StoredView[] => {
  try {
    return JSON.parse(
      localStorage.getItem(viewsKey(userId)) ?? "[]",
    ) as StoredView[];
  } catch {
    return [];
  }
};

const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Kigali",
  });

type Row = AuditEvent & { who: string; role?: string; group: AuditGroup };
const col = createColumnHelper<typeof dataTableFeatures, Row>();

/** ≥1024 px: the detail docks beside the table; below it slides over. */
function useDocked() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(min-width: 1024px)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 1024px)").matches,
    () => true,
  );
}

function Actor({ row, compact }: { row: Row; compact?: boolean }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      {row.actorId === "system" ? (
        <span
          aria-hidden
          className="grid size-7 shrink-0 place-items-center rounded-full bg-sunken text-ink-3"
        >
          <SettingsIcon className="size-3.5" />
        </span>
      ) : (
        <PersonAvatar name={row.who} />
      )}
      <span
        className={cn("min-w-0 text-sm text-ink", !compact && "line-clamp-2")}
      >
        {row.who}
      </span>
    </span>
  );
}

export function AuditLogPage() {
  const router = useRouter();
  const { user } = useSession();
  const db = useDb();
  const data = useQuery(() => auditApi.listAuditEvents(), []);
  const chain = useQuery(() => auditApi.verifyAuditChain(), []);
  const [q, setQ] = useQueryStates(SPEC);
  const [eventId, openEvent, closeEvent] = usePanelParam("event");
  const docked = useDocked();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [checking, setChecking] = useState(false);
  const [mine, setMine] = useState<StoredView[]>([]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is client-only
    if (user) setMine(readViews(user.id));
  }, [user]);

  const d = data.data;
  const nameOf = useMemo(() => {
    const m = new Map(db.users.map((u) => [u.id, u]));
    return (id: string) =>
      id === "system" ? "system" : (m.get(id)?.name ?? "Former user");
  }, [db.users]);
  const t = today();
  const span = auditSpan(q.range, t, q.from || undefined, q.to || undefined);
  const filter = {
    ...span,
    person: q.person,
    module: q.module,
    action: q.action,
    risk: q.risk,
    q: q.q,
  };
  const filterKey = JSON.stringify(filter);
  const rows: Row[] = useMemo(
    () =>
      d
        ? filterAuditEvents(d.events, filter, nameOf).map((e) => {
            const u = db.users.find((x) => x.id === e.actorId);
            return {
              ...e,
              who: nameOf(e.actorId),
              role: u
                ? ROLE_LABELS[u.role]
                : e.actorId === "system"
                  ? "Automated job"
                  : undefined,
              group: auditGroup(e),
            };
          })
        : [],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- filter is derived from q
    [d, db.users, nameOf, filterKey],
  );
  const last30 = useMemo(
    () =>
      d
        ? filterAuditEvents(d.events, {
            ...auditSpan("30d", t),
            person: [],
            module: [],
            action: [],
            risk: [],
            q: "",
          }).length
        : 0,
    [d, t],
  );

  const options = useMemo(() => {
    const evs = d?.events ?? [];
    const people = [...new Set(evs.map((e) => e.actorId))]
      .map((id) => ({ value: id, label: nameOf(id) }))
      .sort((a, b) => a.label.localeCompare(b.label));
    const groups = [...new Set(evs.map(auditGroup))].map((g) => ({
      value: g,
      label: AUDIT_GROUP_LABEL[g],
    }));
    const actions = [...new Set(evs.map((e) => e.action))].map((a) => ({
      value: a,
      label: AUDIT_ACTION_LABEL[a].replace(/^./, (c) => c.toUpperCase()),
    }));
    return {
      person: people,
      module: groups,
      action: actions,
      risk: RISK_OPTIONS,
    };
  }, [d, nameOf]);

  const views: StoredView[] = [...BUILT_IN, ...mine];
  const value: AuditFilters = {
    person: q.person,
    module: q.module,
    action: q.action,
    risk: q.risk,
  };
  const activeCount = KEYS.filter((k) => value[k].length).length;
  const applyQuery = (query: string, id: string) => {
    const p = new URLSearchParams(query);
    setQ({
      range: (p.get("range") as AuditRange) ?? "30d",
      from: p.get("from") ?? "",
      to: p.get("to") ?? "",
      person: p.get("person")?.split(",") ?? [],
      module: p.get("module")?.split(",") ?? [],
      action: p.get("action")?.split(",") ?? [],
      risk: p.get("risk")?.split(",") ?? [],
      q: p.get("q") ?? "",
      view: id,
    });
  };
  const currentQuery = () => {
    const p = new URLSearchParams();
    p.set("range", q.range);
    if (q.range === "custom") {
      p.set("from", q.from);
      p.set("to", q.to);
    }
    for (const k of KEYS) if (q[k].length) p.set(k, q[k].join(","));
    if (q.q) p.set("q", q.q);
    return p.toString();
  };
  const saveViews = (next: StoredView[]) => {
    setMine(next);
    if (user) localStorage.setItem(viewsKey(user.id), JSON.stringify(next));
  };
  const clear = () =>
    setQ({ person: [], module: [], action: [], risk: [], q: "", view: "" });

  const sealOf = (e: AuditEvent): { state: SealState; entry?: number } => {
    if (checking || !chain.data) return { state: "checking" };
    if (chain.data.ok) return { state: "verified" };
    return (e.seq ?? 0) >= chain.data.brokenAt
      ? { state: "broken", entry: chain.data.brokenAt }
      : { state: "verified" };
  };
  const verify = async () => {
    setChecking(true);
    try {
      const r = await auditApi.verifyAuditChain();
      if (r.ok)
        notify.success(`Chain verified · ${formatNumber(r.count)} entries`);
      else notify.error(`Chain check failed at entry ${r.brokenAt}`);
      chain.retry();
    } catch (e) {
      notify.error("Couldn't check the chain.", { description: errorText(e) });
    } finally {
      setChecking(false);
    }
  };
  const exportCsv = () => {
    const label = `${AUDIT_RANGE_LABEL[q.range]}${activeCount || q.q ? ", filtered" : ""}`;
    void notify.promise(
      auditApi
        .exportAuditCsv(
          rows.map((r) => r.id),
          label,
        )
        .then((r) => {
          if (r.emailed) {
            notify.info(`Large export — we'll email it to ${r.to}`);
            return r;
          }
          downloadCsv(
            csvFileName(`audit log ${span.from} to ${span.to}`),
            r.csv,
          );
          return r;
        }),
      {
        loading: "Preparing export…",
        success: (r) =>
          r.emailed
            ? "Export queued"
            : `Exported ${formatNumber(r.count)} events (CSV)`,
        error: (e) => `Export failed — ${errorText(e)}`,
      },
    ).catch(() => undefined);
  };

  const own = d?.scope === "own";
  const title = own ? "My activity" : "Audit log";
  const fromList = rows.find((r) => r.id === eventId);
  const outside =
    !fromList && eventId && d ? d.events.find((e) => e.id === eventId) : undefined;
  const selRow: Row | undefined =
    fromList ??
    (outside
      ? { ...outside, who: nameOf(outside.actorId), group: auditGroup(outside) }
      : undefined);
  const detail = (r: Row): AuditEventView => {
    const sessionStart = r.sessionId
      ? db.sessions?.find((s) => s.id === r.sessionId)?.startedAt
      : undefined;
    return {
      id: r.id,
      risk: r.risk ?? "low",
      title: `${AUDIT_ACTION_LABEL[r.action].replace(/^./, (c) => c.toUpperCase())} · ${r.entityRef}`,
      at: r.at,
      actor: { name: r.who, role: r.role, system: r.actorId === "system" },
      meta: [
        { label: "What", value: r.summary },
        {
          label: "Module",
          value: (
            <ModuleBadge module={r.group} label={AUDIT_GROUP_LABEL[r.group]} />
          ),
        },
        {
          label: "IP",
          value: (
            <span className="font-mono tabular-nums">
              {d?.fullIp ? r.ip : maskIp(r.ip)}
            </span>
          ),
        },
        ...(r.city || r.device
          ? [
              {
                label: "Where",
                value: [r.city && `${r.city}, RW`, r.device]
                  .filter(Boolean)
                  .join(" · "),
              },
            ]
          : []),
        ...(sessionStart
          ? [
              {
                label: "Session",
                value: `Started ${timeOf(sessionStart)} · ${formatDate(sessionStart)}`,
              },
            ]
          : []),
        ...(r.onBehalfOf
          ? [{ label: "On behalf of", value: nameOf(r.onBehalfOf) }]
          : []),
        {
          label: "Entry",
          value: <span className="tabular-nums">#{r.seq ?? "—"}</span>,
        },
      ],
      changes: Object.entries(r.diff ?? {}).map(([field, [before, after]]) => ({
        field: field
          .replace(/([A-Z])/g, " $1")
          .replace(/^./, (c) => c.toUpperCase()),
        before:
          before === undefined || before === null ? undefined : String(before),
        after: after === undefined || after === null ? "—" : String(after),
        unchanged: String(before) === String(after),
      })),
      reason: r.reason,
      affects: r.affects?.map(nameOf),
      seal: { hash: r.hash ?? "", ...sealOf(r) },
    };
  };
  const link = selRow ? auditRecordLink(db, selRow) : undefined;
  const detailBody = selRow ? (
    <AuditEventDetail
      event={detail(selRow)}
      onClose={docked ? closeEvent : undefined}
      onOpenRecord={link ? () => router.push(link.href) : undefined}
      openLabel={link?.label}
      onCopyLink={() => copyLink(`/audit-log?event=${selRow.id}`)}
    />
  ) : null;

  const columns = col.columns([
    col.accessor("at", {
      header: "Time",
      cell: (c) => (
        <span className="text-ink-3 tabular-nums">{timeOf(c.getValue())}</span>
      ),
    }),
    col.accessor("who", {
      header: "Person",
      cell: (c) => <Actor row={c.row.original} />,
    }),
    col.accessor("action", {
      header: "Action",
      cell: (c) => (
        <span className="flex flex-col gap-1">
          <span className="text-ink-2">{AUDIT_ACTION_LABEL[c.getValue()]}</span>
          <span className={selRow && docked ? undefined : "xl:hidden"}>
            <ModuleBadge
              module={c.row.original.group}
              label={AUDIT_GROUP_LABEL[c.row.original.group]}
            />
          </span>
        </span>
      ),
    }),
    col.accessor("entityRef", {
      header: "Record",
      cell: (c) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium text-ink">{c.getValue()}</span>
          <span className="line-clamp-1 text-xs text-ink-4">
            {c.row.original.summary}
          </span>
        </span>
      ),
    }),
    col.accessor("group", {
      header: "Module",
      cell: (c) => (
        <ModuleBadge
          module={c.getValue()}
          label={AUDIT_GROUP_LABEL[c.getValue()]}
        />
      ),
      meta: { hideBelow: selRow && docked ? "2xl" : "xl" },
    }),
    col.accessor("risk", {
      header: "Risk",
      cell: (c) => <RiskBadge level={c.getValue() ?? "low"} />,
    }),
  ]);

  if (data.error && !d)
    return (
      <ErrorState
        size="page"
        title="Couldn't load the audit log"
        description={errorText(data.error)}
        onRetry={data.retry}
      />
    );

  const nowDate = now();
  const groupLabel = (r: Row) => dayGroupLabel(r.at, nowDate);
  const todayCount = rows.filter((r) =>
    groupLabel(r).startsWith("Today"),
  ).length;
  const empty =
    activeCount || q.q ? (
      <NoResultsState what="events" onClear={clear} />
    ) : (
      <EmptyState
        icon={<ShieldCheckIcon />}
        title={
          q.range === "today"
            ? "Nothing happened today yet."
            : "No events in this range."
        }
        description="Every change, approval, payment and sign-in appears here."
      />
    );

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {title}
            <Badge variant="neutral" className="font-sans text-xs font-normal">
              <LockIcon aria-hidden /> Read-only · can&apos;t be edited
            </Badge>
          </span>
        }
        description={
          d
            ? own
              ? `Everything you did in PEC · ${formatNumber(last30)} events in the last 30 days`
              : `${formatNumber(last30)} events in the last 30 days · kept ${d.retentionYears} years${d.scope === "money" ? " · money modules and your own activity" : ""}`
            : "Loading events…"
        }
        actions={
          <div className="flex flex-wrap items-center gap-2 max-md:w-full max-md:[&>*]:flex-1">
            <SimpleSelect
              aria-label="Date range"
              value={q.range}
              onChange={(v) => setQ({ range: v, view: "" })}
              options={RANGES.map((r) => ({
                value: r,
                label: AUDIT_RANGE_LABEL[r],
              }))}
              className="md:w-36"
            />
            {d?.canExport ? (
              <Button
                variant="outline"
                onClick={exportCsv}
                disabled={!rows.length}
                className="max-md:h-11"
              >
                <DownloadIcon /> Export (CSV)
              </Button>
            ) : null}
            {!own ? (
              <SavedViewsMenu
                views={views}
                activeId={q.view || undefined}
                onSelect={(id) => {
                  const v = views.find((x) => x.id === id);
                  if (v) applyQuery(v.query, v.id);
                }}
                onSave={(name) => {
                  const v = {
                    id: `mine-${Date.now().toString(36)}`,
                    label: name,
                    query: currentQuery(),
                  };
                  saveViews([...mine, v]);
                  setQ({ view: v.id });
                  notify.success(`View "${name}" saved`);
                }}
                onDelete={(id) => {
                  saveViews(mine.filter((v) => v.id !== id));
                  if (q.view === id) setQ({ view: "" });
                }}
              />
            ) : null}
            <Button
              variant="outline"
              onClick={verify}
              disabled={checking}
              className="max-md:h-11"
            >
              <ShieldCheckIcon /> {checking ? "Checking…" : "Verify chain"}
            </Button>
          </div>
        }
      />
      {q.range === "custom" ? (
        <div className="flex flex-wrap items-end gap-3 rounded-card border border-line bg-surface p-3 shadow-xs">
          <CalendarIcon aria-hidden className="mb-3 size-4 text-ink-4" />
          <DateRangeField
            from={q.from || undefined}
            to={q.to || undefined}
            onChange={(r) => setQ({ from: r.from ?? "", to: r.to ?? "" })}
            className="w-full max-w-md"
          />
        </div>
      ) : null}
      {chain.data && !chain.data.ok ? (
        <Banner tone="danger">
          Entry #{chain.data.brokenAt} doesn&apos;t match the chain — contact
          the system admin.
        </Banner>
      ) : null}
      {d?.scope === "money" ? (
        <p className="text-sm text-ink-3">
          Showing money modules (finance, approvals, taxes) and your own
          activity.
        </p>
      ) : null}

      {/* Filters: bar from md, search + drawer on phone */}
      <AuditFilterBar
        className="max-md:hidden"
        query={q.q}
        onQueryChange={(v) => setQ({ q: v, view: "" })}
        options={options}
        value={value}
        onChange={(k, next) => setQ({ [k]: next, view: "" })}
        onClear={clear}
      />
      <div className="flex gap-2 md:hidden" role="search">
        <SearchInput
          value={q.q}
          onChange={(e) => setQ({ q: e.target.value, view: "" })}
          aria-label="Search events"
          placeholder="Search a record, e.g. REQ-2026-0066"
          className="flex-1"
        />
        <Button
          variant="outline"
          className="h-11"
          onClick={() => setFiltersOpen(true)}
        >
          <SlidersHorizontalIcon />
          Filters{activeCount ? ` (${activeCount})` : ""}
        </Button>
      </div>
      <ResponsiveSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="Filter events"
        footer={
          <>
            <Button onClick={() => setFiltersOpen(false)}>
              Show {formatNumber(rows.length)} events
            </Button>
            <Button variant="outline" onClick={clear} disabled={!activeCount}>
              Clear filters
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-5">
          {KEYS.map((k) => (
            <fieldset key={k} className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium capitalize text-ink">
                {k}
              </legend>
              <div className="flex flex-wrap gap-2">
                {options[k].map((o) => {
                  const on = value[k].includes(o.value);
                  return (
                    <button
                      key={o.value}
                      type="button"
                      aria-pressed={on}
                      onClick={() =>
                        setQ({
                          [k]: on
                            ? value[k].filter((x) => x !== o.value)
                            : [...value[k], o.value],
                          view: "",
                        })
                      }
                      className={cn(
                        "min-h-11 rounded-full border px-4 text-sm",
                        on
                          ? "border-brand bg-brand-tint font-medium text-brand-ink"
                          : "border-line text-ink-2",
                      )}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>
      </ResponsiveSheet>

      <div
        className={cn(
          "grid items-start gap-4",
          docked && selRow && "lg:grid-cols-[minmax(0,1fr)_22.5rem]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-2">
          {!d ? (
            <AuditSkeleton />
          ) : (
            <>
              <DataTable
                data={rows}
                columns={columns}
                getRowId={(r) => r.id}
                groupBy={groupLabel}
                stickyGroupHeader
                activeRowId={selRow?.id}
                onRowClick={(r) => openEvent(r.id)}
                caption={title}
                pageSize={50}
                empty={empty}
                className="md:[&>div]:max-h-[calc(100dvh-17rem)] md:[&>div]:overflow-y-auto"
                mobileCard={(r) => (
                  <div className="flex items-start gap-3">
                    <span className="w-11 shrink-0 pt-0.5 text-xs text-ink-4 tabular-nums">
                      {timeOf(r.at)}
                    </span>
                    <span className="min-w-0 flex-1 text-sm">
                      <span className="font-medium text-ink">{r.who}</span>{" "}
                      <span className="text-ink-2">
                        {AUDIT_ACTION_LABEL[r.action]}
                      </span>{" "}
                      <span className="text-ink">{r.entityRef}</span>
                      <span className="mt-0.5 line-clamp-1 block text-xs text-ink-4">
                        {r.summary}
                      </span>
                    </span>
                    <RiskBadge level={r.risk ?? "low"} />
                  </div>
                )}
              />
              <p className="px-1 text-xs text-ink-4" aria-live="polite">
                {formatNumber(rows.length)} events ·{" "}
                {AUDIT_RANGE_LABEL[q.range].toLowerCase()}
                {q.range !== "today" && todayCount
                  ? ` · ${todayCount} today`
                  : ""}
              </p>
            </>
          )}
        </div>
        {docked && selRow ? (
          <aside
            aria-label="Event details"
            className="rounded-card border border-line bg-surface p-4 shadow-xs lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto md:p-5"
          >
            {detailBody}
          </aside>
        ) : null}
      </div>
      {!docked ? (
        <SidePanel
          open={!!selRow}
          onOpenChange={(o) => !o && closeEvent()}
          title="Event details"
          fullPageOnMobile
        >
          {detailBody}
        </SidePanel>
      ) : null}
    </div>
  );
}

function AuditSkeleton() {
  return (
    <div
      className="flex flex-col gap-0 overflow-hidden rounded-card border border-line bg-surface"
      aria-busy
    >
      {Array.from({ length: 10 }, (_, i) => (
        <div
          key={i}
          className="flex items-center gap-4 border-b border-divider px-4 py-3"
        >
          <Skeleton className="h-4 w-10" />
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-5 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}
