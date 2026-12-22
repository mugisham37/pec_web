"use client";

import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { PixelMark } from "@/components/ui/identity";
import { LegendItem } from "@/components/ui/rows";
import { formatCompactRWF, formatPercent, formatRWF } from "@/lib/format";
import { chartColor } from "@/lib/tones";
import { waterfallBars, type WaterfallInput } from "@/lib/chart-data";
import { cn } from "@/lib/utils";

export type Series = {
  key: string;
  label: string;
  color: string;
  type?: "bar" | "line";
  /** Dashed stroke (forecast / projection). */
  dashed?: boolean;
};
type Datum = Record<string, string | number | null>;

const toConfig = (series: Series[]): ChartConfig =>
  Object.fromEntries(
    series.map((s) => [s.key, { label: s.label, color: s.color }]),
  );

const axisProps = {
  tickLine: false,
  axisLine: false,
  tickMargin: 8,
  tick: { fill: chartColor.axis, fontSize: 12 },
} as const;

const moneyTooltip = (
  <ChartTooltip
    cursor={{ fill: "var(--subtle)" }}
    content={
      <ChartTooltipContent
        formatter={(v, name, item) => (
          <div className="flex w-full items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-ink-3">
              <span
                className="size-2 rounded-full"
                style={{ background: item.color }}
              />
              {item.name ?? name}
            </span>
            <span className="font-medium text-ink tabular-nums">
              {formatRWF(Number(v))}
            </span>
          </div>
        )}
      />
    }
  />
);

/** Card wrapper for any chart: title, optional controls (SegmentedControl), and an accessible summary. */
export function ChartCard({
  title,
  description,
  action,
  summary,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  /** Short text summary for screen readers ("Income up 12% vs last month"). */
  summary?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <figure
      className={cn(
        "@container rounded-card border border-line bg-surface shadow-xs p-5",
        className,
      )}
    >
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <div className="flex-1">
          <figcaption className="flex items-center gap-2.5 text-[15px] font-semibold">
            <PixelMark />
            {title}
          </figcaption>
          {description ? (
            <p className="text-xs text-ink-4">{description}</p>
          ) : null}
        </div>
        {action}
      </div>
      {summary ? <p className="sr-only">{summary}</p> : null}
      {children}
    </figure>
  );
}

/** Bars per series, optional line series on the same axis (income vs expense + net). */
export function BarLineChart({
  data,
  xKey,
  series,
  height = 260,
  stacked,
  onSelect,
}: {
  data: Datum[];
  xKey: string;
  series: Series[];
  height?: number;
  stacked?: boolean;
  /** Click on a column (drill-down); receives the index into `data`. */
  onSelect?: (index: number) => void;
}) {
  return (
    <ChartContainer
      config={toConfig(series)}
      className="w-full"
      style={{ height }}
    >
      <ComposedChart
        data={data}
        margin={{ left: 0, right: 8, top: 8 }}
        onClick={onSelect ? (e) => e?.activeTooltipIndex != null && onSelect(Number(e.activeTooltipIndex)) : undefined}
        className={onSelect ? "cursor-pointer" : undefined}
      >
        <CartesianGrid vertical={false} stroke={chartColor.grid} />
        <XAxis dataKey={xKey} {...axisProps} />
        <YAxis
          {...axisProps}
          width={48}
          tickFormatter={(v) => formatCompactRWF(Number(v))}
        />
        {moneyTooltip}
        <ChartLegend content={<ChartLegendContent />} />
        {series.map((s, i) =>
          s.type === "line" ? (
            <Line
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stroke={s.color}
              strokeWidth={2}
              strokeDasharray={s.dashed ? "5 4" : undefined}
              dot={false}
              type="monotone"
            />
          ) : (
            <Bar
              key={s.key}
              dataKey={s.key}
              name={s.label}
              fill={s.color}
              stackId={stacked ? "a" : undefined}
              radius={
                stacked &&
                i < series.filter((x) => x.type !== "line").length - 1
                  ? 0
                  : [4, 4, 0, 0]
              }
              maxBarSize={28}
            />
          ),
        )}
      </ComposedChart>
    </ChartContainer>
  );
}

export function StackedBarChart(
  p: Omit<Parameters<typeof BarLineChart>[0], "stacked">,
) {
  return <BarLineChart {...p} stacked />;
}

