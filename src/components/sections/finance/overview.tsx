"use client";

import {
  ArrowRightIcon,
  ChevronDownIcon,
  DownloadIcon,
  LineChartIcon,
  PlusIcon,
  ReceiptTextIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCan, useSession } from "@/components/auth/session";
import { KpiCard, ListCard, Panel } from "@/components/blocks/cards";
import { EmptyState } from "@/components/blocks/states";
import { AgingBar, BarLineChart, ChartCard } from "@/components/charts";
import { DecisionQueuePanel } from "@/components/sections/company/decisions";
import {
  LinesSkeleton,
  OverviewPage,
  PanelBoundary,
  PeriodBar,
} from "@/components/sections/scaffold/overview-page";
import { DeadlineList } from "@/components/sections/shared/lists";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Banner } from "@/components/ui/feedback";
import { DeltaChip } from "@/components/ui/indicators";
import { Skeleton } from "@/components/ui/skeleton";
import { complianceApi, financeApi, useQuery } from "@/data/api";
import { addDays, now, periodEnd, today } from "@/data/clock";
import { taxHref, taxLabel } from "@/data/selectors/company";
import { greeting } from "@/data/selectors/home";
import { notify } from "@/lib/feedback";
import {
  formatDate,
  formatPercent,
  formatRWF,
} from "@/lib/format";
import {
  periodLabel,
  periodRange,
  shiftPeriod,
  type PeriodValue,
} from "@/lib/period";
import { chartColor } from "@/lib/tones";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import {
  CashByAccountList,
  DepartmentSplitBar,
  KPI_STRIP,
  usePhoneMoney,
} from "./parts";

