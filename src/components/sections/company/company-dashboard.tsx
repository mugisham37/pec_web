"use client";

import {
  ArrowRightIcon,
  BanknoteIcon,
  ClipboardListIcon,
  DownloadIcon,
  LandmarkIcon,
  RefreshCwIcon,
  SmartphoneIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  WalletIcon,
  CircleAlertIcon,
  LineChartIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useAccessOwner, useSession } from "@/components/auth/session";
import { KpiCard, ListCard } from "@/components/blocks/cards";
import { NoAccess } from "@/components/blocks/states";
import { BarLineChart, ChartCard } from "@/components/charts";
import {
  OverviewPage,
  PanelBoundary,
  PeriodBar,
  LinesSkeleton,
} from "@/components/sections/scaffold/overview-page";
import { AlertList, DeadlineList } from "@/components/sections/shared/lists";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { DeltaChip } from "@/components/ui/indicators";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Skeleton } from "@/components/ui/skeleton";
import { homeApi, useQuery } from "@/data/api";
import { now, today } from "@/data/clock";
import { taxHref, taxLabel, type Span } from "@/data/selectors/company";
import { greeting } from "@/data/selectors/home";
import { notify } from "@/lib/feedback";
import { formatCompactRWF, formatRWF } from "@/lib/format";
import {
  periodLabel,
  periodRange,
  shiftPeriod,
  type Grain,
  type PeriodValue,
} from "@/lib/period";
import { chartColor } from "@/lib/tones";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { BusinessUnitCard } from "./business-unit-card";
import { DecisionQueuePanel } from "./decisions";

const SPEC = {
  period: {
    ...parseAsEnum(["month", "quarter", "year", "custom"] as const),
    default: "month" as Grain,
  },
  date: { ...parseAsString, default: today().slice(0, 7) },
  from: { ...parseAsString, default: "" },
  to: { ...parseAsString, default: "" },
  months: { ...parseAsEnum(["6", "12"] as const), default: "6" as "6" | "12" },
};
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const LONG_PERIOD = (p: PeriodValue) =>
  p.grain === "month"
    ? new Date(`${p.anchor}-15`).toLocaleString("en-GB", {
        month: "long",
        year: "numeric",
      })
    : periodLabel(p);

/** The comparison span: previous month / quarter / year, or the same number of days before a custom range. */
function previous(p: PeriodValue, cur: Span): Span {
  if (p.grain !== "custom") return periodRange(shiftPeriod(p, -1));
  const days = (Date.parse(cur.to) - Date.parse(cur.from)) / 86_400_000 + 1;
  const end = new Date(Date.parse(cur.from) - 86_400_000)
    .toISOString()
    .slice(0, 10);
  return {
    from: new Date(Date.parse(end) - (days - 1) * 86_400_000)
      .toISOString()
      .slice(0, 10),
    to: end,
  };
}

