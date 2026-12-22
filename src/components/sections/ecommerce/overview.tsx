"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BoxesIcon,
  CoinsIcon,
  PackageCheckIcon,
  PlusIcon,
  RotateCcwIcon,
  ShoppingCartIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  TruckIcon,
  WalletIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { useCan } from "@/components/auth/session";
import { KpiCard, Panel } from "@/components/blocks/cards";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { EmptyState } from "@/components/blocks/states";
import { BarLineChart, ChartCard, ComparisonBars } from "@/components/charts";
import {
  OverviewPage,
  PanelBoundary,
  PeriodBar,
} from "@/components/sections/scaffold/overview-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FilterChipGroup, FilterDropdown } from "@/components/ui/filters";
import { PersonAvatar } from "@/components/ui/identity";
import { DeltaChip } from "@/components/ui/indicators";
import { MonoRef } from "@/components/ui/money";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { ecommerceApi, useQuery } from "@/data/api";
import { today } from "@/data/clock";
import { delayMinutes, type ShopOrderView } from "@/data/selectors/ecommerce";
import { chartColor } from "@/lib/tones";
import {
  formatCompactRWF,
  formatDate,
  formatPercent,
  formatRWF,
} from "@/lib/format";
import {
  periodLabel,
  periodRange,
  type Grain,
  type PeriodValue,
} from "@/lib/period";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import {
  CATEGORY_LABEL,
  OrderProgressDots,
  PaymentChip,
  ProductThumb,
  REASON_LABEL,
} from "./parts";
import { QuickPoModal, type ReorderTarget } from "./stock";

const SPEC = {
  period: {
    ...parseAsEnum(["month", "quarter", "year", "custom"] as const),
    default: "month" as Grain,
  },
  date: { ...parseAsString, default: today().slice(0, 7) },
  from: { ...parseAsString, default: "" },
  to: { ...parseAsString, default: "" },
  deliveries: {
    ...parseAsEnum(["all", "delayed", "out", "ready"] as const),
    default: "all" as "all" | "delayed" | "out" | "ready",
  },
};
const STAGE_LABEL = {
  pending: "Pending",
  confirmed: "Confirmed",
  processing: "Packed",
  dispatched: "Dispatched",
} as const;
const STAGE_COLOR = {
  pending: "var(--warning-fill)",
  confirmed: "var(--info)",
  processing: chartColor.blue,
  dispatched: "var(--brand)",
} as const;
const ratio = (now: number, before: number) =>
  before ? (now - before) / Math.abs(before) : 0;

