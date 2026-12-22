"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  CalendarDaysIcon,
  ChevronRightIcon,
  LayoutGridIcon,
  ListIcon,
  PlusIcon,
  TicketIcon,
  TrendingDownIcon,
  UploadIcon,
  WalletIcon,
  CalendarCheck2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { useCan } from "@/components/auth/session";
import { CardGrid } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { MonthCalendar } from "@/components/blocks/schedule";
import { EmptyState, NoResultsState } from "@/components/blocks/states";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { Button } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { StockImage } from "@/components/ui/stock-image";
import { eventsApi, useQuery } from "@/data/api";
import type { EventRow } from "@/data/api/events";
import { now, today } from "@/data/clock";
import { imageFor } from "@/data/media";
import { EVENT_TYPE_LABEL } from "@/data/selectors";
import { formatCompactRWF, formatRWF, formatSignedRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { EventCard, EventCardSkeleton } from "./event-card";
import { categoryColor, EventStatusBadge, eventWhen } from "./parts";

const STATUSES = [
  "all",
  "upcoming",
  "planning",
  "completed",
  "postponed",
  "cancelled",
] as const;
type Tab = (typeof STATUSES)[number];
const VIEWS = ["grid", "list", "calendar"] as const;
type View = (typeof VIEWS)[number];
const SORTS = ["date_asc", "date_desc", "name", "sold"] as const;
const SPEC = {
  status: { ...parseAsEnum(STATUSES), default: "upcoming" as Tab },
  view: { ...parseAsEnum<View | "">(["", ...VIEWS]), default: "" as View | "" },
  q: { ...parseAsString, default: "" },
  venue: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  type: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  alert: { ...parseAsString, default: "" },
  sort: {
    ...parseAsEnum(SORTS),
    default: "date_asc" as (typeof SORTS)[number],
  },
  month: { ...parseAsString, default: today().slice(0, 7) },
};
const VIEW_KEY = "pec:events:view";
const col = createColumnHelper<typeof dataTableFeatures, EventRow>();

const inTab = (r: EventRow, tab: Tab) => {
  const s = r.event.status;
  if (tab === "all") return true;
  if (tab === "upcoming")
    return (
      (s === "on-sale" || s === "postponed") &&
      r.event.endsAt >= now().toISOString()
    );
  if (tab === "completed") return s === "completed" || s === "closed";
  return s === tab;
};

/** S20 all events: summary strip, status tabs, filters and grid / list / calendar views. */
export function EventsList() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const canCreate = useCan("events", "create", { department: "events" });
  const list = useQuery(() => eventsApi.listEvents(), []);
  const all = useMemo(() => list.data ?? [], [list.data]);
  // View persists on this device when the URL doesn't say.
  useEffect(() => {
    if (q.view) localStorage.setItem(VIEW_KEY, q.view);
    else {
      const saved = localStorage.getItem(VIEW_KEY) as View | null;
      if (saved && VIEWS.includes(saved) && saved !== "grid")
        setQ({ view: saved }, "replace");
    }
  }, [q.view, setQ]);
  const view: View = q.view || "grid";

  const upcoming = all.filter((r) => inTab(r, "upcoming"));
  const below = all.filter((r) => r.alert?.kind === "slow-sales");
  const rows = useMemo(() => {
    const n = q.q.trim().toLowerCase();
    const out = all.filter(
      (r) =>
        inTab(r, q.status) &&
        (!n || `${r.event.name} ${r.event.venue}`.toLowerCase().includes(n)) &&
        (!q.venue.length || q.venue.includes(r.event.venue)) &&
        (!q.type.length || q.type.includes(r.event.type)) &&
        (q.alert !== "below_target" || r.alert?.kind === "slow-sales"),
    );
    const by = {
      date_asc: (a: EventRow, b: EventRow) =>
        a.event.startsAt.localeCompare(b.event.startsAt),
      date_desc: (a: EventRow, b: EventRow) =>
        b.event.startsAt.localeCompare(a.event.startsAt),
      name: (a: EventRow, b: EventRow) =>
        a.event.name.localeCompare(b.event.name),
      sold: (a: EventRow, b: EventRow) =>
        b.summary.sellThrough - a.summary.sellThrough,
    }[q.sort];
    return [...out].sort(by);
  }, [all, q]);
  const filtered = Boolean(q.q || q.venue.length || q.type.length || q.alert);
  const count = (t: Tab) => all.filter((r) => inTab(r, t)).length;
  const year = today().slice(0, 4);

  const columns = col.columns([
    col.accessor((r) => r.event.name, {
      id: "event",
      header: "Event",
      cell: (c) => (
        <span className="flex min-w-0 items-center gap-3">
          <span className="w-10 shrink-0 overflow-hidden rounded-[6px]">
            <StockImage
              src={imageFor("events", c.row.original.event.id)}
              alt=""
              ratio="1/1"
              sizes="40px"
            />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-medium">{c.getValue()}</span>
            <span className="block truncate text-xs text-ink-4">
              {eventWhen(c.row.original.event.startsAt, true)}
            </span>
          </span>
        </span>
      ),
    }),
    col.accessor((r) => r.event.venue, {
      id: "venue",
      header: "Venue",
      meta: { hideBelow: "xl" },
    }),
    col.accessor((r) => r.event.type, {
      id: "type",
      header: "Type",
      cell: (c) => EVENT_TYPE_LABEL[c.getValue()],
      meta: { hideBelow: "lg" },
    }),
    col.accessor((r) => r.summary.sellThrough, {
      id: "sold",
      header: "Sold",
      cell: (c) => (
        <span className="flex items-center gap-2 tabular-nums">
          <ProgressBar value={c.getValue()} className="w-16" label="Sold" />
          {c.row.original.summary.sold}/{c.row.original.summary.capacity}
        </span>
      ),
    }),
    col.accessor((r) => r.summary.revenue, {
      id: "revenue",
      header: "Ticket revenue",
      cell: (c) => formatRWF(c.getValue()),
      meta: { numeric: true, hideBelow: "md" },
    }),
    col.accessor((r) => r.summary.profit, {
      id: "profit",
      header: "Profit so far",
      cell: (c) => (
        <span className={cn(c.getValue() < 0 ? "text-danger" : "text-success")}>
          {formatSignedRWF(c.getValue())}
        </span>
      ),
      meta: { numeric: true, hideBelow: "lg" },
    }),
    col.accessor((r) => r.event.status, {
      id: "status",
      header: "Status",
      cell: (c) => (
        <EventStatusBadge status={c.getValue()} alert={c.row.original.alert} />
      ),
    }),
  ]);

  const tile = (props: {
    icon: React.ReactNode;
    label: string;
    value: React.ReactNode;
    onClick: () => void;
    tone?: "warning";
  }) => (
    <button
      type="button"
      onClick={props.onClick}
      className={cn(
        "group flex items-center gap-3 rounded-card border bg-surface p-3 text-left shadow-xs transition-shadow hover:shadow-raised md:p-4",
        props.tone === "warning"
          ? "border-warning/30 bg-warning-soft"
          : "border-line",
      )}
    >
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-control max-sm:hidden [&_svg]:size-5",
          props.tone === "warning"
            ? "bg-warning-tint text-warning"
            : "bg-brand-tint text-brand-ink",
        )}
      >
        {props.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 block text-[13px] text-ink-3">
          {props.label}
        </span>
        <span className="block text-base font-semibold tabular-nums sm:truncate sm:text-lg md:text-xl">
          {props.value}
        </span>
      </span>
      <ChevronRightIcon className="size-4 text-ink-5 transition-transform group-hover:translate-x-0.5 max-sm:hidden" />
    </button>
  );
  const upSold = upcoming.reduce((n, r) => n + r.summary.sold, 0);
  const upCap = upcoming.reduce((n, r) => n + r.summary.capacity, 0);

  const monthDate = new Date(`${q.month}-15T12:00:00Z`);
  return (
    <ListPage
      title="Events"
      count={list.data ? all.length : undefined}
      description={
        list.data
          ? `${upcoming.length} upcoming · ${count("planning")} in planning · ${all.filter((r) => (r.event.status === "completed" || r.event.status === "closed") && r.event.startsAt.startsWith(year)).length} completed this year`
          : "Loading…"
      }
      actions={
        <>
          {canCreate ? (
            <Button asChild variant="outline" className="max-md:hidden">
              <Link href="/events/import">
                <UploadIcon /> Import sales
              </Link>
            </Button>
          ) : null}
          <ExportMenu
            title="Events"
            module="events"
            noun="events"
            rows={rows}
            columns={[
              { header: "Event", value: (r) => r.event.name },
              { header: "Date", value: (r) => r.event.startsAt.slice(0, 16) },
              { header: "Venue", value: (r) => r.event.venue },
              { header: "Type", value: (r) => EVENT_TYPE_LABEL[r.event.type] },
              { header: "Status", value: (r) => r.event.status },
              { header: "Sold", value: (r) => r.summary.sold },
              { header: "Capacity", value: (r) => r.summary.capacity },
              { header: "Ticket revenue", value: (r) => r.summary.revenue },
              { header: "Budget", value: (r) => r.summary.budget },
              { header: "Spent", value: (r) => r.summary.cost },
            ]}
          />
          {canCreate ? (
            <Button asChild>
              <Link href="/events/new">
                <PlusIcon /> New event
              </Link>
            </Button>
          ) : null}
        </>
      }
      kpis={
        list.data ? (
          <div className="grid grid-cols-2 gap-3 md:gap-4 xl:grid-cols-4">
            {tile({
              icon: <TicketIcon />,
              label: "On sale",
              value: all.filter(
                (r) =>
                  r.event.status === "on-sale" &&
                  r.event.endsAt >= now().toISOString(),
              ).length,
              onClick: () => setQ({ status: "upcoming", alert: null }),
            })}
            {tile({
              icon: <CalendarCheck2Icon />,
              label: "Tickets sold (upcoming)",
              value: `${upSold.toLocaleString("en-US")} / ${upCap.toLocaleString("en-US")}`,
              onClick: () => setQ({ status: "upcoming", sort: "sold" }),
            })}
            {tile({
              icon: <WalletIcon />,
              label: "Revenue (upcoming)",
              value: `${formatCompactRWF(upcoming.reduce((n, r) => n + r.summary.revenue, 0))} RWF`,
              onClick: () => setQ({ status: "upcoming" }),
            })}
            {tile({
              icon: <TrendingDownIcon />,
              label: "Below sales target",
              value: below.length,
              tone: below.length ? "warning" : undefined,
              onClick: () => setQ({ status: "all", alert: "below_target" }),
            })}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[76px] rounded-card" />
            ))}
          </div>
        )
      }
      toolbar={
        <ListToolbar
          chips={{
            label: "Status",
            value: q.status,
            onChange: (status) => setQ({ status }),
            options: STATUSES.map((s) => ({
              value: s,
              label: s === "all" ? "All" : s[0]!.toUpperCase() + s.slice(1),
              count: list.data ? count(s) : undefined,
            })),
          }}
          search={{
            value: q.q,
            onChange: (v) => setQ({ q: v }),
            placeholder: "Event or venue",
          }}
          filters={[
            {
              key: "venue",
              label: "Venue",
              value: q.venue,
              onChange: (venue) => setQ({ venue }),
              options: [...new Set(all.map((r) => r.event.venue))]
                .sort()
                .map((v) => ({ value: v, label: v })),
            },
            {
              key: "type",
              label: "Type",
              value: q.type,
              onChange: (type) => setQ({ type }),
              options: Object.entries(EVENT_TYPE_LABEL).map(
                ([value, label]) => ({ value, label }),
              ),
            },
            ...(q.alert
              ? [
                  {
                    key: "alert",
                    label: "Alert",
                    value: [q.alert],
                    onChange: (v: string[]) => setQ({ alert: v[0] ?? null }),
                    options: [
                      { value: "below_target", label: "Below sales target" },
                    ],
                  },
                ]
              : []),
          ]}
          sort={{
            value: q.sort,
            onChange: (sort) => setQ({ sort }),
            options: [
              { value: "date_asc", label: "Date ↑" },
              { value: "date_desc", label: "Date ↓" },
              { value: "name", label: "Name" },
              { value: "sold", label: "% sold" },
            ],
          }}
          view={{
            value: view,
            onChange: (v) => setQ({ view: v }),
            options: [
              {
                value: "grid",
                label: (
                  <>
                    <LayoutGridIcon className="size-3.5" /> Grid
                  </>
                ),
              },
              {
                value: "list",
                label: (
                  <>
                    <ListIcon className="size-3.5" /> List
                  </>
                ),
              },
              {
                value: "calendar",
                label: (
                  <>
                    <CalendarDaysIcon className="size-3.5" /> Calendar
                  </>
                ),
              },
            ],
          }}
          resultCount={list.data ? rows.length : undefined}
          noun="events"
        />
      }
      error={list.error && !list.data ? list.error : undefined}
      onRetry={list.retry}
    >
      {list.loading && !list.data ? (
        <CardGrid min={300}>
          {Array.from({ length: 6 }, (_, i) => (
            <EventCardSkeleton key={i} />
          ))}
        </CardGrid>
      ) : !all.length ? (
        <EmptyState
          icon={<CalendarDaysIcon />}
          title="No events yet"
          description="Create your first event to sell tickets and track costs."
          action={
            canCreate ? (
              <Button asChild>
                <Link href="/events/new">
                  <PlusIcon /> New event
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : !rows.length && view !== "calendar" ? (
        <NoResultsState
          icon={<CalendarDaysIcon />}
          what="events"
          onClear={
            filtered || q.status !== "all"
              ? () =>
                  setQ({
                    q: null,
                    venue: null,
                    type: null,
                    alert: null,
                    status: "all",
                  })
              : undefined
          }
        />
      ) : view === "grid" ? (
        <CardGrid min={300}>
          {rows.map((r) => (
            <EventCard key={r.event.id} row={r} />
          ))}
        </CardGrid>
      ) : view === "list" ? (
        <DataTable
          data={rows}
          columns={columns}
          getRowId={(r) => r.event.id}
          onRowClick={(r) => router.push(`/events/${r.event.slug}`)}
          caption="Events"
          mobileCard={(r) => (
            <div className="flex items-center gap-3">
              <span className="flex w-11 shrink-0 flex-col items-center rounded-control border border-line py-1 leading-none">
                <span className="text-[10px] font-semibold text-ink-4 uppercase">
                  {new Date(r.event.startsAt).toLocaleDateString("en-GB", {
                    month: "short",
                    timeZone: "Africa/Kigali",
                  })}
                </span>
                <span className="text-lg font-semibold">
                  {new Date(r.event.startsAt).toLocaleDateString("en-GB", {
                    day: "numeric",
                    timeZone: "Africa/Kigali",
                  })}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">
                  {r.event.name}
                </span>
                <span className="block truncate text-xs text-ink-4">
                  {r.event.venue}
                </span>
              </span>
              <span className="text-xs tabular-nums">
                {r.summary.sold}/{r.summary.capacity}
              </span>
            </div>
          )}
        />
      ) : (
        <>
          <div className="max-md:hidden">
            <MonthCalendar
              month={monthDate}
              onMonthChange={(m) =>
                setQ({ month: m.toISOString().slice(0, 7) })
              }
              today={now()}
              events={rows.map((r, i) => ({
                id: r.event.slug,
                date: new Date(r.event.startsAt),
                title: r.event.name,
                color: categoryColor(i),
              }))}
              onEventClick={(e) => router.push(`/events/${e.id}`)}
            />
          </div>
          {/* Phones: agenda list instead of a month grid. */}
          <ul className="divide-y divide-divider rounded-card border border-line bg-surface md:hidden">
            {rows
              .filter((r) => r.event.startsAt >= now().toISOString())
              .map((r) => (
                <li key={r.event.id}>
                  <Link
                    href={`/events/${r.event.slug}`}
                    className="flex items-center gap-3 p-3"
                  >
                    <span className="w-24 shrink-0 text-xs font-medium text-ink-3">
                      {eventWhen(r.event.startsAt)}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {r.event.name}
                    </span>
                    <ChevronRightIcon className="size-4 text-ink-5" />
                  </Link>
                </li>
              ))}
          </ul>
        </>
      )}
    </ListPage>
  );
}