/** S07 company dashboard (CEO, Finance manager; Auditor read-only): KPIs, trend, decisions, units, requisitions, taxes, alerts. */
export function CompanyDashboard() {
  const { user } = useSession();
  const owner = useAccessOwner("reports");
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const [updatedAt, setUpdatedAt] = useState(() => Date.now());
  const period: PeriodValue = {
    grain: q.period,
    anchor: q.date,
    from: q.from || undefined,
    to: q.to || undefined,
  };
  const cur = periodRange(period);
  const prev = previous(period, cur);
  const vs =
    period.grain === "custom"
      ? "vs previous"
      : `vs ${periodLabel(shiftPeriod(period, -1)).replace(/ \d{4}$/, "")}`;
  const overview = useQuery(
    () => homeApi.getCompanyOverview(cur, prev),
    [cur.from, cur.to, prev.from, prev.to],
  );
  const series = useQuery(
    () => homeApi.getCompanySeries(cur.to.slice(0, 7), Number(q.months)),
    [cur.to, q.months],
  );

  if (!user) return null;
  if (!["ceo", "finance-manager", "auditor"].includes(user.role))
    return (
      <NoAccess
        module="Company dashboard"
        owner={owner}
        title="The company dashboard is for the CEO and Finance"
        description="Your own numbers are on My work."
        action={
          <Button asChild>
            <Link href="/">Go to My work</Link>
          </Button>
        }
      />
    );

  const k = overview.data?.kpis;
  const hour = Number(
    now().toLocaleString("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Africa/Kigali",
    }),
  );
  const updated = new Date(updatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const refresh = () => {
    overview.retry();
    series.retry();
    setUpdatedAt(Date.now());
  };
  const exportPdf = () =>
    notify
      .promise(new Promise((r) => setTimeout(r, 900)), {
        loading: `Preparing ${LONG_PERIOD(period)} report…`,
        success: "Report ready.",
        error: "Export failed. Try again.",
      })
      .then(() => window.print());

  const kpiValue = (n: number) => ({
    value: formatCompactRWF(n),
    unit: "RWF",
    valueTitle: `${formatRWF(n)} RWF`,
  });
  const kpis = k ? (
    <>
      <KpiCard
        label="Total revenue"
        icon={<TrendingUpIcon />}
        {...kpiValue(k.revenue)}
        href={`/reports/profit-loss?period=${q.date}`}
        delta={
          k.deltas.revenue !== undefined ? (
            <DeltaChip value={k.deltas.revenue} suffix={` ${vs}`} />
          ) : undefined
        }
      />
      <KpiCard
        label="Total expenses"
        icon={<TrendingDownIcon />}
        {...kpiValue(k.expenses)}
        href={`/reports/profit-loss?period=${q.date}&split=expenses`}
        delta={
          k.deltas.expenses !== undefined ? (
            <DeltaChip
              value={k.deltas.expenses}
              goodWhenUp={false}
              suffix={` ${vs}`}
            />
          ) : undefined
        }
      />
      <KpiCard
        label="Net profit"
        icon={<LineChartIcon />}
        {...kpiValue(k.net)}
        href={`/reports/profit-loss?period=${q.date}`}
        delta={
          k.deltas.net !== undefined ? (
            <DeltaChip value={k.deltas.net} />
          ) : undefined
        }
        sub={`Margin ${(k.margin * 100).toFixed(1)}%`}
        tone={k.net < 0 ? "danger" : undefined}
      />
      <KpiCard
        label="Cash available"
        icon={<WalletIcon />}
        {...kpiValue(k.cash.total)}
        href="/finance/accounts"
        sub={`Across ${k.cash.accounts} accounts`}
        footer={
          <ul
            className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-3"
            aria-label="Cash by account type"
          >
            <li
              className="inline-flex items-center gap-1"
              title={`${formatRWF(k.cash.byKind.bank)} RWF`}
            >
              <LandmarkIcon className="size-3.5" aria-hidden /> Bank{" "}
              {formatCompactRWF(k.cash.byKind.bank)}
            </li>
            <li
              className="inline-flex items-center gap-1"
              title={`${formatRWF(k.cash.byKind.momo)} RWF`}
            >
              <SmartphoneIcon className="size-3.5" aria-hidden /> MoMo{" "}
              {formatCompactRWF(k.cash.byKind.momo)}
            </li>
            <li
              className="inline-flex items-center gap-1"
              title={`${formatRWF(k.cash.byKind.cash)} RWF`}
            >
              <BanknoteIcon className="size-3.5" aria-hidden /> Cash{" "}
              {formatCompactRWF(k.cash.byKind.cash)}
            </li>
          </ul>
        }
      />
      <KpiCard
        label="Owed to us"
        icon={<CircleAlertIcon />}
        {...kpiValue(k.owed.total)}
        href="/finance/invoices?status=overdue"
        delta={
          k.owed.overdue ? (
            <Chip tone="danger" dot>
              {k.owed.overdue} overdue
            </Chip>
          ) : undefined
        }
        sub={`Tenants ${formatCompactRWF(k.owed.tenants)} · Customers ${formatCompactRWF(k.owed.customers)}`}
      />
    </>
  ) : (
    Array.from({ length: 5 }, (_, i) => (
      <Skeleton key={i} className="h-[138px] rounded-card" />
    ))
  );

  const chartData = (series.data ?? []).map((r) => ({
    month: MONTHS[Number(r.period.slice(5)) - 1]!,
    period: r.period,
    revenue: r.income,
    expenses: r.expenses,
    profit: r.profit,
  }));
  const last = chartData.at(-1);

  return (
    <OverviewPage
      header={
        <header className="flex flex-col gap-1">
          <h1 className="text-[26px] leading-tight font-semibold tracking-tight md:text-[34px]">
            {greeting(hour)}, {user.name.split(" ")[0]}
          </h1>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-ink-3">
            Company performance for {LONG_PERIOD(period)} ·{" "}
            <span aria-live="polite">
              Updated {updated}
            </span>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh"
              onClick={refresh}
              disabled={overview.loading}
            >
              <RefreshCwIcon
                className={overview.loading ? "animate-spin" : undefined}
              />
            </Button>
          </p>
        </header>
      }
      period={
        <PeriodBar
          value={period}
          onChange={(v) =>
            setQ({
              period: v.grain,
              date: v.anchor,
              from: v.from ?? null,
              to: v.to ?? null,
            })
          }
          extra={
            <Button
              variant="outline"
              onClick={exportPdf}
              className="print:hidden"
            >
              <DownloadIcon /> Export PDF
            </Button>
          }
        />
      }
      kpis={
        overview.error ? undefined : (
          <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-5 [&>*:last-child]:max-lg:col-span-2">
            {kpis}
          </div>
        )
      }
    >
      {overview.error ? (
        <OverviewPage.Item span={12}>
          <PanelBoundary
            error="Couldn't load company numbers."
            onRetry={overview.retry}
            framed
          >
            {null}
          </PanelBoundary>
        </OverviewPage.Item>
      ) : null}
      <OverviewPage.Item span={7} className="max-lg:order-2">
        <ChartCard
          title="Revenue vs expenses"
          description="Profit is revenue minus expenses. Click a month for its P&L."
          summary={
            last
              ? `${last.month}: revenue ${formatRWF(last.revenue)} RWF, expenses ${formatRWF(last.expenses)} RWF, profit ${formatRWF(last.profit)} RWF.`
              : undefined
          }
          action={
            <div className="flex items-center gap-2">
              <SegmentedControl
                size="sm"
                aria-label="Chart range"
                value={q.months}
                onChange={(m) => setQ({ months: m })}
                segments={[
                  { value: "12", label: "12 months" },
                  { value: "6", label: "6 months" },
                ]}
              />
              <Link
                href={`/reports/profit-loss?period=${q.date}`}
                className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline max-sm:hidden"
              >
                View report <ArrowRightIcon className="size-3.5" aria-hidden />
              </Link>
            </div>
          }
        >
          <PanelBoundary
            loading={series.loading && !series.data}
            error={series.error ? "Couldn't load the chart." : null}
            onRetry={series.retry}
            skeleton={<Skeleton className="h-[260px] w-full" />}
          >
            <div className="-mx-2 overflow-x-auto">
              <div className="min-w-[520px]">
                <BarLineChart
                  data={chartData}
                  xKey="month"
                  height={260}
                  onSelect={(i) =>
                    chartData[i] &&
                    router.push(
                      `/reports/profit-loss?period=${chartData[i].period}`,
                    )
                  }
                  series={[
                    {
                      key: "revenue",
                      label: "Revenue",
                      color: chartColor.brand,
                    },
                    {
                      key: "expenses",
                      label: "Expenses",
                      color: chartColor.navy,
                    },
                    {
                      key: "profit",
                      label: "Profit",
                      color: chartColor.teal,
                      type: "line",
                    },
                  ]}
                />
              </div>
            </div>
            {chartData.some((d) => !d.revenue && !d.expenses) ? (
              <p className="mt-2 text-xs text-ink-4">
                The books start on 1 July 2026; earlier months are empty.
              </p>
            ) : null}
          </PanelBoundary>
        </ChartCard>
      </OverviewPage.Item>
      <OverviewPage.Item span={5} className="max-lg:order-1">
        <DecisionQueuePanel className="h-full" />
      </OverviewPage.Item>

      {(overview.data?.units ?? [undefined, undefined, undefined]).map(
        (u, i) => (
          <OverviewPage.Item
            key={u?.department ?? i}
            span={4}
            className="max-lg:order-3"
          >
            {u ? (
              <BusinessUnitCard unit={u} />
            ) : (
              <Skeleton className="h-[220px] rounded-card" />
            )}
          </OverviewPage.Item>
        ),
      )}

      <OverviewPage.Item span={4} className="max-lg:order-4">
        <RequisitionsCard
          groups={overview.data?.requisitions}
          loading={overview.loading && !overview.data}
          label={LONG_PERIOD(period)}
        />
      </OverviewPage.Item>
      <OverviewPage.Item span={4} className="max-lg:order-4">
        <DeadlineList
          title="Taxes & deadlines"
          viewAllHref="/taxes"
          loading={overview.loading && !overview.data}
          items={overview.data?.taxes.map((t) => ({
            id: t.taxReturn.id,
            title: taxLabel(t.taxReturn),
            date: t.taxReturn.dueDate,
            amount: t.amount,
            meta: t.estimate ? "Estimate" : "Filed",
            href: taxHref(t.taxReturn),
          }))}
        />
        <Callout tone="info" className="mt-2">
          Estimates — verify before filing.
        </Callout>
      </OverviewPage.Item>
      <OverviewPage.Item span={4} className="max-lg:order-4">
        <AlertList
          loading={overview.loading && !overview.data}
          items={overview.data?.alerts.map((a) => ({
            id: a.id,
            tone: a.tone,
            title: a.title,
            action: { label: "View", href: a.href },
          }))}
        />
      </OverviewPage.Item>
    </OverviewPage>
  );
}

