"use client";

import {
  animate,
  useInView,
  useMotionValue,
  useReducedMotion,
  useTransform,
  motion,
} from "motion/react";
import { ArrowRightIcon, MinusIcon, EqualIcon } from "lucide-react";
import Link from "next/link";
import { Children, Fragment, useEffect, useRef, type ReactNode } from "react";
import { PixelMark } from "@/components/ui/identity";
import { Sparkline } from "@/components/ui/sparkline";
import { formatRWF } from "@/lib/format";
import { hoverLift } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Base card surface: white, radius 16, hairline border. Everything card-shaped starts here. */
export function Panel({
  title,
  icon,
  action,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      className={cn(
        "@container rounded-card border border-line bg-surface shadow-xs",
        className,
      )}
    >
      {title ? (
        <header className="flex items-center gap-2.5 px-5 pt-4 pb-2">
          {icon ? (
            <span className="text-ink-4 [&_svg]:size-4">{icon}</span>
          ) : (
            <PixelMark />
          )}
          <h2 className="flex-1 text-[15px] font-semibold">{title}</h2>
          {action}
        </header>
      ) : null}
      <div className={cn("px-5 pb-5", !title && "pt-5", bodyClassName)}>
        {children}
      </div>
    </section>
  );
}

/**
 * Shows the final value on the server and first paint. Only a value that starts off-screen
 * counts up, once, as it scrolls into view; reduced motion never animates.
 */
export function NumberTicker({
  value,
  format = formatRWF,
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true });
  const reduced = useReducedMotion();
  const mv = useMotionValue(value);
  const text = useTransform(mv, (v) => format(Math.round(v)));
  // "pending" = was below the fold at mount, so it may count up when it appears.
  const phase = useRef<"init" | "pending" | "done">("init");
  useEffect(() => {
    if (phase.current !== "init") return;
    const r = ref.current?.getBoundingClientRect();
    const visible = !r || (r.top < window.innerHeight && r.bottom > 0);
    phase.current = visible || reduced ? "done" : "pending";
    if (phase.current === "pending") mv.set(0);
  }, [mv, reduced]);
  useEffect(() => {
    if (phase.current === "pending" && inView) {
      phase.current = "done";
      const c = animate(mv, value, { duration: 0.8, ease: [0.2, 0, 0, 1] });
      return () => c.stop();
    }
    if (phase.current === "done") mv.set(value);
  }, [inView, value, mv]);
  return <motion.span ref={ref}>{text}</motion.span>;
}

/** KPI card (S38 row): icon · label · big value · delta · sparkline or bar. */
export function KpiCard({
  label,
  value,
  format,
  unit,
  icon,
  delta,
  sub,
  trend,
  trendColor,
  footer,
  tone,
  href,
  valueTitle,
  selected,
  onSelect,
}: {
  label: ReactNode;
  value: number | string;
  /** Full value on hover when the shown one is compact ("48,200,000 RWF"). */
  valueTitle?: string;
  format?: (n: number) => string;
  unit?: string;
  icon?: ReactNode;
  delta?: ReactNode;
  sub?: ReactNode;
  trend?: number[];
  trendColor?: string;
  footer?: ReactNode;
  tone?: "success" | "warning" | "danger" | "info" | "neutral";
  href?: string;
  /** Clickable tile (filter tiles, S60): selected draws a ring and sets aria-pressed. */
  selected?: boolean;
  onSelect?: () => void;
}) {
  const interactive = Boolean(href || onSelect);
  const body = (
    <motion.div
      {...(interactive ? hoverLift : {})}
      className={cn(
        "@container flex h-full flex-col gap-2 rounded-card border border-line bg-surface p-4 shadow-xs transition-shadow md:p-5",
        interactive && "hover:shadow-raised",
        tone === "success" && "border-success/30 bg-success-tint/40",
        tone === "warning" && "border-warning/30 bg-warning-soft",
        tone === "danger" && "border-danger/30 bg-danger-soft",
        tone === "info" && "border-info/25 bg-info-tint/40",
        selected && "ring-2 ring-brand ring-offset-2 ring-offset-canvas",
      )}
    >
      <div className="flex items-center gap-3">
        {icon ? (
          <span className="grid size-9 shrink-0 place-items-center rounded-control border border-line bg-subtle text-ink-3 shadow-xs [&_svg]:size-4">
            {icon}
          </span>
        ) : null}
        <span className="text-[13px] text-ink-3">{label}</span>
      </div>
      {/* Wraps the sparkline under the figures when the card is narrow, so it never squeezes them. */}
      <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1">
          {/* Shrinks with the card (container units) so big values never truncate. */}
          <div title={valueTitle} className="text-[clamp(1.125rem,9cqi,1.75rem)] leading-tight font-semibold tracking-tight whitespace-nowrap text-ink tabular-nums">
            {typeof value === "number" ? (
              <NumberTicker value={value} format={format} />
            ) : (
              value
            )}
            {unit ? (
              <span className="ml-1 text-base font-medium text-ink-4">
                {unit}
              </span>
            ) : null}
          </div>
          {delta || sub ? (
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-4">
              {delta}
              {sub}
            </div>
          ) : null}
        </div>
        {trend ? (
          <Sparkline data={trend} color={trendColor} className="shrink-0" />
        ) : null}
      </div>
      {footer}
    </motion.div>
  );
  if (onSelect)
    return (
      <button
        type="button"
        aria-pressed={selected ?? false}
        onClick={onSelect}
        className="block h-full w-full rounded-card text-left focus-visible:outline-offset-4"
      >
        {body}
      </button>
    );
  return href ? (
    <Link
      href={href}
      className="block h-full rounded-card focus-visible:outline-offset-4"
    >
      {body}
    </Link>
  ) : (
    body
  );
}

