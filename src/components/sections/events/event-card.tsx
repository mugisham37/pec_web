"use client";

import {
  AlarmClockIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  Clock3Icon,
  FileWarningIcon,
  MapPinIcon,
  TrendingDownIcon,
  TrendingUpIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { ActionMenu } from "@/components/ui/action-menu";
import { Chip } from "@/components/ui/chip";
import { Skeleton } from "@/components/ui/skeleton";
import type { EventRow } from "@/data/api/events";
import { daysBetween, today } from "@/data/clock";
import { EVENT_TYPE_LABEL } from "@/data/selectors";
import { formatCompactRWF, formatSignedRWF } from "@/lib/format";
import { toneText } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { useEventActions } from "./event-actions";
import {
  EVENT_STATUS_LABEL,
  EventPoster,
  EventStatusBadge,
  eventWhen,
  splitOf,
  TicketSplitBar,
} from "./parts";

/** Footer signal, most urgent first: alert > profit (completed) > countdown (S20 §8). */
function footerSignal(r: EventRow): {
  tone: "warning" | "success" | "danger" | "neutral";
  icon: ReactNode;
  text: string;
  href?: string;
  cta?: string;
} {
  const { event: e, alert, summary } = r;
  const slug = `/events/${e.slug}`;
  if (alert?.kind === "slow-sales")
    return {
      tone: "warning",
      icon: <TrendingDownIcon />,
      text: alert.text,
      href: `${slug}/sales`,
      cta: "Boost sales",
    };
  if (r.contractPending)
    return {
      tone: "warning",
      icon: <FileWarningIcon />,
      text: "Venue contract pending",
    };
  if (e.status === "completed" || e.status === "closed")
    return {
      tone: summary.profit >= 0 ? "success" : "danger",
      icon: summary.profit >= 0 ? <TrendingUpIcon /> : <TrendingDownIcon />,
      text: `${e.status === "completed" ? "Profit so far" : "Profit"} ${formatSignedRWF(summary.profit)}`,
    };
  if (e.status === "cancelled")
    return { tone: "neutral", icon: <Clock3Icon />, text: "Cancelled" };
  const days = daysBetween(today(), e.startsAt.slice(0, 10));
  if (alert?.kind === "sold-out")
    return { tone: "success", icon: <CheckCircle2Icon />, text: "Sold out" };
  return {
    tone: "neutral",
    icon: <AlarmClockIcon />,
    text: days <= 0 ? "Today" : `${days} day${days === 1 ? "" : "s"} to go`,
  };
}

/** S20 grid tile. The title is the one link (stretched); the menu sits above it. */
export function EventCard({ row }: { row: EventRow }) {
  const { event: e, summary: s, alert } = row;
  const [items, modals] = useEventActions(e, {
    sold: s.sold,
    refundTotal: s.revenue,
    include: ["open", "report"],
  });
  const sig = footerSignal(row);
  const notOnSale = e.status === "planning";
  const overSpent = s.budget > 0 && s.cost > s.budget;
  const when = eventWhen(e.startsAt);
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-card border border-line bg-surface shadow-xs transition-shadow focus-within:ring-2 focus-within:ring-brand-ring hover:shadow-raised">
      <EventPoster
        event={e}
        className="max-sm:[&_.aspect-video]:aspect-[2/1]"
        sizes="(max-width: 640px) 100vw, 420px"
      >
        <div className="absolute inset-x-3 top-3 flex items-start justify-between gap-2">
          <EventStatusBadge
            status={e.status}
            alert={alert}
            className="[&>span]:bg-surface/95 [&>span]:shadow-xs [&>span]:backdrop-blur"
          />
          {items.length ? (
            <div className="relative z-10 rounded-control bg-surface/95 shadow-xs backdrop-blur">
              <ActionMenu items={items} label={`Actions for ${e.name}`} />
            </div>
          ) : null}
        </div>
        <Chip
          tone="outline"
          className="absolute right-3 bottom-3 bg-ink/70 text-white backdrop-blur"
        >
          {EVENT_TYPE_LABEL[e.type]}
        </Chip>
      </EventPoster>
      <div className="flex flex-1 flex-col gap-3 p-4 max-sm:p-3">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold max-sm:text-[15px]">
            <Link
              href={`/events/${e.slug}`}
              aria-label={`${e.name}, ${new Date(e.startsAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "Africa/Kigali" })}, ${EVENT_STATUS_LABEL[e.status]}`}
              className="outline-none after:absolute after:inset-0 after:rounded-[inherit] after:content-[''] focus-visible:after:outline-2 focus-visible:after:outline-brand-ink"
            >
              {e.name}
            </Link>
          </h3>
          <p className="mt-0.5 flex min-w-0 items-center gap-1 truncate text-[13px] text-ink-4">
            <Clock3Icon className="size-3.5 shrink-0" /> {when}
            <MapPinIcon className="ml-1.5 size-3.5 shrink-0" />{" "}
            <span className="truncate">{e.venue}</span>
          </p>
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between text-[13px]">
            <span className="text-ink-3">Tickets</span>
            <span className="font-semibold tabular-nums">
              {notOnSale ? (
                <span className="font-normal text-ink-4">
                  Not on sale yet · {e.capacity.toLocaleString("en-US")}{" "}
                  capacity
                </span>
              ) : (
                `${s.sold.toLocaleString("en-US")} / ${s.capacity.toLocaleString("en-US")} sold`
              )}
            </span>
          </div>
          <TicketSplitBar
            categories={splitOf(s, today())}
            showLegend={!notOnSale}
          />
        </div>
        {!notOnSale ? (
          <dl className="grid grid-cols-3 divide-x divide-divider border-t border-divider pt-3 text-center text-[13px]">
            <div>
              <dt className="text-xs text-ink-4">Revenue</dt>
              <dd className="font-semibold tabular-nums">
                {formatCompactRWF(s.revenue)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-4">Budget</dt>
              <dd className="font-semibold tabular-nums">
                {formatCompactRWF(s.budget)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-ink-4">Spent</dt>
              <dd
                className={cn(
                  "font-semibold tabular-nums",
                  overSpent && "text-danger",
                )}
              >
                {formatCompactRWF(s.cost)}
              </dd>
            </div>
          </dl>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-2 border-t border-divider pt-3 text-[13px]">
          <span
            className={cn(
              "inline-flex min-w-0 items-center gap-1.5 truncate font-medium [&_svg]:size-3.5 [&_svg]:shrink-0",
              sig.tone === "neutral" ? "text-ink-3" : toneText[sig.tone],
            )}
          >
            {sig.icon}
            {sig.text}
          </span>
          {sig.href ? (
            <Link
              href={sig.href}
              className="relative z-10 inline-flex shrink-0 items-center gap-1 font-medium text-brand-ink hover:underline"
            >
              {sig.cta} <ArrowRightIcon className="size-3.5" />
            </Link>
          ) : (
            <span
              aria-hidden
              className="inline-flex shrink-0 items-center gap-1 font-medium text-brand-ink"
            >
              Open <ArrowRightIcon className="size-3.5" />
            </span>
          )}
        </div>
      </div>
      {modals}
    </article>
  );
}

export function EventCardSkeleton() {
  return (
    <div
      className="overflow-hidden rounded-card border border-line bg-surface shadow-xs"
      aria-hidden
    >
      <Skeleton className="aspect-video w-full rounded-none" />
      <div className="flex flex-col gap-3 p-4">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  );
}