/** S26 E-commerce overview: period KPIs, sales chart, pipeline, deliveries, best sellers, stock alerts, returns. */
export function EcommerceOverview() {
  const router = useRouter();
  const [q, setQ] = useQueryStates(SPEC);
  const period: PeriodValue = {
    grain: q.period,
    anchor: q.date,
    from: q.from || undefined,
    to: q.to || undefined,
  };
  const range = periodRange(period);
  const to = range.to > today() ? today() : range.to;
  const o = useQuery(
    () => ecommerceApi.getOverview(range.from, to),
    [range.from, to],
  );
  const canCreate = useCan("ecommerce", "create", { department: "ecommerce" });
  const [reorder, setReorder] = useState<ReorderTarget>();
  const d = o.data;
  const state = {
    loading: o.loading && !d,
    error: d ? undefined : o.error,
    onRetry: o.retry,
  };
  const r = d?.results;
  const p = d?.previous;
  const label = periodLabel(period);

  const kpis =
    r && p && d ? (
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-5 [&>*:first-child]:max-lg:col-span-2">
        <KpiCard
          label="Sales"
          icon={<CoinsIcon />}
          value={formatCompactRWF(r.sales)}
          valueTitle={`${formatRWF(r.sales, true)} incl. VAT ${formatRWF(r.vat, true)}`}
          unit="RWF"
          delta={
            p.sales ? (
              <DeltaChip value={ratio(r.sales, p.sales)} suffix="vs prev." />
            ) : undefined
          }
          sub={`incl. VAT ${formatCompactRWF(r.vat)}`}
          href="/ecommerce/orders"
        />
        <KpiCard
          label="Orders"
          icon={<ShoppingCartIcon />}
          value={r.orders}
          format={String}
          sub={`Avg. order ${formatRWF(r.average)} RWF`}
          trend={d.series.points.map((x) => x.orders)}
          trendColor="var(--brand)"
          href="/ecommerce/orders"
        />
        <KpiCard
          label="Gross profit"
          icon={<TrendingUpIcon />}
          value={d.seesCost ? formatCompactRWF(r.gross) : "Hidden"}
          unit={d.seesCost ? "RWF" : undefined}
          valueTitle={
            d.seesCost
              ? `${formatRWF(r.gross, true)} = net sales − cost of goods ${formatRWF(r.cogs, true)}`
              : "Visible to managers only"
          }
          sub={
            d.seesCost
              ? `Margin ${formatPercent(r.margin)} (${r.margin >= p.margin ? "+" : "−"}${Math.abs(Math.round((r.margin - p.margin) * 100))} pts) · COGS ${formatCompactRWF(r.cogs)}`
              : "Cost is visible to managers only"
          }
        />
        <KpiCard
          label="Net profit"
          icon={<WalletIcon />}
          value={d.seesCost ? formatCompactRWF(r.net) : "Hidden"}
          unit={d.seesCost ? "RWF" : undefined}
          delta={
            d.seesCost && p.net ? (
              <DeltaChip value={ratio(r.net, p.net)} />
            ) : undefined
          }
          sub={d.seesCost ? "after delivery, ads, fees & refunds" : undefined}
        />
        <KpiCard
          label="Low stock"
          icon={<BoxesIcon />}
          tone={d.alerts.length ? "warning" : undefined}
          value={`${d.alerts.length} product${d.alerts.length === 1 ? "" : "s"}`}
          delta={
            d.alerts.some((a) => a.state === "out") ? (
              <Chip tone="danger">
                {d.alerts.filter((a) => a.state === "out").length} out of stock
              </Chip>
            ) : undefined
          }
          sub={
            d.seesCost
              ? `Reorder value ${formatCompactRWF(d.alerts.reduce((s, a) => s + a.suggested * a.product.cost, 0))} RWF`
              : undefined
          }
          href="/ecommerce/inventory?tab=low"
        />
      </div>
    ) : state.error ? undefined : (
      <div className="grid grid-cols-2 gap-3 md:gap-4 lg:grid-cols-3 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} className="h-[118px] rounded-card" />
        ))}
      </div>
    );

  return (
    <>
      <OverviewPage
        header={
          <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <h1 className="text-[26px] leading-tight font-semibold tracking-tight md:text-[34px]">
                E-commerce
              </h1>
              <p className="text-sm text-ink-3">
                {r && d
                  ? `${r.orders} orders · ${d.products} products · ${label}`
                  : `Store performance · ${label}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <ExportMenu
                title={`E-commerce ${label}`}
                module="ecommerce"
                noun="orders"
                rows={d?.deliveries ?? []}
                columns={[
                  { header: "Order", value: (v) => v.order.ref },
                  { header: "Customer", value: (v) => v.customer?.name ?? "" },
                  { header: "Status", value: (v) => v.order.status },
                  { header: "Total", value: (v) => v.total },
                  {
                    header: "Payment",
                    value: (v) =>
                      `${v.order.paymentMethod} ${v.order.paymentStatus}`,
                  },
                ]}
              />
              <Button variant="outline" asChild>
                <Link href="/ecommerce/purchases?status=sent">
                  <PackageCheckIcon /> Receive stock
                </Link>
              </Button>
              {canCreate ? (
                <Button asChild>
                  <Link href="/ecommerce/orders/new">
                    <PlusIcon /> New order
                  </Link>
                </Button>
              ) : null}
            </div>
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
          />
        }
        kpis={kpis}
      >
        <OverviewPage.Item span={7}>
          <SalesChart
            data={d}
            state={state}
            label={label}
            onDay={(date) =>
              router.push(`/ecommerce/orders?from=${date}&to=${date}`)
            }
          />
        </OverviewPage.Item>
        <OverviewPage.Item span={5}>
          <Panel
            title="Order pipeline"
            icon={<ShoppingCartIcon />}
            action={
              <Link
                href="/ecommerce/orders"
                className="text-sm font-medium text-brand-ink hover:underline"
              >
                Open orders
              </Link>
            }
            className="h-full"
          >
            <PanelBoundary {...state}>
              {d ? (
                <OrderPipelineList pipeline={d.pipeline} label={label} />
              ) : null}
            </PanelBoundary>
          </Panel>
        </OverviewPage.Item>
        <OverviewPage.Item span={12}>
          <DeliveriesPanel
            rows={d?.deliveries ?? []}
            state={state}
            tab={q.deliveries}
            onTab={(deliveries) => setQ({ deliveries })}
          />
        </OverviewPage.Item>
        <OverviewPage.Item span={4}>
          <Panel
            title="Best sellers"
            icon={<TrendingUpIcon />}
            action={
              <Link
                href="/ecommerce/products?sort=best-selling"
                className="text-sm font-medium text-brand-ink hover:underline"
              >
                View all
              </Link>
            }
            className="h-full"
          >
            <PanelBoundary
              {...state}
              isEmpty={!d?.best.length}
              empty={
                <EmptyState
                  icon={<ShoppingCartIcon />}
                  title={`No sales in ${label} yet.`}
                />
              }
            >
              <ol className="divide-y divide-divider">
                {d?.best.map((b, i) => {
                  const up = b.units >= b.prevUnits;
                  return (
                    <li key={b.product.id}>
                      <Link
                        href={`/ecommerce/products?product=${b.product.sku}`}
                        className="-mx-2 flex items-center gap-3 rounded-[10px] px-2 py-2 hover:bg-subtle"
                      >
                        <span className="w-4 text-sm font-semibold text-ink-4 tabular-nums">
                          {i + 1}
                        </span>
                        <ProductThumb product={b.product} size="sm" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium">
                            {b.product.name}
                          </span>
                          <span className="block text-xs text-ink-4">
                            {CATEGORY_LABEL[b.product.category]} · {b.units}{" "}
                            sold
                          </span>
                        </span>
                        <span className="flex items-center gap-1 text-sm font-semibold tabular-nums">
                          {formatCompactRWF(b.revenue)}
                          {up ? (
                            <TrendingUpIcon
                              className="size-3.5 text-success"
                              aria-label="Up on previous period"
                            />
                          ) : (
                            <TrendingDownIcon
                              className="size-3.5 text-danger"
                              aria-label="Down on previous period"
                            />
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ol>
            </PanelBoundary>
          </Panel>
        </OverviewPage.Item>
        <OverviewPage.Item span={4}>
          <Panel
            title="Stock alerts"
            icon={<AlertTriangleIcon />}
            action={
              <Link
                href="/ecommerce/inventory?tab=low"
                className="text-sm font-medium text-brand-ink hover:underline"
              >
                View all
              </Link>
            }
            className="h-full"
          >
            <PanelBoundary
              {...state}
              isEmpty={!d?.alerts.length}
              empty={
                <p className="flex items-center gap-2 py-6 text-sm text-success">
                  <PackageCheckIcon className="size-4" /> All products are above
                  minimum stock.
                </p>
              }
            >
              <ul className="divide-y divide-divider">
                {d?.alerts.slice(0, 5).map((a) => (
                  <li
                    key={a.product.id}
                    className="flex items-center gap-3 py-2"
                  >
                    <ProductThumb product={a.product} size="sm" />
                    <Link
                      href={`/ecommerce/products?product=${a.product.sku}`}
                      className="min-w-0 flex-1 truncate text-sm font-medium hover:underline"
                    >
                      {a.product.name}
                    </Link>
                    <Chip
                      tone={a.state === "out" ? "danger" : "warning"}
                      dot
                      className="whitespace-nowrap"
                    >
                      {a.state === "out"
                        ? "Out of stock"
                        : `${a.available} left (min ${a.product.lowStockAt})`}
                    </Chip>
                    {canCreate ? (
                      <Button
                        variant="link"
                        size="sm"
                        className="px-1"
                        onClick={() =>
                          setReorder({
                            product: a.product,
                            variantId: a.variantId,
                            suggested: a.suggested,
                          })
                        }
                      >
                        Reorder
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
              {d && d.alerts.length ? (
                <p className="mt-3 border-t border-divider pt-3 text-sm text-ink-3">
                  {d.alerts.length} product{d.alerts.length === 1 ? "" : "s"}{" "}
                  below minimum ·{" "}
                  <Link
                    href="/ecommerce/purchases/new?low=1"
                    className="font-medium text-brand-ink hover:underline"
                  >
                    Create purchase order
                  </Link>
                </p>
              ) : null}
            </PanelBoundary>
          </Panel>
        </OverviewPage.Item>
        <OverviewPage.Item span={4}>
          <Panel
            title="Returns & refunds"
            icon={<RotateCcwIcon />}
            action={
              <Link
                href="/ecommerce/returns"
                className="text-sm font-medium text-brand-ink hover:underline"
              >
                View all
              </Link>
            }
            className="h-full"
          >
            <PanelBoundary {...state}>
              {d ? (
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
                    <div>
                      <div className="text-xs text-ink-4">
                        Returns in {label}
                      </div>
                      <div className="text-xl font-semibold tabular-nums">
                        {d.returns.count} · {formatRWF(d.returns.refunded)} RWF
                      </div>
                      <div className="text-xs text-ink-4">
                        refunded ({d.returns.refundedCount})
                      </div>
                    </div>
                  </div>
                  {d.returns.reasons.length ? (
                    <ComparisonBars
                      items={d.returns.reasons.map(([k, n]) => ({
                        label: REASON_LABEL[k],
                        value: n,
                      }))}
                      format={String}
                      color={chartColor.navy}
                    />
                  ) : (
                    <p className="text-sm text-ink-4">No returns in {label}.</p>
                  )}
                  <div>
                    <h3 className="mb-1 text-xs font-medium text-ink-4">
                      Waiting on us
                    </h3>
                    {d.returns.pending.length ? (
                      <ul className="divide-y divide-divider">
                        {d.returns.pending.slice(0, 3).map((x) => (
                          <li
                            key={x.id}
                            className="flex items-center gap-3 py-1.5 text-sm"
                          >
                            <MonoRef value={x.ref} />
                            <span className="text-ink-4">
                              {formatDate(x.requestedAt, "short")}
                            </span>
                            <Link
                              href={`/ecommerce/returns?return=${x.ref}`}
                              className="ml-auto inline-flex items-center gap-1 font-medium text-brand-ink hover:underline"
                            >
                              Review <ArrowRightIcon className="size-3.5" />
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-ink-4">Nothing to review.</p>
                    )}
                  </div>
                </div>
              ) : null}
            </PanelBoundary>
          </Panel>
        </OverviewPage.Item>
      </OverviewPage>
      {reorder && d ? (
        <QuickPoModal
          target={reorder}
          suppliers={d.suppliers}
          onClose={() => setReorder(undefined)}
        />
      ) : null}
    </>
  );
}

type OverviewData = Awaited<ReturnType<typeof ecommerceApi.getOverview>>;

function SalesChart({
  data,
  state,
  label,
  onDay,
}: {
  data?: OverviewData;
  state: { loading: boolean; error?: Error; onRetry: () => void };
  label: string;
  onDay: (date: string) => void;
}) {
  const [view, setView] = useState<"sales" | "orders">("sales");
  const points = useMemo(() => {
    if (!data) return [];
    const prev = data.prevSeries.points;
    return data.series.points.map((x, i) => ({
      label: data.series.monthly
        ? formatDate(`${x.date}-15`, "short").replace(/^\d+ /, "")
        : formatDate(x.date, "short"),
      value: view === "sales" ? x.sales : x.orders,
      prev: (view === "sales" ? prev[i]?.sales : prev[i]?.orders) ?? null,
      date: x.date,
    }));
  }, [data, view]);
  const best = points.reduce(
    (m, x) => (x.value > (m?.value ?? -1) ? x : m),
    points[0],
  );
  return (
    <ChartCard
      title="Sales & orders"
      description={`${data?.series.monthly ? "Monthly" : "Daily"} · ${label} · sales include VAT`}
      summary={
        best
          ? `Best ${data?.series.monthly ? "month" : "day"} ${best.label}: ${view === "sales" ? formatRWF(best.value, true) : `${best.value} orders`}`
          : undefined
      }
      action={
        <SegmentedControl
          aria-label="Measure"
          size="sm"
          value={view}
          onChange={setView}
          segments={[
            { value: "sales", label: "Sales" },
            { value: "orders", label: "Orders" },
          ]}
        />
      }
      className="h-full"
    >
      <PanelBoundary
        {...state}
        isEmpty={Boolean(data && !data.results.orders)}
        empty={
          <EmptyState
            icon={<ShoppingCartIcon />}
            title={`No orders in ${label} yet.`}
          />
        }
      >
        <div className="-mx-2 overflow-x-auto">
          <div className="min-w-[520px]">
            <BarLineChart
              data={points}
              xKey="label"
              height={260}
              onSelect={
                data?.series.monthly ? undefined : (i) => onDay(points[i]!.date)
              }
              series={[
                {
                  key: "value",
                  label: view === "sales" ? "Sales (RWF)" : "Orders",
                  color: chartColor.brand,
                },
                {
                  key: "prev",
                  label: "Previous period",
                  color: chartColor.navy,
                  type: "line",
                  dashed: true,
                },
              ]}
            />
          </div>
        </div>
      </PanelBoundary>
    </ChartCard>
  );
}

type Pipeline = OverviewData["pipeline"];
/** Live stages (now) and the period's outcome, each linking to the filtered orders list. */
export function OrderPipelineList({
  pipeline,
  label,
}: {
  pipeline: Pipeline;
  label: string;
}) {
  const max = Math.max(...pipeline.live.map((s) => s.value), 1);
  const row = (
    key: string,
    name: string,
    color: string,
    count: number,
    value: number,
    href: string,
    extra?: ReactNode,
    scale = max,
  ) => (
    <li key={key}>
      <Link
        href={href}
        className="-mx-2 grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1 rounded-[10px] px-2 py-2 hover:bg-subtle sm:grid-cols-[minmax(7rem,1fr)_2rem_5.5rem_minmax(4rem,1fr)_auto]"
      >
        <span className="flex items-center gap-2 text-sm">
          <span
            aria-hidden
            className="size-2.5 rounded-full"
            style={{ background: color }}
          />
          {name}
        </span>
        <span className="text-right text-sm font-semibold tabular-nums">
          {count}
        </span>
        <span className="text-right text-sm tabular-nums text-ink-3">
          {formatCompactRWF(value)}
        </span>
        <span className="h-2 rounded-full bg-divider max-sm:hidden">
          <span
            className="block h-full rounded-full"
            style={{
              width: `${Math.min(100, (value / scale) * 100)}%`,
              background: color,
            }}
          />
        </span>
        <span className="min-w-0 max-sm:col-span-3 sm:min-w-[5.5rem] sm:text-right">
          {extra}
        </span>
      </Link>
    </li>
  );
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-xs font-medium text-ink-4">Now</h3>
      <ul>
        {pipeline.live.map((s) =>
          row(
            s.status,
            STAGE_LABEL[s.status as keyof typeof STAGE_LABEL],
            STAGE_COLOR[s.status as keyof typeof STAGE_COLOR],
            s.count,
            s.value,
            `/ecommerce/orders?status=${s.status}`,
            s.unpaid ? (
              <Chip tone="danger">{s.unpaid} unpaid</Chip>
            ) : s.delayed ? (
              <Chip tone="warning">
                <AlertTriangleIcon className="size-3" />
                {s.delayed} delayed
              </Chip>
            ) : null,
          ),
        )}
      </ul>
      <h3 className="mt-2 text-xs font-medium text-ink-4">{label}</h3>
      <ul>
        {row(
          "delivered",
          "Delivered",
          "var(--success)",
          pipeline.delivered.count,
          pipeline.delivered.value,
          "/ecommerce/orders?status=delivered",
          null,
          Math.max(pipeline.delivered.value, 1),
        )}
        {row(
          "closed",
          "Cancelled / returned",
          "var(--ink-5)",
          pipeline.closed.count,
          pipeline.closed.value,
          "/ecommerce/orders?status=cancelled",
          null,
          Math.max(pipeline.delivered.value, 1),
        )}
      </ul>
      <Button asChild variant="secondary" className="mt-2 w-full">
        <Link href="/ecommerce/orders?view=board">
          Open orders board <ArrowRightIcon />
        </Link>
      </Button>
    </div>
  );
}

/** ETA cell: time, plus a separate status chip (delay / awaiting payment / delivered). */
export function EtaCell({ v }: { v: ShopOrderView }) {
  const o = v.order;
  const late = delayMinutes(o);
  return (
    <span className="flex flex-col items-start gap-1">
      <span className="text-sm tabular-nums">
        {o.status === "delivered"
          ? `Done ${o.deliveredAt ? formatDate(o.deliveredAt, "time") : ""}`
          : (o.eta ?? "–")}
      </span>
      {v.delayed ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span>
              <Chip tone="warning" className="whitespace-nowrap">
                <AlertTriangleIcon className="size-3" aria-hidden />
                {late ? `+${late} min` : "Delayed"}
              </Chip>
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {o.delayNote ?? "Rider reported a delay"}
            {o.wasEta ? ` · was ${o.wasEta}` : ""}
          </TooltipContent>
        </Tooltip>
      ) : o.paymentStatus === "unpaid" && o.status === "pending" ? (
        <Chip tone="warning" className="whitespace-nowrap">
          Awaiting pay
        </Chip>
      ) : null}
    </span>
  );
}

const col = createColumnHelper<typeof dataTableFeatures, ShopOrderView>();
type DelTab = "all" | "delayed" | "out" | "ready";
function DeliveriesPanel({
  rows,
  state,
  tab,
  onTab,
}: {
  rows: ShopOrderView[];
  state: { loading: boolean; error?: Error; onRetry: () => void };
  tab: DelTab;
  onTab: (t: DelTab) => void;
}) {
  const router = useRouter();
  const [rider, setRider] = useState<string[]>([]);
  const [area, setArea] = useState<string[]>([]);
  const match = (t: DelTab, v: ShopOrderView) =>
    t === "all"
      ? true
      : t === "delayed"
        ? v.delayed
        : t === "out"
          ? v.order.status === "dispatched"
          : v.order.status === "processing";
  const filtered = rows.filter(
    (v) =>
      match(tab, v) &&
      (!rider.length || rider.includes(v.order.riderName ?? "")) &&
      (!area.length || area.includes(v.order.deliveryArea)),
  );
  const columns = useMemo(
    () =>
      col.columns([
        col.accessor((v) => v.order.ref, {
          id: "ref",
          header: "Order",
          cell: (c) => (
            <span className="block min-w-[140px] whitespace-nowrap">
              <MonoRef value={c.getValue()} />
              <span className="block text-xs text-ink-4">
                {formatDate(c.row.original.order.placedAt, "short")}
              </span>
            </span>
          ),
        }),
        col.accessor((v) => v.customer?.name ?? "", {
          id: "customer",
          header: "Customer",
          cell: (c) => (
            <span className="flex min-w-40 items-center gap-2">
              <PersonAvatar name={c.getValue() || "Walk-in"} size="sm" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">
                  {c.getValue() || "Walk-in customer"}
                </span>
                <span className="block text-xs text-ink-4">
                  {c.row.original.order.deliveryArea}
                </span>
              </span>
            </span>
          ),
        }),
        col.accessor((v) => v.units, {
          id: "items",
          header: "Items",
          cell: (c) => `${c.getValue()} item${c.getValue() === 1 ? "" : "s"}`,
          meta: { hideBelow: "lg" },
        }),
        col.accessor((v) => v.total, {
          id: "total",
          header: "Total",
          cell: (c) => (
            <span className="tabular-nums">{formatRWF(c.getValue())}</span>
          ),
          meta: { numeric: true },
        }),
        col.display({
          id: "payment",
          header: "Payment",
          cell: (c) => <PaymentChip order={c.row.original.order} />,
        }),
        col.accessor((v) => v.step, {
          id: "progress",
          header: "Progress",
          cell: (c) => (
            <OrderProgressDots
              step={c.getValue()}
              late={c.row.original.delayed}
              status={c.row.original.order.status}
            />
          ),
          meta: { hideBelow: "md" },
        }),
        col.accessor((v) => v.order.riderName ?? "", {
          id: "rider",
          header: "Rider",
          cell: (c) =>
            c.getValue() ? (
              <span className="flex items-center gap-1.5 whitespace-nowrap">
                <PersonAvatar name={c.getValue()} size="xs" />
                {c.getValue()}
              </span>
            ) : (
              <span className="text-ink-4">–</span>
            ),
          meta: { hideBelow: "xl" },
        }),
        col.display({
          id: "eta",
          header: "ETA",
          cell: (c) => <EtaCell v={c.row.original} />,
        }),
      ]),
    [],
  );
  const riders = [
    ...new Set(rows.map((v) => v.order.riderName).filter(Boolean)),
  ] as string[];
  const areas = [...new Set(rows.map((v) => v.order.deliveryArea))];
  return (
    <Panel
      title="Deliveries in progress"
      icon={<TruckIcon />}
      action={
        <Link
          href="/ecommerce/orders?status=dispatched"
          className="text-sm font-medium text-brand-ink hover:underline"
        >
          View all
        </Link>
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="-mx-1 min-w-0 flex-1 overflow-x-auto px-1 [scrollbar-width:none]">
          <FilterChipGroup
            className="flex-nowrap"
            value={tab}
            onChange={onTab}
            options={[
              { value: "all", label: "All", count: rows.length },
              {
                value: "delayed",
                label: "Delayed",
                count: rows.filter((v) => match("delayed", v)).length,
                tone: "warning",
              },
              {
                value: "out",
                label: "Out for delivery",
                count: rows.filter((v) => match("out", v)).length,
              },
              {
                value: "ready",
                label: "Ready to dispatch",
                count: rows.filter((v) => match("ready", v)).length,
              },
            ]}
          />
        </div>
        <FilterDropdown
          label="Rider"
          options={riders.map((x) => ({ value: x, label: x }))}
          value={rider}
          onChange={setRider}
        />
        <FilterDropdown
          label="Area"
          options={areas.map((x) => ({ value: x, label: x }))}
          value={area}
          onChange={setArea}
        />
      </div>
      <PanelBoundary
        {...state}
        skeleton={
          <DataTable
            data={[]}
            columns={columns}
            getRowId={(v) => v.order.id}
            loading
            skeletonRows={5}
          />
        }
      >
        <DataTable
          data={filtered}
          columns={columns}
          getRowId={(v) => v.order.id}
          onRowClick={(v) =>
            router.push(`/ecommerce/orders?order=${v.order.ref}`)
          }
          rowTone={(v) => (v.delayed ? "warning" : undefined)}
          pageSize={8}
          caption="Deliveries in progress"
          empty={
            <EmptyState
              icon={<TruckIcon />}
              title={
                tab === "all"
                  ? "No deliveries in progress."
                  : "Nothing here right now."
              }
            />
          }
          mobileCard={(v) => <OrderMobileCard v={v} />}
        />
      </PanelBoundary>
    </Panel>
  );
}

/** Phone card for an order: ref, customer + area, total, payment, progress, ETA. */
export function OrderMobileCard({ v }: { v: ShopOrderView }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <MonoRef value={v.order.ref} />
        <span className="text-sm font-semibold tabular-nums">
          {formatRWF(v.total, true)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="min-w-0 truncate">
          {v.customer?.name ?? "Walk-in customer"}{" "}
          <span className="text-ink-4">· {v.order.deliveryArea}</span>
        </span>
        <PaymentChip order={v.order} />
      </div>
      <div className={cn("flex items-center justify-between gap-2")}>
        <OrderProgressDots
          step={v.step}
          late={v.delayed}
          status={v.order.status}
        />
        <span className="[&>span]:items-end">
          <EtaCell v={v} />
        </span>
      </div>
    </div>
  );
}