/** 4-up KPI row → 2-up on tablet → 1-up on phone. */
export function KpiRow({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Joined stat cells, optionally with operators between them:
 * "Output VAT − Input VAT = Payable" (S49), "Statement − Outstanding = Adjusted" (S43).
 */
export function SummaryStrip({
  children,
  operators,
  highlightLast,
  className,
}: {
  children: ReactNode;
  operators?: ("minus" | "equals" | null)[];
  highlightLast?: boolean;
  className?: string;
}) {
  const items = Children.toArray(children);
  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-card border border-line bg-surface shadow-xs md:flex-row",
        className,
      )}
    >
      {items.map((child, i) => {
        const op = operators?.[i - 1];
        return (
          <Fragment key={i}>
            {i > 0 ? (
              <div className="flex items-center justify-center border-line max-md:border-t md:border-l md:px-1">
                {op === "minus" ? (
                  <MinusIcon className="size-5 text-ink-4" />
                ) : op === "equals" ? (
                  <EqualIcon className="size-5 text-ink-4" />
                ) : null}
              </div>
            ) : null}
            <div
              className={cn(
                "flex-1 px-5 py-4",
                highlightLast && i === items.length - 1 && "bg-brand-tint",
              )}
            >
              {child}
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}

/** Card with a short list and a "View all →" link (Needs your decision, Recent exports). */
export function ListCard({
  title,
  icon,
  count,
  viewAllHref,
  viewAllLabel = "View all",
  children,
  className,
}: {
  title: ReactNode;
  icon?: ReactNode;
  count?: number;
  viewAllHref?: string;
  viewAllLabel?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          {title}
          {count !== undefined ? (
            <span className="rounded-[6px] border border-line bg-sunken px-1.5 text-xs font-medium text-ink-4 tabular-nums">
              {count}
            </span>
          ) : null}
        </span>
      }
      icon={icon}
      className={className}
    >
      <div className="divide-y divide-divider">{children}</div>
      {viewAllHref ? (
        <Link
          href={viewAllHref}
          className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline"
        >
          {viewAllLabel} <ArrowRightIcon className="size-4" />
        </Link>
      ) : null}
    </Panel>
  );
}

/** Label/value list inside a card (key terms, details). */
export function DetailGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <dl className={cn("divide-y divide-divider", className)}>{children}</dl>
  );
}

/** Responsive gallery grid (reports, products, properties): 1 → 2 → 3 → 4 columns. */
export function CardGrid({
  children,
  min = 260,
  className,
}: {
  children: ReactNode;
  min?: number;
  className?: string;
}) {
  return (
    <div
      className={cn("grid gap-4", className)}
      style={{
        gridTemplateColumns: `repeat(auto-fill, minmax(min(${min}px, 100%), 1fr))`,
      }}
    >
      {children}
    </div>
  );
}

/** Gallery card: preview area on top, title/meta/footer below (ReportCard, ProductCard, PropertyCard…). */
export function MediaCard({
  preview,
  title,
  description,
  footer,
  href,
  actions,
}: {
  preview: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  footer?: ReactNode;
  href?: string;
  /** Shown on hover over the preview (Open / Schedule). */
  actions?: ReactNode;
}) {
  const inner = (
    <motion.article
      {...hoverLift}
      className="group flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-xs hover:shadow-raised"
    >
      <div className="relative h-28 overflow-hidden border-b border-line bg-sunken">
        {preview}
        {actions ? (
          <div className="absolute inset-x-0 top-2 flex justify-end gap-2 px-2 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100">
            {actions}
          </div>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="text-[15px] font-semibold">{title}</h3>
        {description ? (
          <p className="line-clamp-2 text-xs text-ink-4">{description}</p>
        ) : null}
        {footer ? (
          <div className="mt-auto flex items-center gap-2 pt-3 text-xs text-ink-4">
            {footer}
          </div>
        ) : null}
      </div>
    </motion.article>
  );
  return href ? (
    <Link href={href} className="block h-full rounded-card">
      {inner}
    </Link>
  ) : (
    inner
  );
}