const SPEC = {
  period: {
    ...parseAsEnum(["month", "quarter", "year"] as const),
    default: "month" as "month" | "quarter" | "year",
  },
  date: { ...parseAsString, default: today().slice(0, 7) },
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
const ratio = (a: number, b: number) => (b ? (a - b) / Math.abs(b) : undefined);

/** S38 Finance overview: cash, the period's P&L, decisions, money in & out, RRA deadlines. */
export function FinanceOverview() {
  const { user } = useSession();
  const { phone, money, full } = usePhoneMoney();
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const period: PeriodValue = { grain: q.period, anchor: q.date };
  const cur = periodRange(period);
  const prev = periodRange(shiftPeriod(period, -1));
  const o = useQuery(
    () => financeApi.getFinanceOverview(cur, prev),
    [cur.from, cur.to],
  );
  const canCreate = useCan("transactions", "create");
  const d = o.data;
  const label = periodLabel(period);
  const vs = `vs ${periodLabel(shiftPeriod(period, -1)).replace(/ \d{4}$/, "")}`;
  const hour = Number(
    now().toLocaleString("en-GB", {
      hour: "2-digit",
      hour12: false,
      timeZone: "Africa/Kigali",
    }),
  );
  const hub = useQuery(() => complianceApi.getTaxesHub().catch(() => null), []);
  const horizon = addDays(today(), 60);
  const taxes = (hub.data?.rows ?? [])
    .filter((r) => r.taxReturn.status !== "paid" && r.taxReturn.dueDate <= horizon)
    .sort((a, b) => a.taxReturn.dueDate.localeCompare(b.taxReturn.dueDate))
    .slice(0, 4)
    .map((r) => ({ taxReturn: r.taxReturn, amount: r.taxReturn.filedAmount ?? r.amount, estimate: r.taxReturn.status === "draft" }));
  const closed = d?.closedTo;

  const exportPdf = () =>
    notify
      .promise(new Promise((r) => setTimeout(r, 900)), {
        loading: "Preparing export…",
        success: "Export ready — download started",
        error: "Export failed — try again",
      })
      .then(() => window.print());

  const kpis = d ? (
    <div className={`${KPI_STRIP} xl:grid-cols-4`}>
      <KpiCard
        label="Cash on hand"
        icon={<WalletIcon />}
        value={money(d.cash.total)}
        valueTitle={full(d.cash.total)}
        unit="RWF"
        href="/finance/accounts"
        trend={
          !phone && d.cash.rows.length
            ? d.cash.rows[0]!.trend.map((_, i) =>
                d.cash.rows.reduce((s, r) => s + (r.trend[i] ?? 0), 0),
              )
            : undefined
        }
        delta={
          <DeltaChip
            value={d.cash.deltaVsLastMonth}
            suffix=" vs last month-end"
          />
        }
      />
      <KpiCard
        label={`Income · ${label}`}
        icon={<TrendingUpIcon />}
        value={money(d.pnl.income)}
        valueTitle={full(d.pnl.income)}
        unit="RWF"
        href={`/finance/transactions?view=income&from=${cur.from}&to=${cur.to}`}
        trend={phone ? undefined : d.series.map((s) => s.income)}
        delta={
          ratio(d.pnl.income, d.prev.income) !== undefined ? (
            <DeltaChip
              value={ratio(d.pnl.income, d.prev.income)!}
              suffix={` ${vs}`}
            />
          ) : undefined
        }
      />
      <KpiCard
        label={`Expenses · ${label}`}
        icon={<TrendingDownIcon />}
        value={money(d.pnl.expenses)}
        valueTitle={full(d.pnl.expenses)}
        unit="RWF"
        href={`/finance/transactions?view=expense&from=${cur.from}&to=${cur.to}`}
        trend={phone ? undefined : d.series.map((s) => s.expenses)}
        trendColor={chartColor.navy}
        delta={
          ratio(d.pnl.expenses, d.prev.expenses) !== undefined ? (
            <DeltaChip
              value={ratio(d.pnl.expenses, d.prev.expenses)!}
              goodWhenUp={false}
              suffix={` ${vs}`}
            />
          ) : undefined
        }
      />
      <KpiCard
        label={`Net profit · ${label}`}
        icon={<LineChartIcon />}
        value={money(d.pnl.net)}
        valueTitle={full(d.pnl.net)}
        unit="RWF"
        tone={d.pnl.net < 0 ? "danger" : undefined}
        href={`/reports/profit-loss?period=${cur.to.slice(0, 7)}`}
        trend={phone ? undefined : d.series.map((s) => s.net)}
        trendColor={chartColor.teal}
        delta={
          <Chip tone={d.pnl.net >= 0 ? "success" : "danger"}>
            {formatPercent(d.pnl.margin)} margin
          </Chip>
        }
      />
    </div>
  ) : o.error ? undefined : (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:gap-4 xl:grid-cols-4">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-[138px] rounded-card" />
      ))}
    </div>
  );

  const chartData = (d?.series ?? []).map((s) => ({
    month: `${MONTHS[Number(s.period.slice(5)) - 1]}${s.partial ? " (to date)" : ""}`,
    period: s.period,
    income: s.income,
    expenses: s.expenses,
    net: s.net,
  }));
  const last = chartData.at(-1);

  return (
    <OverviewPage
      header={
        <header className="flex flex-col gap-1">
          <h1 className="text-[24px] leading-tight font-semibold tracking-tight md:text-[30px] xl:text-[34px]">
            {greeting(hour)}, {user?.name.split(" ")[0]}
          </h1>
          <p className="text-sm text-ink-3">
            {formatDate(today(), "long")}
            {closed ? (
              <>
                {" · "}
                <Link
                  href={`/finance/close/${closed}`}
                  className="underline-offset-2 hover:underline"
                >
                  books closed to {formatDate(periodEnd(closed), "short")}
                </Link>
              </>
            ) : null}
          </p>
        </header>
      }
      period={
        <PeriodBar
          value={period}
          grains={["month", "quarter", "year"]}
          onChange={(v) =>
            setQ({
              period: v.grain === "custom" ? "month" : v.grain,
              date: v.anchor,
            })
          }
          extra={
            <>
              <Button
                variant="outline"
                onClick={exportPdf}
                className="print:hidden"
              >
                <DownloadIcon /> Export
              </Button>
              {canCreate ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button className="max-sm:flex-1">
                      <PlusIcon /> Record transaction <ChevronDownIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem
                      onSelect={() =>
                        router.push("/finance/transactions?view=needs-category")
                      }
                    >
                      Categorise bank & MoMo lines
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() =>
                        router.push("/finance/accounts?transfer=1")
                      }
                    >
                      Transfer between accounts
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() => router.push("/finance/invoices/new")}
                    >
                      New invoice
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() =>
                        router.push("/finance/bills?status=to-review")
                      }
                    >
                      Review bills
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </>
          }
        />
      }
      kpis={kpis}
    >
      {o.error ? (
        <OverviewPage.Item span={12}>
          <PanelBoundary
            error="Couldn't load the finance figures."
            onRetry={o.retry}
            framed
          >
            {null}
          </PanelBoundary>
        </OverviewPage.Item>
      ) : null}
      <OverviewPage.Item span={8} className="max-lg:order-5">
        <ChartCard
          title="Income vs expenses"
          description="Last 6 months. Click a month for its transactions."
          summary={
            last
              ? `${last.month}: income ${formatRWF(last.income)} RWF, expenses ${formatRWF(last.expenses)} RWF, net ${formatRWF(last.net)} RWF.`
              : undefined
          }
          action={
            <Link
              href={`/reports/profit-loss?period=${cur.to.slice(0, 7)}`}
              className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
            >
              P&L <ArrowRightIcon className="size-3.5" aria-hidden />
            </Link>
          }
        >
          <PanelBoundary
            loading={o.loading && !d}
            skeleton={<Skeleton className="h-[260px] w-full" />}
          >
            <div className="-mx-2 overflow-x-auto">
              <div className="min-w-[480px]">
                <BarLineChart
                  data={chartData}
                  xKey="month"
                  height={250}
                  onSelect={(i) =>
                    chartData[i] &&
                    router.push(
                      `/finance/transactions?from=${chartData[i].period}-01&to=${periodEnd(chartData[i].period)}`,
                    )
                  }
                  series={[
                    { key: "income", label: "Income", color: chartColor.brand },
                    {
                      key: "expenses",
                      label: "Expenses",
                      color: chartColor.navy,
                    },
                    {
                      key: "net",
                      label: "Net",
                      color: chartColor.teal,
                      type: "line",
                    },
                  ]}
                />
              </div>
            </div>
            {d ? (
              <div className="mt-4 border-t border-divider pt-4">
                <div className="mb-2 flex items-baseline justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    Income by department · {label}
                  </h3>
                  <span className="text-sm font-semibold tabular-nums">
                    {formatRWF(d.byDept.reduce((s, x) => s + x.amount, 0))}
                  </span>
                </div>
                <DepartmentSplitBar
                  segments={d.byDept}
                  note="Finance and Admin have no income of their own; other income sits under Finance in the P&L."
                />
              </div>
            ) : null}
          </PanelBoundary>
        </ChartCard>
      </OverviewPage.Item>
      <OverviewPage.Item
        span={4}
        className="max-lg:order-2 lg:max-xl:col-span-12"
      >
        <Panel title="Cash by account" icon={<WalletIcon />} className="h-full">
          <PanelBoundary
            loading={o.loading && !d}
            skeleton={<LinesSkeleton rows={5} />}
          >
            {d ? (
              <CashByAccountList
                rows={d.cash.rows}
                total={d.cash.total}
                footer={
                  <Link
                    href="/finance/accounts?transfer=1"
                    className="mt-3 inline-flex items-center justify-center gap-1 self-center text-sm font-medium text-brand-ink hover:underline"
                  >
                    Transfer between accounts{" "}
                    <ArrowRightIcon className="size-3.5" aria-hidden />
                  </Link>
                }
              />
            ) : null}
          </PanelBoundary>
        </Panel>
      </OverviewPage.Item>
      <OverviewPage.Item span={4} className="max-lg:order-1">
        <DecisionQueuePanel className="h-full" />
      </OverviewPage.Item>
      <OverviewPage.Item span={4} className="max-lg:order-3">
        <Panel
          title="Money in & out"
          icon={<ReceiptTextIcon />}
          className="h-full"
        >
          <PanelBoundary
            loading={o.loading && !d}
            skeleton={<LinesSkeleton rows={4} />}
          >
            {d ? (
              <div className="flex flex-col gap-5">
                <div>
                  <p className="text-sm text-ink-3">Owed to us</p>
                  <p className="mb-2 text-xl font-semibold tabular-nums">
                    {formatRWF(d.receivables.total)}
                  </p>
                  <AgingBar
                    buckets={[
                      {
                        label: "Current",
                        value: d.receivables.current,
                        color: chartColor.teal,
                      },
                      {
                        label: "1–30 d",
                        value: d.receivables.d1_30,
                        color: chartColor.warning,
                      },
                      {
                        label: "30+ d",
                        value: d.receivables.d31_60 + d.receivables.d60plus,
                        color: chartColor.danger,
                      },
                    ]}
                  />
                  <Link
                    href="/finance/invoices?status=overdue"
                    className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
                  >
                    {d.overdue} overdue invoice{d.overdue === 1 ? "" : "s"}{" "}
                    <ArrowRightIcon className="size-3.5" aria-hidden />
                  </Link>
                </div>
                <div>
                  <p className="text-sm text-ink-3">We owe</p>
                  <p className="mb-2 text-xl font-semibold tabular-nums">
                    {formatRWF(d.payables.total)}
                  </p>
                  <AgingBar
                    buckets={[
                      {
                        label: "Due this week",
                        value: d.payables.thisWeek,
                        color: chartColor.brand,
                      },
                      {
                        label: "Later",
                        value: d.payables.later,
                        color: chartColor.neutral,
                      },
                    ]}
                  />
                  <Link
                    href="/finance/bills"
                    className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
                  >
                    Bills due this week ({d.payables.countThisWeek}){" "}
                    <ArrowRightIcon className="size-3.5" aria-hidden />
                  </Link>
                </div>
              </div>
            ) : null}
          </PanelBoundary>
        </Panel>
      </OverviewPage.Item>
      <OverviewPage.Item span={4} className="max-lg:order-4">
        {taxes.length ? (
          <DeadlineList
            title="Tax deadlines · RRA"
            viewAllHref="/taxes"
            items={taxes.map((t) => ({
              id: t.taxReturn.id,
              title: taxLabel(t.taxReturn),
              date: t.taxReturn.dueDate,
              amount: t.amount,
              meta: t.estimate ? "Estimate" : "Filed",
              href: taxHref(t.taxReturn),
            }))}
          />
        ) : (
          <ListCard title="Tax deadlines · RRA">
            <EmptyState
              className="py-6"
              title="No deadlines in the next 90 days."
            />
          </ListCard>
        )}
      </OverviewPage.Item>
      {d && d.receipts.count ? (
        <OverviewPage.Item span={12} className="max-lg:order-6">
          <Banner
            tone="info"
            action={
              <Button asChild size="sm">
                <Link href="/requisitions?scope=all">
                  Review receipts <ArrowRightIcon />
                </Link>
              </Button>
            }
          >
            <strong>Receipts waiting to check</strong> — {d.receipts.count}{" "}
            requisition{d.receipts.count === 1 ? "" : "s"} ·{" "}
            {formatRWF(d.receipts.amount)} RWF paid out, not yet booked.
            Advances become expenses only after receipts are checked.
          </Banner>
        </OverviewPage.Item>
      ) : null}
    </OverviewPage>
  );
}
