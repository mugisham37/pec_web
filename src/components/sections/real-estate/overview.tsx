"use client";

import {
  AlarmClockIcon,
  Building2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  HandCoinsIcon,
  PieChartIcon,
  PlusIcon,
  PrinterIcon,
  TrendingUpIcon,
  WalletIcon,
  WrenchIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCan } from "@/components/auth/session";
import { KpiCard, KpiRow, ListCard, Panel } from "@/components/blocks/cards";
import { PageHeader } from "@/components/blocks/entity-header";
import { EmptyState } from "@/components/blocks/states";
import { BarLineChart, ChartCard } from "@/components/charts";
import {
  OverviewPage,
  PanelBoundary,
} from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { DeltaChip } from "@/components/ui/indicators";
import { ProgressBar } from "@/components/ui/progress-bar";
import { DateTile } from "@/components/ui/rows";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { StockImage } from "@/components/ui/stock-image";
import { realEstateApi, useQuery } from "@/data/api";
import { at, daysBetween, today } from "@/data/clock";
import { imageFor } from "@/data/media";
import { monthName } from "@/data/selectors";
import { formatCompactRWF, formatPercent, formatRWF } from "@/lib/format";
import { chartColor } from "@/lib/tones";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { ArrearsTable } from "./arrears-table";
import { MaintenanceSummary } from "./maintenance-summary";
import { OccupancyBreakdown } from "./occupancy-breakdown";
import { UnitPanel } from "./unit-panel";

const SPEC = {
  date: { ...parseAsString, default: today().slice(0, 7) },
  months: { ...parseAsEnum(["6", "12"] as const), default: "6" as "6" | "12" },
  property: { ...parseAsString, default: "" },
  unit: { ...parseAsString, default: "" },
  pay: { ...parseAsString, default: "" },
};

