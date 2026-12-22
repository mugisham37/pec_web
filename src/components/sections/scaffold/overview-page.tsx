"use client";

import { format, parseISO } from "date-fns";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { ErrorState } from "@/components/blocks/states";
import { DashboardGrid } from "@/components/patterns";
import { Button } from "@/components/ui/button";
import { DateRangePicker } from "@/components/ui/date-picker";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  periodLabel,
  shiftPeriod,
  type Grain,
  type PeriodValue,
} from "@/lib/period";
import { cn } from "@/lib/utils";

/** Loading / error props every data-backed section accepts. */
export type AsyncProps = {
  loading?: boolean;
  error?: Error | string | null;
  onRetry?: () => void;
};

/** Content-shaped placeholder: a few text lines (used when a section has no own skeleton). */
export function LinesSkeleton({
  rows = 4,
  className,
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn("flex flex-col gap-3 py-1", className)}
    >
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-1.5">
            <Skeleton
              className="h-3.5"
              style={{ width: `${70 - ((i * 13) % 30)}%` }}
            />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

class RenderBoundary extends Component<
  { fallback: (reset: () => void) => ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Panel failed to render", error, info.componentStack);
  }
  render() {
    return this.state.failed
      ? this.props.fallback(() => this.setState({ failed: false }))
      : this.props.children;
  }
}

/**
 * One panel's own loading → error → empty → content states, plus a render-error boundary,
 * so a failing panel never takes the page down (plan §6: panels fail independently).
 */
export function PanelBoundary({
  loading,
  error,
  onRetry,
  isEmpty,
  empty,
  skeleton,
  framed,
  children,
}: AsyncProps & {
  isEmpty?: boolean;
  empty?: ReactNode;
  skeleton?: ReactNode;
  /** Put error and empty states on a card (for sections that have no card of their own). */
  framed?: boolean;
  children: ReactNode;
}) {
  const frame = (n: ReactNode) => (framed ? <div className="rounded-card border border-line bg-surface shadow-xs">{n}</div> : n);
  const failed = (retry?: () => void, message?: string) => (
    <ErrorState
      className="py-6"
      title="Couldn't load this"
      description={message ?? "Your data is safe. Try again in a moment."}
      onRetry={retry}
    />
  );
  if (error)
    return frame(failed(onRetry, typeof error === "string" ? error : error.message));
  if (loading) return <>{skeleton ?? <LinesSkeleton />}</>;
  if (isEmpty) return frame(empty);
  return (
    <RenderBoundary
      fallback={(reset) =>
        frame(
          failed(() => {
            reset();
            onRetry?.();
          }),
        )
      }
    >
      {children}
    </RenderBoundary>
  );
}

const GRAINS: { value: Grain; label: string }[] = [
  { value: "month", label: "Month" },
  { value: "quarter", label: "Quarter" },
  { value: "year", label: "Year" },
  { value: "custom", label: "Custom" },
];

/**
 * Month / Quarter / Year / Custom with ‹ period › stepping and an optional compare switch.
 * Used by overviews (S07 S08 S19 S26 S38), S15 statement, S16 commissions, S46 P&L.
 */
export function PeriodBar({
  value,
  onChange,
  compare,
  onCompareChange,
  grains = ["month", "quarter", "year", "custom"],
  extra,
  className,
}: {
  value: PeriodValue;
  onChange: (v: PeriodValue) => void;
  compare?: boolean;
  onCompareChange?: (v: boolean) => void;
  grains?: Grain[];
  /** Extra filters on the right (department, account). */
  extra?: ReactNode;
  className?: string;
}) {
  const custom = value.grain === "custom";
  return (
    <div
      className={cn("flex flex-wrap items-center gap-2 md:gap-3", className)}
    >
      <SegmentedControl
        aria-label="Period type"
        value={value.grain}
        onChange={(grain) => onChange({ ...value, grain })}
        segments={GRAINS.filter((g) => grains.includes(g.value))}
      />
      {custom ? (
        <DateRangePicker
          value={
            value.from && value.to
              ? { from: parseISO(value.from), to: parseISO(value.to) }
              : undefined
          }
          onChange={(r) =>
            onChange({
              ...value,
              from: r?.from ? format(r.from, "yyyy-MM-dd") : undefined,
              to: r?.to
                ? format(r.to, "yyyy-MM-dd")
                : r?.from
                  ? format(r.from, "yyyy-MM-dd")
                  : undefined,
            })
          }
        />
      ) : (
        <div className="flex items-center rounded-control border border-line bg-surface shadow-xs">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Previous period"
            onClick={() => onChange(shiftPeriod(value, -1))}
          >
            <ChevronLeftIcon />
          </Button>
          <span
            aria-live="polite"
            className="min-w-24 px-1 text-center text-sm font-medium tabular-nums"
          >
            {periodLabel(value)}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Next period"
            onClick={() => onChange(shiftPeriod(value, 1))}
          >
            <ChevronRightIcon />
          </Button>
        </div>
      )}
      {onCompareChange ? (
        <label className="flex items-center gap-2 text-sm text-ink-3">
          <Switch checked={compare} onCheckedChange={onCompareChange} />
          Compare to previous
        </label>
      ) : null}
      {extra ? (
        <div className="flex flex-wrap items-center gap-2 md:ml-auto">
          {extra}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Overview / dashboard page: header, PeriodBar, KPI row, then a 12-column grid of panels
 * (`OverviewPage.Item span`). Each panel wraps its data in PanelBoundary so it loads and
 * fails on its own. Used by S07 S08 S19 S26 S38.
 */
export function OverviewPage({
  header,
  period,
  kpis,
  children,
}: {
  header: ReactNode;
  period?: ReactNode;
  kpis?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5 md:gap-6">
      {header}
      {period}
      <DashboardGrid kpis={kpis}>{children}</DashboardGrid>
    </div>
  );
}
OverviewPage.Item = DashboardGrid.Item;