/** Trend over time; `area` fills under the first series. */
export function TrendChart({
  data,
  xKey,
  series,
  height = 240,
  area = true,
  target,
}: {
  data: Datum[];
  xKey: string;
  series: Series[];
  height?: number;
  area?: boolean;
  /** Dashed reference line (budget, target). */
  target?: { value: number; label: string };
}) {
  const Chart = area ? AreaChart : LineChart;
  return (
    <ChartContainer
      config={toConfig(series)}
      className="w-full"
      style={{ height }}
    >
      <Chart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <defs>
          {series.map((s) => (
            <linearGradient
              key={s.key}
              id={`fill-${s.key.replace(/\W/g, "_")}`}
              x1="0"
              y1="0"
              x2="0"
              y2="1"
            >
              <stop offset="0%" stopColor={s.color} stopOpacity={0.18} />
              <stop offset="100%" stopColor={s.color} stopOpacity={0} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} stroke={chartColor.grid} />
        <XAxis dataKey={xKey} {...axisProps} />
        <YAxis
          {...axisProps}
          width={48}
          tickFormatter={(v) => formatCompactRWF(Number(v))}
        />
        {moneyTooltip}
        {target ? (
          <ReferenceLine
            y={target.value}
            stroke={chartColor.axis}
            strokeDasharray="4 4"
            label={{
              value: target.label,
              position: "insideTopRight",
              fill: chartColor.axis,
              fontSize: 11,
            }}
          />
        ) : null}
        {series.map((s) =>
          area ? (
            <Area
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stroke={s.color}
              strokeWidth={2}
              fill={`url(#fill-${s.key.replace(/\W/g, "_")})`}
              strokeDasharray={s.dashed ? "5 4" : undefined}
              type="monotone"
            />
          ) : (
            <Line
              key={s.key}
              dataKey={s.key}
              name={s.label}
              stroke={s.color}
              strokeWidth={2}
              strokeDasharray={s.dashed ? "5 4" : undefined}
              dot={false}
              type="monotone"
            />
          ),
        )}
      </Chart>
    </ChartContainer>
  );
}

/** Opening → movements → closing (cash flow, P&L bridge). */
export function WaterfallChart({
  steps,
  height = 260,
}: {
  steps: WaterfallInput[];
  height?: number;
}) {
  const data = waterfallBars(steps);
  const color = {
    up: chartColor.success,
    down: chartColor.danger,
    total: chartColor.brand,
  };
  return (
    <ChartContainer
      config={{ value: { label: "Amount" } }}
      className="w-full"
      style={{ height }}
    >
      <BarChart data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid vertical={false} stroke={chartColor.grid} />
        <XAxis dataKey="label" {...axisProps} />
        <YAxis
          {...axisProps}
          width={48}
          tickFormatter={(v) => formatCompactRWF(Number(v))}
        />
        <ChartTooltip
          cursor={{ fill: "var(--subtle)" }}
          content={
            <ChartTooltipContent
              hideIndicator
              formatter={(_, __, item) => {
                const b = item.payload as (typeof data)[number];
                return (
                  <span className="font-medium tabular-nums">
                    {b.kind === "down" ? "−" : ""}
                    {formatRWF(b.value)}
                  </span>
                );
              }}
            />
          }
        />
        <Bar
          dataKey="base"
          stackId="w"
          fill="transparent"
          isAnimationActive={false}
          tooltipType="none"
        />
        <Bar dataKey="value" stackId="w" radius={[4, 4, 0, 0]} maxBarSize={40}>
          {data.map((d) => (
            <Cell key={d.label} fill={color[d.kind]} />
          ))}
        </Bar>
      </BarChart>
    </ChartContainer>
  );
}

/** Share of a whole (income by department) with the total in the middle and a legend. */
export function DonutChart({
  data,
  centerLabel,
  size = 180,
}: {
  data: { key: string; label: string; value: number; color: string }[];
  centerLabel?: string;
  size?: number;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex flex-col items-center gap-5 @md:flex-row">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <ChartContainer
          config={Object.fromEntries(
            data.map((d) => [d.key, { label: d.label, color: d.color }]),
          )}
          className="size-full"
        >
          <PieChart>
            {moneyTooltip}
            <Pie
              data={data}
              dataKey="value"
              nameKey="label"
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={2}
              strokeWidth={0}
            >
              {data.map((d) => (
                <Cell key={d.key} fill={d.color} />
              ))}
            </Pie>
          </PieChart>
        </ChartContainer>
        <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span className="text-lg font-semibold tabular-nums">
            {formatCompactRWF(total)}
          </span>
          {centerLabel ? (
            <span className="text-xs text-ink-4">{centerLabel}</span>
          ) : null}
        </div>
      </div>
      <ul className="flex w-full flex-col gap-2">
        {data.map((d) => (
          <li key={d.key}>
            <LegendItem
              color={d.color}
              label={d.label}
              value={`${formatCompactRWF(d.value)} · ${formatPercent(total ? d.value / total : 0)}`}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Half-circle gauge (collection rate, occupancy). value 0–1. */
export function GaugeChart({
  value,
  label,
  color = chartColor.brand,
}: {
  value: number;
  label: string;
  color?: string;
}) {
  const v = Math.max(0, Math.min(1, value));
  const r = 80;
  const len = Math.PI * r;
  return (
    <div
      className="flex flex-col items-center"
      role="img"
      aria-label={`${label}: ${formatPercent(v)}`}
    >
      <svg viewBox="0 0 200 110" className="w-full max-w-56">
        <path
          d="M20 100 A80 80 0 0 1 180 100"
          fill="none"
          stroke="var(--divider)"
          strokeWidth={16}
          strokeLinecap="round"
        />
        <path
          d="M20 100 A80 80 0 0 1 180 100"
          fill="none"
          stroke={color}
          strokeWidth={16}
          strokeLinecap="round"
          strokeDasharray={len}
          strokeDashoffset={len * (1 - v)}
          className="transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <span className="-mt-10 text-2xl font-semibold tabular-nums">
        {formatPercent(v)}
      </span>
      <span className="text-xs text-ink-4">{label}</span>
    </div>
  );
}

/** Actual vs target in one bar (budget used). Over target turns red. */
export function BulletBar({
  actual,
  target,
  label,
}: {
  actual: number;
  target: number;
  label: ReactNode;
}) {
  const max = Math.max(actual, target) * 1.1 || 1;
  const over = actual > target;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-ink-2">{label}</span>
        <span className="tabular-nums">
          <span className={cn("font-semibold", over && "text-danger")}>
            {formatCompactRWF(actual)}
          </span>
          <span className="text-ink-4"> / {formatCompactRWF(target)}</span>
        </span>
      </div>
      <div
        className="relative h-2.5 rounded-full bg-divider"
        role="meter"
        aria-valuenow={actual}
        aria-valuemin={0}
        aria-valuemax={target}
      >
        <div
          className={cn("h-full rounded-full", over ? "bg-danger" : "bg-brand")}
          style={{ width: `${(actual / max) * 100}%` }}
        />
        <span
          className="absolute -top-1 h-[18px] w-0.5 rounded bg-ink"
          style={{ left: `${(target / max) * 100}%` }}
          aria-hidden
        />
      </div>
    </div>
  );
}

/** Horizontal bars ranking items (top customers, expense by category). */
export function ComparisonBars({
  items,
  color = chartColor.navy,
  format = formatCompactRWF,
}: {
  items: { label: ReactNode; value: number; color?: string }[];
  color?: string;
  format?: (n: number) => string;
}) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <ul className="flex flex-col gap-3">
      {items.map((it, i) => (
        <li
          key={i}
          className="grid grid-cols-[minmax(6rem,10rem)_1fr_auto] items-center gap-3 text-sm"
        >
          <span className="truncate text-ink-2">{it.label}</span>
          <span className="h-2 rounded-full bg-divider">
            <span
              className="block h-full rounded-full"
              style={{
                width: `${(it.value / max) * 100}%`,
                background: it.color ?? color,
              }}
            />
          </span>
          <span className="w-16 text-right font-medium tabular-nums">
            {format(it.value)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Receivables aging in one segmented bar: current / 1–30 / 31–60 / 61–90 / 90+. */
export function AgingBar({
  buckets,
}: {
  buckets: { label: string; value: number; color: string }[];
}) {
  const total = buckets.reduce((s, b) => s + b.value, 0) || 1;
  return (
    <div className="flex flex-col gap-3">
      <div
        className="flex h-3 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={buckets
          .map((b) => `${b.label} ${formatRWF(b.value)}`)
          .join(", ")}
      >
        {buckets.map((b) => (
          <span
            key={b.label}
            style={{
              width: `${(b.value / total) * 100}%`,
              background: b.color,
            }}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        {buckets.map((b) => (
          <LegendItem
            key={b.label}
            color={b.color}
            label={b.label}
            value={formatCompactRWF(b.value)}
          />
        ))}
      </div>
    </div>
  );
}
