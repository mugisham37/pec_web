"use client";

import {
  ArrowRightIcon,
  Building2Icon,
  CalendarClockIcon,
  CheckCircle2Icon,
  CircleDashedIcon,
  CloudOffIcon,
  CloudUploadIcon,
  DownloadIcon,
  FileWarningIcon,
  FileTextIcon,
  LockIcon,
  ReceiptIcon,
  SmartphoneIcon,
  StoreIcon,
  TicketIcon,
  TrendingDownIcon,
  WifiIcon,
  XCircleIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Chip } from "@/components/ui/chip";
import { DeltaChip } from "@/components/ui/indicators";
import { StockImage } from "@/components/ui/stock-image";
import { now } from "@/data/clock";
import { imageFor } from "@/data/media";
import type { ChannelRow, EventAlert, EventSummary } from "@/data/selectors";
import { percentShares } from "@/data/selectors";
import type { Event, TicketType } from "@/domain/events";
import { formatCompactRWF, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Category colours by display order: orange, navy, blue, teal, sand (one source for bar, legend, chart). */
export const CATEGORY_COLORS = [
  "var(--viz-1)",
  "var(--viz-2)",
  "var(--viz-3)",
  "var(--viz-4)",
  "var(--viz-5)",
] as const;
export const categoryColor = (i: number) =>
  CATEGORY_COLORS[i % CATEGORY_COLORS.length]!;

const STATUS: Record<
  Event["status"],
  {
    label: string;
    tone: "success" | "warning" | "danger" | "info" | "neutral" | "brand";
    icon: LucideIcon | null;
  }
> = {
  planning: { label: "Planning", tone: "neutral", icon: CircleDashedIcon },
  "on-sale": { label: "On sale", tone: "success", icon: null },
  completed: { label: "Completed", tone: "info", icon: CheckCircle2Icon },
  closed: { label: "Closed", tone: "neutral", icon: LockIcon },
  postponed: { label: "Postponed", tone: "warning", icon: CalendarClockIcon },
  cancelled: { label: "Cancelled", tone: "danger", icon: XCircleIcon },
};
export const EVENT_STATUS_LABEL = Object.fromEntries(
  Object.entries(STATUS).map(([k, v]) => [k, v.label]),
) as Record<Event["status"], string>;

/** Lifecycle status (icon + word + colour); a derived alert ("Slow sales", "Sold out") shows as a second chip. */
export function EventStatusBadge({
  status,
  alert,
  className,
}: {
  status: Event["status"];
  alert?: EventAlert;
  className?: string;
}) {
  const s = STATUS[status];
  const Icon = s.icon;
  return (
    <span
      className={cn("inline-flex flex-wrap items-center gap-1.5", className)}
    >
      <Chip tone={s.tone} dot={!Icon}>
        {Icon ? <Icon className="size-3" aria-hidden /> : null}
        {s.label}
      </Chip>
      {alert && (alert.kind === "slow-sales" || alert.kind === "sold-out") ? (
        <Chip tone={alert.tone === "success" ? "success" : "warning"}>
          {alert.kind === "slow-sales" ? (
            <TrendingDownIcon className="size-3" aria-hidden />
          ) : (
            <CheckCircle2Icon className="size-3" aria-hidden />
          )}
          {alert.kind === "slow-sales" ? "Slow sales" : "Sold out"}
        </Chip>
      ) : null}
    </span>
  );
}

export type SplitCategory = {
  name: string;
  sold: number;
  quantity: number;
  ended?: boolean;
};
/**
 * Sold vs planned per category on one bar: each category owns a slice the width of its quantity,
 * filled to its sold share in its own colour. Legend dots use the same colours.
 */
export function TicketSplitBar({
  categories,
  showLegend = true,
  compact,
  className,
}: {
  categories: SplitCategory[];
  showLegend?: boolean;
  compact?: boolean;
  className?: string;
}) {
  const total = categories.reduce((n, c) => n + c.quantity, 0) || 1;
  const sold = categories.reduce((n, c) => n + c.sold, 0);
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div
        role="img"
        aria-label={`${sold} of ${total} tickets sold: ${categories.map((c) => `${c.name} ${c.sold} of ${c.quantity}`).join(", ")}`}
        className={cn(
          "flex w-full gap-0.5 overflow-hidden rounded-full bg-sunken",
          compact ? "h-1.5" : "h-2",
        )}
      >
        {categories.map((c, i) => (
          <span
            key={c.name + i}
            className="relative h-full"
            style={{
              width: `${(c.quantity / total) * 100}%`,
              background: `color-mix(in oklab, ${categoryColor(i)} 18%, transparent)`,
            }}
          >
            <span
              className="absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${c.quantity ? Math.min(1, c.sold / c.quantity) * 100 : 0}%`,
                background: categoryColor(i),
              }}
            />
          </span>
        ))}
      </div>
      {showLegend ? (
        <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-3">
          {categories.map((c, i) => (
            <li
              key={c.name + i}
              className="inline-flex items-center gap-1.5 tabular-nums"
            >
              <span
                aria-hidden
                className="size-2 rounded-full"
                style={{ background: categoryColor(i) }}
              />
              {c.name} {c.sold}/{c.quantity}
              {c.ended ? <span className="text-ink-5">(ended)</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
export const splitOf = (
  summary: EventSummary,
  today: string,
): SplitCategory[] =>
  summary.byType.map((b) => ({
    name: b.ticketType.name,
    sold: b.sold,
    quantity: b.ticketType.quantity,
    ended: b.ticketType.salesEnd < today,
  }));

/** Poster with the month/day tile overlaid bottom-left. */
export function EventPoster({
  event,
  ratio = "16/9",
  children,
  className,
  sizes,
  priority,
}: {
  event: Pick<Event, "id" | "name" | "startsAt">;
  ratio?: "16/9" | "4/3" | "1/1" | "fill";
  children?: ReactNode;
  className?: string;
  sizes?: string;
  priority?: boolean;
}) {
  const d = new Date(event.startsAt);
  return (
    <div className={cn("relative overflow-hidden", className)}>
      <StockImage
        src={imageFor("events", event.id)}
        alt={`${event.name} poster`}
        ratio={ratio}
        sizes={sizes}
        priority={priority}
      />
      <span className="absolute bottom-3 left-3 flex min-w-11 flex-col items-center rounded-[10px] bg-surface/95 px-2 py-1 leading-none shadow-xs backdrop-blur">
        <span className="text-[10px] font-semibold tracking-wide text-brand-ink uppercase">
          {d.toLocaleDateString("en-GB", {
            month: "short",
            timeZone: "Africa/Kigali",
          })}
        </span>
        <span className="text-lg font-semibold tabular-nums">
          {d.toLocaleDateString("en-GB", {
            day: "numeric",
            timeZone: "Africa/Kigali",
          })}
        </span>
      </span>
      {children}
    </div>
  );
}

/** "Sun 27 Dec · 19:00" from the ISO date (weekday derived, never typed). */
export function eventWhen(iso: string, withYear = false) {
  return new Date(iso)
    .toLocaleString("en-GB", {
      weekday: "short",
      day: "numeric",
      month: "short",
      ...(withYear && { year: "numeric" }),
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Africa/Kigali",
    })
    .replace(",", "")
    .replace(/ (\d{2}:\d{2})$/, " · $1");
}

/** Rows of budget vs actual bars; over-budget rows show actual in danger + delta. */
export function BudgetVsActualList({
  lines,
  footer,
}: {
  lines: { label: string; budget: number; actual: number; note?: string }[];
  footer?: ReactNode;
}) {
  const max = Math.max(1, ...lines.map((l) => Math.max(l.budget, l.actual)));
  return (
    <div className="flex flex-col gap-2.5">
      <ul className="flex flex-col gap-2">
        {lines.map((l) => {
          const over = l.budget > 0 && l.actual > l.budget;
          return (
            <li
              key={l.label}
              className="grid grid-cols-[minmax(0,8.5rem)_1fr_auto] items-center gap-3 text-[13px]"
            >
              <span className="truncate text-ink-3">{l.label}</span>
              <span className="relative h-2 rounded-full bg-sunken" aria-hidden>
                <span
                  className="absolute inset-y-0 left-0 rounded-full bg-[var(--viz-muted)]"
                  style={{ width: `${(l.budget / max) * 100}%` }}
                />
                <span
                  className={cn(
                    "absolute inset-y-0 left-0 rounded-full",
                    over ? "bg-danger" : "bg-[var(--viz-1)]",
                  )}
                  style={{ width: `${(l.actual / max) * 100}%` }}
                />
              </span>
              <span className="flex items-center justify-end gap-1.5 text-right tabular-nums">
                <span className={cn(over && "font-semibold text-danger")}>
                  {formatCompactRWF(l.actual)}
                </span>
                <span className="text-ink-5">
                  / {formatCompactRWF(l.budget)}
                </span>
                {over ? (
                  <DeltaChip
                    value={(l.actual - l.budget) / l.budget}
                    goodWhenUp={false}
                  />
                ) : l.actual === 0 && l.budget ? (
                  <span className="text-xs text-ink-5">
                    {l.note ?? "Not yet invoiced"}
                  </span>
                ) : null}
              </span>
              <span className="sr-only">{`${l.label}: ${formatRWF(l.actual)} spent of ${formatRWF(l.budget)} budget${over ? ", over budget" : ""}`}</span>
            </li>
          );
        })}
      </ul>
      {footer ? (
        <div className="border-t border-divider pt-2 text-center text-xs text-ink-4">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

export type InboxItem = {
  id: string;
  icon: ReactNode;
  tone: "warning" | "danger" | "info" | "brand";
  text: ReactNode;
  actionLabel: string;
  href?: string;
  onAction?: () => void;
};
const toneBox = {
  warning: "bg-warning-tint text-warning",
  danger: "bg-danger-tint text-danger",
  info: "bg-info-tint text-info",
  brand: "bg-brand-tint text-brand-ink",
};
/** "Needs your action": icon · one line · verb link. */
export function ActionInbox({
  items,
  empty = "You're all caught up.",
}: {
  items: InboxItem[];
  empty?: ReactNode;
}) {
  if (!items.length) return <p className="py-4 text-sm text-ink-4">{empty}</p>;
  return (
    <ul className="divide-y divide-divider">
      {items.map((i) => (
        <li key={i.id} className="flex items-center gap-3 py-2.5 text-[13px]">
          <span
            className={cn(
              "grid size-8 shrink-0 place-items-center rounded-control [&_svg]:size-4",
              toneBox[i.tone],
            )}
          >
            {i.icon}
          </span>
          <span className="min-w-0 flex-1 text-ink-2">{i.text}</span>
          {i.href ? (
            <Link
              href={i.href}
              className="inline-flex shrink-0 items-center gap-1 font-medium text-brand-ink hover:underline"
            >
              {i.actionLabel} <ArrowRightIcon className="size-3.5" />
            </Link>
          ) : (
            <button
              type="button"
              onClick={i.onAction}
              className="inline-flex shrink-0 items-center gap-1 font-medium text-brand-ink hover:underline"
            >
              {i.actionLabel} <ArrowRightIcon className="size-3.5" />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

const CHANNEL_ICON: Record<ChannelRow["channel"], ReactNode> = {
  "box-office": <StoreIcon />,
  online: <WifiIcon />,
  "momo-link": <SmartphoneIcon />,
  agent: <SmartphoneIcon />,
  corporate: <Building2Icon />,
  imported: <DownloadIcon />,
  comp: <TicketIcon />,
};
/** Tickets and money per channel; shares add up to 100%. */
export function ChannelBreakdown({
  rows,
  footnote,
  showAmount = true,
}: {
  rows: ChannelRow[];
  footnote?: ReactNode;
  showAmount?: boolean;
}) {
  if (!rows.length)
    return (
      <p className="py-4 text-sm text-ink-4">No ticket sales in this period.</p>
    );
  const shares = percentShares(rows.map((r) => r.count));
  const max = Math.max(...rows.map((r) => r.count));
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2.5">
        {rows.map((r, i) => (
          <li
            key={r.channel}
            className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-1 text-[13px]"
          >
            <span className="grid size-7 place-items-center rounded-control bg-subtle text-ink-3 [&_svg]:size-3.5">
              {CHANNEL_ICON[r.channel]}
            </span>
            <span className="min-w-0">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-ink-2">{r.label}</span>
                <span className="tabular-nums">
                  <strong className="font-semibold">
                    {r.count.toLocaleString("en-US")}
                  </strong>{" "}
                  <span className="text-ink-4">· {shares[i]}%</span>
                </span>
              </span>
              <span
                className="mt-1 block h-1.5 rounded-full bg-sunken"
                aria-hidden
              >
                <span
                  className="block h-full rounded-full bg-[var(--viz-2)]"
                  style={{ width: `${(r.count / max) * 100}%` }}
                />
              </span>
            </span>
            {showAmount ? (
              <span className="w-14 text-right font-medium tabular-nums">
                {formatCompactRWF(r.amount)}
              </span>
            ) : (
              <span />
            )}
          </li>
        ))}
      </ul>
      {footnote ? (
        <p className="pt-1 text-center text-xs text-ink-4">{footnote}</p>
      ) : null}
    </div>
  );
}

/** Offline / syncing / online pill for the door and box office. Offline is loud (warning). */
export function OfflineSyncBadge({
  online,
  queued,
  syncing,
}: {
  online: boolean;
  queued: number;
  syncing?: boolean;
}) {
  if (!online)
    return (
      <Chip tone="warning" role="status">
        <CloudOffIcon className="size-3" aria-hidden /> Offline
        {queued ? ` · ${queued} queued` : ""}
      </Chip>
    );
  if (syncing || queued)
    return (
      <Chip tone="info" role="status">
        <CloudUploadIcon className="size-3" aria-hidden /> Syncing {queued}
      </Chip>
    );
  return (
    <Chip tone="success" dot role="status">
      Online
    </Chip>
  );
}

/** "6 d 4 h 21 min" countdown tiles (compact one-liner on phones), "Live now" or "Ended". */
export function CountdownTiles({
  startsAt,
  endsAt,
  live,
}: {
  startsAt: string;
  endsAt: string;
  live?: ReactNode;
}) {
  const t = now().getTime();
  if (t >= Date.parse(endsAt)) return <Chip tone="neutral">Ended</Chip>;
  if (t >= Date.parse(startsAt))
    return (
      <Chip tone="success" dot>
        {live ?? "Live now"}
      </Chip>
    );
  const ms = Date.parse(startsAt) - t;
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  const parts = [
    [d, "days"],
    [h, "hrs"],
    [m, "min"],
  ] as const;
  return (
    <>
      <p className="text-sm font-medium text-ink-2 md:hidden">
        Starts in {d} d {h} h
      </p>
      <div
        className="flex gap-2 max-md:hidden"
        role="timer"
        aria-label={`Starts in ${d} days ${h} hours ${m} minutes`}
      >
        {parts.map(([v, l]) => (
          <span
            key={l}
            className="flex w-14 flex-col items-center rounded-control border border-line bg-surface py-1.5 shadow-xs"
          >
            <span className="text-lg leading-tight font-semibold tabular-nums">
              {String(v).padStart(2, "0")}
            </span>
            <span className="text-[11px] text-ink-4">{l}</span>
          </span>
        ))}
      </div>
    </>
  );
}

/** File list for an event (posters, receipts, contracts). */
export function DocumentIcon({ name }: { name: string }) {
  return name.toLowerCase().startsWith("receipt") ? (
    <ReceiptIcon className="size-4 text-ink-4" />
  ) : name.includes("missing") ? (
    <FileWarningIcon className="size-4 text-warning" />
  ) : (
    <FileTextIcon className="size-4 text-ink-4" />
  );
}

export const ticketsLeft = (t: TicketType, sold: number) =>
  Math.max(0, t.quantity - sold);