const GROUP_TONE = {
  pending: "warning",
  approved: "info",
  paid: "success",
  rejected: "danger",
} as const;

function RequisitionsCard({
  groups,
  loading,
  label,
}: {
  groups?: {
    id: keyof typeof GROUP_TONE;
    label: string;
    count: number;
    amount: number;
  }[];
  loading: boolean;
  label: string;
}) {
  const total = groups?.reduce((s, g) => s + g.amount, 0) ?? 0;
  return (
    <ListCard
      title="Requisitions"
      icon={<ClipboardListIcon />}
      viewAllHref="/requisitions?scope=all"
    >
      <PanelBoundary
        loading={loading}
        skeleton={<LinesSkeleton rows={4} />}
        isEmpty={!!groups && total === 0}
        empty={
          <p className="py-6 text-sm text-ink-4">
            No requisitions submitted in {label}.
          </p>
        }
      >
        <p className="pt-1 text-xs text-ink-4">Submitted in {label}</p>
        <div className="py-3">
          <ProgressBar segments={(groups ?? []).map((g) => ({ value: total ? g.amount / total : 0, tone: GROUP_TONE[g.id], label: g.label }))} label="Requisitions by status" className="h-2.5" />
        </div>
        <ul className="divide-y divide-divider text-sm">
          {(groups ?? []).map((g) => (
            <li key={g.id}>
              <Link
                href={`/requisitions?scope=all&status=${g.id}`}
                className="-mx-2 grid grid-cols-[1fr_auto_auto] items-center gap-4 rounded-[8px] px-2 py-2 hover:bg-subtle"
              >
                <span className="flex items-center gap-2">
                  <Chip tone={GROUP_TONE[g.id]} dot>
                    {g.label}
                  </Chip>
                </span>
                <span className="text-ink-3 tabular-nums">{g.count}</span>
                <span
                  className="w-20 text-right font-medium tabular-nums"
                  title={`${formatRWF(g.amount)} RWF`}
                >
                  {formatCompactRWF(g.amount)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </PanelBoundary>
    </ListCard>
  );
}
