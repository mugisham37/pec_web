"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  BarChart3Icon,
  CalendarDaysIcon,
  CalendarPlusIcon,
  ClipboardCheckIcon,
  FileSignatureIcon,
  FileWarningIcon,
  PlusIcon,
  ReceiptIcon,
  ScanLineIcon,
  TicketIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCan } from "@/components/auth/session";
import { KpiCard, KpiRow, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { PageHeader } from "@/components/blocks/entity-header";
import { EmptyState, OfflineNote } from "@/components/blocks/states";
import { ChartCard, StackedBarChart } from "@/components/charts";
import { MonthStepper } from "@/components/sections/real-estate/overview";
import {
  OverviewPage,
  PanelBoundary,
} from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { DeltaChip } from "@/components/ui/indicators";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { StockImage } from "@/components/ui/stock-image";
import { eventsApi, useQuery } from "@/data/api";
import type { OverviewGrain } from "@/data/api/events";
import { daysBetween, today } from "@/data/clock";
import { imageFor } from "@/data/media";
import {
  formatCompactRWF,
  formatPercent,
  formatRWF,
  formatSignedRWF,
} from "@/lib/format";
import { useOnline } from "@/hooks/use-online";
import { chartColor } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { useEventActions } from "./event-actions";
import {
  ActionInbox,
  BudgetVsActualList,
  ChannelBreakdown,
  EventStatusBadge,
  eventWhen,
  type InboxItem,
} from "./parts";
import { ReceiptReminderModal } from "./report";

const SPEC = {
  period: {
    ...parseAsEnum(["month", "quarter", "year"] as const),
    default: "month" as OverviewGrain,
  },
  date: { ...parseAsString, default: today().slice(0, 7) },
  chart: {
    ...parseAsEnum(["daily", "weekly"] as const),
    default: "daily" as "daily" | "weekly",
  },
  tab: {
    ...parseAsEnum(["all", "upcoming", "completed"] as const),
    default: "all" as "all" | "upcoming" | "completed",
  },
};
type Overview = Awaited<ReturnType<typeof eventsApi.getEventsOverview>>;
type Row = Overview["rows"][number];
const col = createColumnHelper<typeof dataTableFeatures, Row>();
const ACTION_ICON: Record<
  Overview["actions"][number]["kind"],
  [LucideIcon, InboxItem["tone"]]
> = {
  slow: [TrendingDownIcon, "warning"],
  contract: [FileSignatureIcon, "info"],
  approval: [ClipboardCheckIcon, "brand"],
  receipt: [FileWarningIcon, "danger"],
  close: [ReceiptIcon, "warning"],
};

function RowMenu({ row }: { row: Row }) {
  const [items, modals] = useEventActions(row.event, {
    sold: row.summary.sold,
    refundTotal: row.summary.revenue,
    include: ["open", "report"],
  });
  return (
    <span onClick={(e) => e.stopPropagation()}>
      <ActionMenu items={items} label={`Actions for ${row.event.name}`} />
      {modals}
    </span>
  );
}

/** Profit for completed events, "forecast" (muted label) for upcoming ones. */
function ProfitCell({ row }: { row: Row }) {
  const f = row.money.forecast;
  const v = f.isForecast ? f.profit : row.money.net;
  return (
    <span
      className={cn(
        "tabular-nums",
        v < 0 ? "text-danger" : "text-success",
        !f.isForecast && "font-semibold",
      )}
    >
      {formatSignedRWF(v)}
      {f.isForecast ? (
        <span className="ml-1 text-xs font-normal text-ink-4">forecast</span>
      ) : null}
    </span>
  );
}

/** S19 Events & ticketing overview. Period, month, chart grain and table tab live in the URL. */
export function EventsOverview() {
  const router = useRouter();
  const online = useOnline();
  const [q, setQ] = useQueryStates(SPEC);
  const canSell = useCan("events", "sell", { department: "events" });
  const canCreate = useCan("events", "create", { department: "events" });
  const o = useQuery(
    () => eventsApi.getEventsOverview(q.date, q.period),
    [q.date, q.period],
  );
  const d = o.data;
  const k = d?.kpis;
  const [remind, setRemind] = useState<string>();
  const state = {
    loading: o.loading && !d,
    error: d ? undefined : o.error,
    onRetry: o.retry,
  };

  const sellPct = k && k.available ? k.soldForEvents / k.available : 0;
  const costPct = k && k.budget ? k.cost / k.budget : 0;
  const revDelta =
    k && k.prevRevenue
      ? (k.revenue - k.prevRevenue) / k.prevRevenue
      : undefined;
  const kpis = k ? (
    <KpiRow className="grid-cols-2 xl:grid-cols-5 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
      <KpiCard
        label="Ticket revenue"
        icon={<WalletIcon />}
        value={formatCompactRWF(k.revenue)}
        unit="RWF"
        valueTitle={formatRWF(k.revenue, true)}
        trend={k.revenueTrend.slice(-14)}
        delta={
          revDelta !== undefined ? (
            <DeltaChip value={revDelta} suffix=" vs last period" />
          ) : undefined
        }
        href="/events/list?status=upcoming"
      />
      <KpiCard
        label="Tickets sold"
        icon={<TicketIcon />}
        value={k.tickets.toLocaleString("en-US")}
        sub={
          k.available
            ? `${k.soldForEvents.toLocaleString("en-US")} of ${k.available.toLocaleString("en-US")} for this period's events · ${formatPercent(sellPct)}`
            : "No events this period"
        }
        footer={
          k.available ? (
            <ProgressBar value={sellPct} label="Share of tickets sold" />
          ) : undefined
        }
      />
      <KpiCard
        label="Event costs"
        icon={<ReceiptIcon />}
        value={formatCompactRWF(k.cost)}
        unit="RWF"
        valueTitle={formatRWF(k.cost, true)}
        sub={`Budget ${formatCompactRWF(k.budget)} · ${formatPercent(costPct)} used`}
        footer={
          <ProgressBar
            value={costPct}
            autoTone
            label="Share of event budget spent"
          />
        }
      />
      <KpiCard
        label="Net profit"
        icon={k.net >= 0 ? <TrendingUpIcon /> : <TrendingDownIcon />}
        tone={k.net < 0 ? "danger" : undefined}
        value={formatCompactRWF(k.net)}
        unit="RWF"
        valueTitle={formatRWF(k.net, true)}
        sub="Income minus costs, this period's events"
      />
      {k.lastEvent ? (
        <KpiCard
          label="Check-ins (last event)"
          icon={<ScanLineIcon />}
          value={formatPercent(k.lastEvent.rate)}
          href={`/events/${k.lastEvent.event.slug}/attendees`}
          sub={`${k.lastEvent.event.name} · ${k.lastEvent.checkedIn.toLocaleString("en-US")} of ${k.lastEvent.sold.toLocaleString("en-US")} sold`}
          delta={
            <Chip tone={k.lastEvent.rate >= 0.85 ? "success" : "warning"}>
              {k.lastEvent.rate >= 0.85 ? "Great turnout" : "Low turnout"}
            </Chip>
          }
        />
      ) : (
        <KpiCard
          label="Check-ins (last event)"
          icon={<ScanLineIcon />}
          value="–"
          sub="No past events yet"
        />
      )}
    </KpiRow>
  ) : (
    <KpiRow className="grid-cols-2 xl:grid-cols-5">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-[132px] rounded-card" />
      ))}
    </KpiRow>
  );

  // Weekly buckets from the daily series.
  const series = (() => {
    const s = d?.series ?? [];
    if (q.chart === "daily" || q.period !== "month") return s;
    const out: typeof s = [];
    for (let i = 0; i < s.length; i += 7)
      out.push(
        s.slice(i, i + 7).reduce(
          (a, x) => ({
            ...a,
            vip: a.vip + x.vip,
            regular: a.regular + x.regular,
            early: a.early + x.early,
            total: a.total + x.total,
            amount: a.amount + x.amount,
          }),
          { ...s[i]!, vip: 0, regular: 0, early: 0, total: 0, amount: 0 },
        ),
      );
    return out;
  })();
  const pace =
    d && series.length
      ? Math.round(
          ((d.kpis.available - d.kpis.soldForEvents) /
            Math.max(1, daysBetween(today(), d.to) || 1)) *
            (q.chart === "weekly" ? 7 : 1),
        )
      : 0;
  const chartData = series.map((x) => ({
    day: new Date(`${x.date}T12:00:00Z`).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }),
    VIP: x.vip,
    Regular: x.regular,
    "Early bird": x.early,
    ...(pace > 0 && { "Target pace": pace }),
  }));
  const bestDay = series.reduce<(typeof series)[number] | undefined>(
    (b, x) => (!b || x.total > b.total ? x : b),
    undefined,
  );

  const rows = (d?.rows ?? []).filter((r) =>
    q.tab === "all"
      ? true
      : q.tab === "upcoming"
        ? r.event.startsAt >= `${today()}`
        : r.event.startsAt < `${today()}`,
  );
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
              {eventWhen(c.row.original.event.startsAt)}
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
    col.accessor((r) => r.summary.sold, {
      id: "sold",
      header: "Tickets sold / capacity",
      cell: (c) => (
        <span className="flex min-w-36 items-center gap-2 tabular-nums">
          <span className="w-20 text-right">
            {c.getValue().toLocaleString("en-US")} /{" "}
            {c.row.original.summary.capacity.toLocaleString("en-US")}
          </span>
          <ProgressBar
            value={c.row.original.summary.sellThrough}
            className="w-16"
            label="Sold"
          />
        </span>
      ),
    }),
    col.accessor((r) => r.money.totalIncome, {
      id: "revenue",
      header: "Income",
      cell: (c) => formatRWF(c.getValue()),
      meta: { numeric: true },
    }),
    col.accessor((r) => r.summary.budget, {
      id: "budget",
      header: "Budget",
      cell: (c) => formatRWF(c.getValue()),
      meta: { numeric: true, hideBelow: "lg" },
    }),
    col.accessor((r) => r.summary.cost, {
      id: "cost",
      header: "Actual cost",
      cell: (c) => (
        <span
          className={cn(
            c.getValue() > c.row.original.summary.budget && "text-danger",
          )}
        >
          {formatRWF(c.getValue())}
        </span>
      ),
      meta: { numeric: true, hideBelow: "lg" },
    }),
    col.accessor((r) => r.money.forecast.profit, {
      id: "profit",
      header: "Profit / forecast",
      cell: (c) => <ProfitCell row={c.row.original} />,
      meta: { numeric: true },
    }),
    col.accessor((r) => r.event.status, {
      id: "status",
      header: "Status",
      cell: (c) => (
        <EventStatusBadge status={c.getValue()} alert={c.row.original.alert} />
      ),
    }),
    col.display({
      id: "action",
      header: "Action",
      cell: (c) => {
        const r = c.row.original;
        const link = r.missingReceipts
          ? {
              href: `/events/${r.event.slug}/report`,
              label: `${r.missingReceipts} receipt${r.missingReceipts === 1 ? "" : "s"} missing`,
              warn: true,
            }
          : r.alert?.kind === "slow-sales"
            ? { href: `/events/${r.event.slug}/sales`, label: "Boost sales" }
            : r.event.status === "completed" || r.event.status === "closed"
              ? { href: `/events/${r.event.slug}/report`, label: "Report" }
              : { href: `/events/${r.event.slug}`, label: "Open" };
        return (
          <Link
            href={link.href}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "text-[13px] font-medium whitespace-nowrap hover:underline",
              link.warn ? "text-warning" : "text-brand-ink",
            )}
          >
            {link.label} →
          </Link>
        );
      },
    }),
    col.display({
      id: "menu",
      header: "",
      cell: (c) => <RowMenu row={c.row.original} />,
      meta: { className: "w-10" },
    }),
  ]);

  const inbox: InboxItem[] = (d?.actions ?? []).map((a) => {
    const [Icon, tone] = ACTION_ICON[a.kind];
    return {
      id: a.id,
      icon: <Icon />,
      tone,
      text: a.text,
      actionLabel: a.verb,
      ...(a.kind === "receipt" && a.billId
        ? { onAction: () => setRemind(a.billId) }
        : { href: a.href }),
    };
  });
  const upcoming = d?.upcoming ?? [];
  const noEvents = d && !d.rows.length && !upcoming.length;

  return (
    <>
      <OverviewPage
        header={
          <PageHeader
            title="Events & Ticketing"
            description={
              d
                ? `${upcoming.length} upcoming event${upcoming.length === 1 ? "" : "s"} · ${k!.tickets.toLocaleString("en-US")} tickets sold · ${d.label}`
                : "Loading…"
            }
            actions={
              <>
                <SegmentedControl
                  aria-label="Period"
                  size="sm"
                  value={q.period}
                  onChange={(period) => setQ({ period })}
                  segments={[
                    { value: "month", label: "Month" },
                    { value: "quarter", label: "Quarter" },
                    { value: "year", label: "Year" },
                  ]}
                />
                <MonthStepper
                  value={q.date}
                  max={`${Number(today().slice(0, 4)) + 1}-12`}
                  onChange={(date) => setQ({ date })}
                />
                {d ? (
                  <ExportMenu
                    title={`Events ${d.label}`}
                    module="events"
                    noun="events"
                    rows={d.rows}
                    columns={[
                      { header: "Event", value: (r) => r.event.name },
                      {
                        header: "Date",
                        value: (r) => r.event.startsAt.slice(0, 10),
                      },
                      { header: "Venue", value: (r) => r.event.venue },
                      { header: "Sold", value: (r) => r.summary.sold },
                      { header: "Capacity", value: (r) => r.summary.capacity },
                      { header: "Income", value: (r) => r.money.totalIncome },
                      { header: "Budget", value: (r) => r.summary.budget },
                      { header: "Actual cost", value: (r) => r.summary.cost },
                      {
                        header: "Profit",
                        value: (r) =>
                          r.money.forecast.isForecast
                            ? r.money.forecast.profit
                            : r.money.net,
                      },
                      { header: "Status", value: (r) => r.event.status },
                    ]}
                  />
                ) : null}
                {canSell ? (
                  <Button asChild disabled={!online} className="max-md:hidden">
                    <Link href="/events/sell">
                      <TicketIcon /> Sell ticket
                    </Link>
                  </Button>
                ) : null}
              </>
            }
          />
        }
        kpis={o.error && !d ? undefined : kpis}
      >
        {!online ? (
          <OverviewPage.Item span={12}>
            <OfflineNote>
              Figures shown are from your last visit; selling and export need a
              connection.
            </OfflineNote>
          </OverviewPage.Item>
        ) : null}
        {noEvents ? (
          <OverviewPage.Item span={12}>
            <Panel>
              <EmptyState
                icon={<CalendarPlusIcon />}
                title={`No events in ${d.label}`}
                description="Create an event to start selling tickets."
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
            </Panel>
          </OverviewPage.Item>
        ) : null}
        <OverviewPage.Item span={7}>
          <ChartCard
            title="Ticket sales"
            description={
              bestDay && bestDay.total
                ? `Best ${q.chart === "weekly" ? "week" : "day"}: ${new Date(`${bestDay.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })} · ${bestDay.total} tickets · ${formatRWF(bestDay.amount, true)}`
                : "Tickets sold per day by category"
            }
            summary={
              d ? `${k!.tickets} tickets sold in ${d.label}.` : undefined
            }
            action={
              <span className="flex items-center gap-3">
                {q.period === "month" ? (
                  <SegmentedControl
                    aria-label="Chart grain"
                    size="sm"
                    value={q.chart}
                    onChange={(chart) => setQ({ chart })}
                    segments={[
                      { value: "daily", label: "Daily" },
                      { value: "weekly", label: "Weekly" },
                    ]}
                  />
                ) : null}
                <Link
                  href="/events/list"
                  className="text-[13px] font-medium whitespace-nowrap text-brand-ink hover:underline max-sm:hidden"
                >
                  Sales report →
                </Link>
              </span>
            }
            className="h-full"
          >
            <PanelBoundary {...state} skeleton={<Skeleton className="h-64" />}>
              <div className="overflow-x-auto">
                <div className="min-w-[520px]">
                  <StackedBarChart
                    data={chartData}
                    xKey="day"
                    height={260}
                    series={[
                      { key: "VIP", label: "VIP", color: chartColor.navy },
                      {
                        key: "Regular",
                        label: "Regular",
                        color: chartColor.brand,
                      },
                      {
                        key: "Early bird",
                        label: "Early bird",
                        color: chartColor.sand,
                      },
                      ...(pace > 0
                        ? [
                            {
                              key: "Target pace",
                              label: `Target pace (${pace}/${q.chart === "weekly" ? "week" : "day"})`,
                              color: chartColor.axis,
                              type: "line" as const,
                            },
                          ]
                        : []),
                    ]}
                  />
                </div>
              </div>
            </PanelBoundary>
          </ChartCard>
        </OverviewPage.Item>
        <OverviewPage.Item span={5}>
          <Panel
            title="Upcoming events"
            icon={<CalendarDaysIcon />}
            className="h-full"
            action={
              <Link
                href="/events/list?view=calendar"
                className="text-[13px] font-medium text-brand-ink hover:underline"
              >
                Open calendar →
              </Link>
            }
          >
            <PanelBoundary
              {...state}
              isEmpty={!upcoming.length}
              empty={
                <p className="py-4 text-sm text-ink-4">
                  Nothing scheduled. Create the next event.
                </p>
              }
            >
              <ul className="divide-y divide-divider">
                {upcoming.map((u) => {
                  const days = daysBetween(
                    today(),
                    u.event.startsAt.slice(0, 10),
                  );
                  const date = new Date(u.event.startsAt);
                  return (
                    <li key={u.event.id}>
                      <Link
                        href={`/events/${u.event.slug}`}
                        className="-mx-2 grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-3 rounded-control px-2 py-2.5 hover:bg-subtle"
                      >
                        <span className="flex flex-col items-center rounded-control border border-line py-1 leading-none">
                          <span className="text-[10px] font-semibold text-ink-4 uppercase">
                            {date.toLocaleDateString("en-GB", {
                              weekday: "short",
                              timeZone: "Africa/Kigali",
                            })}
                          </span>
                          <span className="text-lg font-semibold tabular-nums">
                            {date.toLocaleDateString("en-GB", {
                              day: "numeric",
                              timeZone: "Africa/Kigali",
                            })}
                          </span>
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium">
                            {u.event.name}
                          </span>
                          <span className="block truncate text-xs text-ink-4">
                            {u.event.venue} ·{" "}
                            {eventWhen(u.event.startsAt).split(" · ")[1]}
                          </span>
                          {u.event.status === "planning" ? (
                            <span className="mt-1 block text-xs text-ink-4">
                              0 / {u.summary.capacity.toLocaleString("en-US")} ·
                              not on sale
                            </span>
                          ) : (
                            <span className="mt-1 flex items-center gap-2 text-xs text-ink-3 tabular-nums">
                              <ProgressBar
                                value={u.summary.sellThrough}
                                className="w-24"
                                tone={
                                  u.alert?.kind === "slow-sales"
                                    ? "warning"
                                    : "brand"
                                }
                                label={`${u.event.name} sold`}
                              />
                              {u.summary.sold} / {u.summary.capacity} (
                              {formatPercent(u.summary.sellThrough)})
                            </span>
                          )}
                        </span>
                        <span className="flex flex-col items-end gap-1">
                          <EventStatusBadge
                            status={u.event.status}
                            alert={u.alert}
                            className="justify-end"
                          />
                          <span className="text-xs text-ink-4 tabular-nums">
                            {days <= 0
                              ? "Today"
                              : `${days} day${days === 1 ? "" : "s"}`}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </PanelBoundary>
          </Panel>
        </OverviewPage.Item>
        <OverviewPage.Item span={12}>
          <Panel
            title={`Events in ${d?.label ?? "this period"}`}
            icon={<CalendarDaysIcon />}
            action={
              <Link
                href="/events/list"
                className="text-[13px] font-medium text-brand-ink hover:underline"
              >
                View all →
              </Link>
            }
          >
            <div className="mb-3">
              <SegmentedControl
                aria-label="Events shown"
                size="sm"
                value={q.tab}
                onChange={(tab) => setQ({ tab })}
                segments={[
                  { value: "all", label: `All ${d?.rows.length ?? ""}` },
                  {
                    value: "upcoming",
                    label: `Upcoming ${d?.rows.filter((r) => r.event.startsAt >= today()).length ?? ""}`,
                  },
                  {
                    value: "completed",
                    label: `Completed ${d?.rows.filter((r) => r.event.startsAt < today()).length ?? ""}`,
                  },
                ]}
              />
            </div>
            <DataTable
              data={rows}
              columns={columns}
              getRowId={(r) => r.event.id}
              loading={state.loading}
              skeletonRows={5}
              onRowClick={(r) => router.push(`/events/${r.event.slug}`)}
              caption="Events in this period"
              className="shadow-none"
              empty={
                state.error
                  ? "Couldn't load events. Try again."
                  : "No events in this period."
              }
              mobileCard={(r) => (
                <div className="flex gap-3">
                  <span className="w-14 shrink-0 overflow-hidden rounded-[8px]">
                    <StockImage
                      src={imageFor("events", r.event.id)}
                      alt=""
                      ratio="1/1"
                      sizes="56px"
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span className="truncate font-medium">
                        {r.event.name}
                      </span>
                      <EventStatusBadge
                        status={r.event.status}
                        alert={r.alert}
                      />
                    </div>
                    <p className="truncate text-xs text-ink-4">
                      {eventWhen(r.event.startsAt)} · {r.event.venue}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="flex items-center gap-2 tabular-nums">
                        <ProgressBar
                          value={r.summary.sellThrough}
                          className="w-16"
                          label="Sold"
                        />
                        {r.summary.sold}/{r.summary.capacity}
                      </span>
                      <ProfitCell row={r} />
                    </div>
                  </div>
                </div>
              )}
            />
          </Panel>
        </OverviewPage.Item>
        <OverviewPage.Item span={4}>
          <Panel
            title={`Budget vs actual (${d?.label ?? ""})`}
            icon={<BarChart3Icon />}
            className="h-full"
          >
            <PanelBoundary
              {...state}
              isEmpty={!d?.budgetLines.length}
              empty={
                <p className="py-4 text-sm text-ink-4">
                  No event budgets in this period.
                </p>
              }
            >
              <BudgetVsActualList
                lines={d?.budgetLines ?? []}
                footer={
                  k
                    ? `Total: ${formatCompactRWF(k.budget)} budget · ${formatCompactRWF(k.cost)} spent`
                    : undefined
                }
              />
            </PanelBoundary>
          </Panel>
        </OverviewPage.Item>
        <OverviewPage.Item span={4}>
          <Panel
            title="Needs your action"
            icon={<ClipboardCheckIcon />}
            className="h-full"
          >
            <PanelBoundary {...state}>
              <ActionInbox items={inbox} />
            </PanelBoundary>
          </Panel>
        </OverviewPage.Item>
        <OverviewPage.Item span={4}>
          <Panel
            title="Sales by channel"
            icon={<WalletIcon />}
            className="h-full"
          >
            <PanelBoundary {...state}>
              <ChannelBreakdown
                rows={d?.channels ?? []}
                footnote="Imported sales are tagged by source."
              />
            </PanelBoundary>
          </Panel>
        </OverviewPage.Item>
      </OverviewPage>
      {canSell ? (
        <Button
          asChild
          size="lg"
          className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-30 rounded-full shadow-raised md:hidden"
        >
          <Link href="/events/sell">
            <TicketIcon /> Sell ticket
          </Link>
        </Button>
      ) : null}
      {remind ? (
        <ReceiptReminderModal
          billId={remind}
          onClose={() => setRemind(undefined)}
        />
      ) : null}
    </>
  );
}