const shift = (period: string, n: number) => {
  const d = new Date(`${period}-15T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 7);
};

/** ‹ December 2026 › month stepper (future months disabled). */
export function MonthStepper({
  value,
  onChange,
  max = today().slice(0, 7),
}: {
  value: string;
  onChange: (p: string) => void;
  /** Last month allowed ("2027-12"); defaults to this month. */
  max?: string;
}) {
  return (
    <div className="flex items-center rounded-control border border-line bg-surface shadow-xs">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Previous month"
        onClick={() => onChange(shift(value, -1))}
      >
        <ChevronLeftIcon />
      </Button>
      <span
        aria-live="polite"
        className="min-w-32 px-1 text-center text-sm font-medium tabular-nums"
      >
        {monthName(value)}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Next month"
        disabled={value >= max}
        onClick={() => onChange(shift(value, 1))}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  );
}

/** S08 Real Estate overview: KPIs, rent collection, occupancy, overdue rent, leases, maintenance, top properties. */
export function RealEstateOverview() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const canCreate = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const o = useQuery(
    () => realEstateApi.getOverview(q.date, Number(q.months)),
    [q.date, q.months],
  );
  const d = o.data;
  const k = d?.kpis;
  const state = {
    loading: o.loading && !d,
    error: d ? undefined : o.error,
    onRetry: o.retry,
  };

  if (d && d.properties === 0)
    return (
      <EmptyState
        icon={<Building2Icon />}
        title="Add your first property to start tracking rent and occupancy."
        action={
          canCreate ? (
            <Button asChild>
              <Link href="/real-estate/properties/new">
                <PlusIcon /> Add property
              </Link>
            </Button>
          ) : undefined
        }
      />
    );

  const kpiSkeleton = (
    <KpiRow className="xl:grid-cols-5">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className="h-[132px] rounded-card" />
      ))}
    </KpiRow>
  );
  const commissionDelta =
    k && k.commissionPrev
      ? (k.commission - k.commissionPrev) / k.commissionPrev
      : undefined;
  const netDelta =
    k && k.netPrev ? (k.net - k.netPrev) / Math.abs(k.netPrev) : undefined;
  const kpis = k ? (
    <KpiRow className="grid-cols-2 xl:grid-cols-5 [&>*:first-child]:col-span-2 sm:[&>*:first-child]:col-span-1">
      <KpiCard
        label="Rent collected"
        icon={<WalletIcon />}
        value={formatCompactRWF(k.collected)}
        unit="RWF"
        valueTitle={`${formatRWF(k.collected)} RWF`}
        href={`/real-estate/rent?month=${q.date}`}
        sub={`of ${formatCompactRWF(k.billed)} due · ${formatPercent(k.rate)}`}
        footer={<ProgressBar value={k.rate} label="Share of rent collected" />}
      />
      <KpiCard
        label="Occupancy"
        icon={<PieChartIcon />}
        value={formatPercent(k.occupancy.rate)}
        href="/real-estate/properties?sort=occupancy"
        sub={`${k.occupancy.occupied} of ${k.occupancy.total} units`}
        delta={
          k.occupancyDeltaPts ? (
            <Chip tone={k.occupancyDeltaPts > 0 ? "success" : "danger"}>
              {k.occupancyDeltaPts > 0 ? "▲" : "▼"}{" "}
              {Math.abs(k.occupancyDeltaPts)} pts
            </Chip>
          ) : undefined
        }
      />
      <KpiCard
        label="Overdue rent"
        icon={<CircleAlertIcon />}
        tone={k.overdue.amount ? "danger" : undefined}
        value={formatCompactRWF(k.overdue.amount)}
        unit="RWF"
        valueTitle={`${formatRWF(k.overdue.amount)} RWF`}
        href="/real-estate/rent?tab=overdue"
        sub={`${k.overdue.tenants} tenants · ${k.overdue.over30} over 30 days`}
      />
      <KpiCard
        label="Commission earned"
        icon={<HandCoinsIcon />}
        value={formatCompactRWF(k.commission)}
        unit="RWF"
        valueTitle={`${formatRWF(k.commission)} RWF`}
        href="/real-estate/commissions"
        trend={k.commissionTrend}
        delta={
          commissionDelta !== undefined ? (
            <DeltaChip value={commissionDelta} />
          ) : undefined
        }
      />
      <KpiCard
        label="Net result"
        icon={<TrendingUpIcon />}
        value={formatCompactRWF(k.net)}
        unit="RWF"
        valueTitle={`${formatRWF(k.net)} RWF`}
        href={`/reports/profit-loss?dept=real-estate&period=${q.date}`}
        trend={k.netTrend}
        sub={`Revenue ${formatCompactRWF(k.income)} · Costs ${formatCompactRWF(k.expenses)}`}
        delta={
          netDelta !== undefined ? <DeltaChip value={netDelta} /> : undefined
        }
      />
    </KpiRow>
  ) : (
    kpiSkeleton
  );

  const expiring = d?.expiring ?? [];
  return (
    <>
      <OverviewPage
        header={
          <PageHeader
            title="Real Estate"
            description={
              d
                ? `${d.properties} properties · ${k!.occupancy.total} units · ${monthName(q.date)}`
                : "Loading…"
            }
            actions={
              <>
                <MonthStepper
                  value={q.date}
                  onChange={(date) => setQ({ date })}
                />
                <Button
                  variant="outline"
                  onClick={() => window.print()}
                  className="max-xl:hidden"
                >
                  <PrinterIcon /> Print
                </Button>
                {canCreate ? (
                  <Button asChild>
                    <Link href="/real-estate/properties/new">
                      <PlusIcon /> Add property
                    </Link>
                  </Button>
                ) : null}
              </>
            }
          />
        }
        kpis={o.error && !d ? undefined : kpis}
      >
        <OverviewPage.Item span={7}>
          <ChartCard
            title="Rent collection"
            description="Rent due vs collected per month. The gap is still owed."
            summary={
              d
                ? `${monthName(q.date)}: ${formatRWF(k!.collected)} collected of ${formatRWF(k!.billed)} due.`
                : undefined
            }
            action={
              <SegmentedControl
                aria-label="Chart range"
                size="sm"
                value={q.months}
                onChange={(months) => setQ({ months })}
                segments={[
                  { value: "6", label: "6 months" },
                  { value: "12", label: "12 months" },
                ]}
              />
            }
            className="h-full"
          >
            <PanelBoundary {...state} skeleton={<Skeleton className="h-64" />}>
              <BarLineChart
                data={(d?.series ?? []).map((s) => ({
                  month: s.label,
                  due: s.due,
                  collected: s.collected,
                }))}
                xKey="month"
                height={260}
                series={[
                  { key: "due", label: "Due", color: chartColor.muted },
                  {
                    key: "collected",
                    label: "Collected",
                    color: chartColor.brand,
                  },
                ]}
                onSelect={(i) =>
                  d &&
                  router.push(`/real-estate/rent?month=${d.series[i]!.period}`)
                }
              />
            </PanelBoundary>
          </ChartCard>
        </OverviewPage.Item>
        <OverviewPage.Item span={5}>
          <Panel
            title="Occupancy by property type"
            icon={<PieChartIcon />}
            className="h-full"
          >
            <PanelBoundary {...state}>
              {d ? (
                <OccupancyBreakdown
                  occupancy={k!.occupancy}
                  byType={d.byType}
                />
              ) : null}
            </PanelBoundary>
          </Panel>
        </OverviewPage.Item>
        <OverviewPage.Item span={12}>
          <Panel
            title={
              <span className="flex items-center gap-2">
                Overdue rent{" "}
                {d ? <Chip tone="danger">{d.arrears.length}</Chip> : null}
              </span>
            }
            icon={<CircleAlertIcon />}
            action={
              <Link
                href="/real-estate/rent?tab=overdue"
                className="text-[13px] font-medium text-brand-ink hover:underline"
              >
                View all
              </Link>
            }
          >
            <ArrearsTable
              rows={d?.arrears}
              loading={state.loading}
              error={state.error}
              onRetry={o.retry}
              limit={8}
              viewAllHref="/real-estate/rent?tab=overdue"
              onRecordPayment={(r) =>
                setQ(
                  { property: r.property.slug, unit: r.unit.label, pay: "1" },
                  "push",
                )
              }
            />
          </Panel>
        </OverviewPage.Item>
        <OverviewPage.Item span={4}>
          <ListCard
            title="Leases expiring soon"
            icon={<AlarmClockIcon />}
            count={d ? expiring.length : undefined}
            viewAllHref="/real-estate/tenants?lease=expiring"
            className="h-full"
          >
            <PanelBoundary
              {...state}
              isEmpty={!expiring.length}
              empty={
                <p className="py-4 text-sm text-ink-4">
                  No leases expire in the next 60 days.
                </p>
              }
            >
              <ul className="flex flex-col">
                {expiring.slice(0, 5).map((e) => {
                  const days = daysBetween(today(), e.lease.end);
                  return (
                    <li key={e.lease.id}>
                      <DateTile
                        date={new Date(at(e.lease.end))}
                        title={e.tenant.name}
                        meta={`${e.property.name} · ${e.unit.label}`}
                        aside={
                          <span className="flex flex-col items-end gap-1">
                            <Chip tone={days <= 30 ? "warning" : "neutral"}>
                              {days} days
                            </Chip>
                            <Link
                              href={`/real-estate/leases/${e.lease.ref}`}
                              className="text-xs font-medium text-brand-ink hover:underline"
                            >
                              Renew
                            </Link>
                          </span>
                        }
                      />
                    </li>
                  );
                })}
              </ul>
            </PanelBoundary>
          </ListCard>
        </OverviewPage.Item>
        <OverviewPage.Item span={4}>
          <Panel
            title="Maintenance"
            icon={<WrenchIcon />}
            className="h-full"
            action={
              <Link
                href="/real-estate/maintenance"
                className="text-[13px] font-medium text-brand-ink hover:underline"
              >
                Open board
              </Link>
            }
          >
            <PanelBoundary {...state}>
              {d ? (
                <MaintenanceSummary
                  counts={d.maintenance.counts}
                  rows={d.maintenance.rows.map((m) => ({
                    ticket: m.ticket,
                    place: [m.property.name, m.unit?.label]
                      .filter(Boolean)
                      .join(" · "),
                    assignee: m.assignee?.name,
                  }))}
                />
              ) : null}
            </PanelBoundary>
          </Panel>
        </OverviewPage.Item>
        <OverviewPage.Item span={4}>
          <ListCard
            title="Top properties · rent collected"
            icon={<Building2Icon />}
            viewAllHref="/real-estate/properties?sort=collected"
            className="h-full"
          >
            <PanelBoundary {...state}>
              <ol className="flex flex-col gap-1 py-1">
                {(d?.top ?? []).slice(0, 5).map((t, i) => (
                  <li key={t.property.id}>
                    <Link
                      href={`/real-estate/properties/${t.property.slug}`}
                      className="-mx-2 flex items-center gap-3 rounded-control px-2 py-1.5 text-sm hover:bg-subtle"
                    >
                      <span className="w-3 text-xs text-ink-4 tabular-nums">
                        {i + 1}
                      </span>
                      <span className="w-12 shrink-0 overflow-hidden rounded-[6px]">
                        <StockImage
                          src={imageFor("properties", t.property.id)}
                          alt=""
                          ratio="4/3"
                          sizes="48px"
                        />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">
                          {t.property.name}
                        </span>
                        <span className="block truncate text-xs text-ink-4">
                          {t.property.neighbourhood}
                        </span>
                      </span>
                      <span className="text-right">
                        <span className="block font-semibold tabular-nums">
                          {formatCompactRWF(t.collected)}
                        </span>
                        {t.delta ? <DeltaChip value={t.delta} /> : null}
                      </span>
                    </Link>
                  </li>
                ))}
              </ol>
            </PanelBoundary>
          </ListCard>
        </OverviewPage.Item>
      </OverviewPage>
      {q.property && q.unit ? (
        <UnitPanel
          propertySlug={q.property}
          unitLabel={q.unit}
          pay={q.pay === "1"}
          onPayChange={(p) => setQ({ pay: p ? "1" : null })}
          onClose={() => setQ({ property: null, unit: null, pay: null })}
          onNewLease={() =>
            router.push(
              `/real-estate/properties/${q.property}?unit=${encodeURIComponent(q.unit)}&newLease=1`,
            )
          }
        />
      ) : null}
    </>
  );
}
