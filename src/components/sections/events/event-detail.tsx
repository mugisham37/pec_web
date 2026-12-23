"use client";

import {
  CalendarIcon,
  ImagesIcon,
  MapPinIcon,
  PencilIcon,
  ScanLineIcon,
  TicketIcon,
  UserRoundIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useState, type ReactNode } from "react";
import { useCan } from "@/components/auth/session";
import { Modal } from "@/components/blocks/overlays";
import { ErrorState, NoAccess } from "@/components/blocks/states";
import { DetailPage } from "@/components/sections/scaffold/detail-page";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { MonoRef } from "@/components/ui/money";
import { Banner } from "@/components/ui/feedback";
import { PeopleStack } from "@/components/ui/identity";
import { Skeleton } from "@/components/ui/skeleton";
import { StockImage } from "@/components/ui/stock-image";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { eventsApi, useQuery, type ApiError } from "@/data/api";
import type { EventDetail } from "@/data/api/events";
import { now } from "@/data/clock";
import { galleryFor } from "@/data/media";
import {
  doorsAt,
  EVENT_TYPE_LABEL,
  eventPhase,
  eventTime,
} from "@/data/selectors";
import type { Event } from "@/domain/events";
import { errorText } from "@/lib/feedback";
import {
  formatCompactRWF,
  formatDate,
  formatPercent,
  formatRWF,
  formatSignedRWF,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import { ProgressRing } from "@/components/ui/progress-ring";
import { useEventActions } from "./event-actions";
import { CountdownTiles, EventPoster, EventStatusBadge } from "./parts";

/** "Sun 27 Dec 2026 · 19:00 – 23:30 (doors 18:00)". */
export function eventDateLine(e: Pick<Event, "startsAt" | "endsAt">) {
  const d = new Date(e.startsAt).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Kigali",
  });
  return `${d} · ${eventTime(e.startsAt)} – ${eventTime(e.endsAt)} (doors ${eventTime(doorsAt(e))})`;
}

function PhotosModal({
  event,
  onClose,
}: {
  event: Event;
  onClose: () => void;
}) {
  const photos = galleryFor("events", event.id, 4);
  const [i, setI] = useState(0);
  return (
    <Modal
      open
      size="lg"
      onOpenChange={(o) => !o && onClose()}
      title={`${event.name} · photo ${i + 1} of ${photos.length}`}
    >
      <div className="flex flex-col gap-3">
        <div className="overflow-hidden rounded-card">
          <StockImage
            src={photos[i]}
            alt={`${event.name} photo ${i + 1}`}
            ratio="16/9"
            sizes="780px"
          />
        </div>
        <div className="flex gap-2">
          {photos.map((p, k) => (
            <button
              key={p}
              type="button"
              aria-label={`Photo ${k + 1}`}
              aria-current={k === i}
              onClick={() => setI(k)}
              className={cn(
                "w-20 overflow-hidden rounded-control ring-offset-2",
                k === i && "ring-2 ring-brand",
              )}
            >
              <StockImage src={p} alt="" ratio="4/3" sizes="80px" />
            </button>
          ))}
        </div>
      </div>
    </Modal>
  );
}

/**
 * S22/S25 event header: poster (status, date tile, photos), type/status/ref chips, title, date ·
 * venue · organizer, countdown, team and actions. `variant="report"` swaps countdown for the report KPIs.
 */
export function EventHeader({
  d,
  actions,
  kpis,
  chips,
  compact,
}: {
  d: Pick<EventDetail, "event" | "summary" | "alert" | "team" | "organizer">;
  /** Phone, on a sub-tab: no poster, so the tab content is above the fold. */
  compact?: boolean;
  actions?: ReactNode;
  kpis?: ReactNode;
  chips?: ReactNode;
}) {
  const e = d.event;
  const [photos, setPhotos] = useState(false);
  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-start">
      <EventPoster
        event={e}
        className={cn(
          compact && "max-md:hidden",
          "w-full shrink-0 rounded-card md:w-[320px] max-lg:md:w-[240px]",
        )}
        sizes="(max-width: 768px) 100vw, 320px"
        priority
      >
        <span className="absolute top-3 left-3">
          <EventStatusBadge
            status={e.status}
            className="[&>span]:bg-surface/95 [&>span]:shadow-xs"
          />
        </span>
        <button
          type="button"
          onClick={() => setPhotos(true)}
          className="absolute right-3 bottom-3 inline-flex items-center gap-1.5 rounded-full bg-ink/70 px-2.5 py-1 text-xs font-medium text-white backdrop-blur hover:bg-ink/80"
        >
          <ImagesIcon className="size-3.5" /> 1 / 4 photos
        </button>
      </EventPoster>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <Chip tone="outline">{EVENT_TYPE_LABEL[e.type]}</Chip>
              <EventStatusBadge status={e.status} alert={d.alert} />
              {chips}
              {e.ref ? <MonoRef value={e.ref} copy /> : null}
            </div>
            <h1 className="mt-2 text-[24px] leading-tight font-semibold text-balance md:text-[30px]">
              {e.name}
            </h1>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-3">
              <span className="inline-flex items-center gap-1.5">
                <CalendarIcon className="size-3.5" /> {eventDateLine(e)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPinIcon className="size-3.5" /> {e.venue}
              </span>
              {d.organizer ? (
                <span className="inline-flex items-center gap-1.5">
                  <UserRoundIcon className="size-3.5" /> Organizer:{" "}
                  {d.organizer}
                </span>
              ) : null}
            </p>
          </div>
          {actions ? (
            <div className="flex shrink-0 flex-wrap items-center gap-2 max-md:[&>*:first-child]:flex-1">
              {actions}
            </div>
          ) : null}
        </div>
        {kpis ?? (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <CountdownTiles
              startsAt={e.startsAt}
              endsAt={e.endsAt}
              live={`Live now · ${d.summary.checkedIn} checked in`}
            />
            {d.team.length ? (
              <Link
                href={`/events/${e.slug}/tasks`}
                className="flex items-center gap-2 border-line text-xs text-ink-4 hover:text-ink md:border-l md:pl-6"
              >
                <PeopleStack names={d.team.map((u) => u.name)} max={4} />
                Team {d.team.length}
              </Link>
            ) : null}
          </div>
        )}
      </div>
      {photos ? (
        <PhotosModal event={e} onClose={() => setPhotos(false)} />
      ) : null}
    </header>
  );
}

/** Sold ring · ticket revenue · budget/spent · forecast profit (S22 strip). */
export function EventSummaryStrip({
  d,
  showMoney,
}: {
  d: EventDetail;
  showMoney: boolean;
}) {
  const s = d.summary;
  const f = d.money.forecast;
  const cell = "flex min-w-0 flex-1 items-center gap-3 px-4 py-3 md:px-5";
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-card border border-line bg-surface shadow-xs md:flex md:divide-x md:divide-divider [&>*]:max-md:border-divider [&>*:nth-child(n+3)]:max-md:border-t [&>*:nth-child(2n)]:max-md:border-l">
      <div className={cell}>
        <ProgressRing value={s.sellThrough} />
        <div className="min-w-0">
          <div className="text-xs text-ink-4">Sold</div>
          <div className="font-semibold tabular-nums">
            {s.sold.toLocaleString("en-US")} /{" "}
            {s.capacity.toLocaleString("en-US")}{" "}
            <span className="text-ink-4">· {formatPercent(s.sellThrough)}</span>
          </div>
        </div>
      </div>
      <div className={cell}>
        <div className="min-w-0">
          <div className="text-xs text-ink-4">Ticket revenue</div>
          <div
            className="font-semibold tabular-nums"
            title={formatRWF(s.revenue, true)}
          >
            {formatCompactRWF(s.revenue)} RWF
          </div>
        </div>
      </div>
      {showMoney ? (
        <>
          <div className={cell}>
            <div className="min-w-0">
              <div className="text-xs text-ink-4">Budget · Spent</div>
              <div className="font-semibold tabular-nums">
                {formatCompactRWF(d.money.budget)} ·{" "}
                <span
                  className={cn(
                    d.money.spent > d.money.budget && "text-danger",
                  )}
                >
                  {formatCompactRWF(d.money.spent)}
                </span>{" "}
                <span className="text-ink-4">
                  (
                  {d.money.budget
                    ? formatPercent(d.money.spent / d.money.budget)
                    : "–"}
                  )
                </span>
              </div>
            </div>
          </div>
          <div className={cn(cell, "bg-brand-tint/50")}>
            <div className="min-w-0">
              <div className="text-xs text-ink-4">
                {f.isForecast ? "Forecast profit" : "Profit"}
              </div>
              <div
                className={cn(
                  "font-semibold tabular-nums",
                  (f.isForecast ? f.profit : d.money.net) >= 0
                    ? "text-success"
                    : "text-danger",
                )}
              >
                {formatSignedRWF(f.isForecast ? f.profit : d.money.net)} RWF
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

type Ctx = {
  d: EventDetail;
  base: string;
  canEdit: boolean;
  canMoney: boolean;
};
const EventCtx = createContext<Ctx | null>(null);
export function useEventDetail(): Ctx {
  const c = useContext(EventCtx);
  if (!c) throw new Error("useEventDetail must be inside EventDetailShell");
  return c;
}

function StatusBanner({ d }: { d: EventDetail }) {
  const e = d.event;
  const phase = eventPhase(e, now());
  if (e.status === "planning")
    return (
      <Banner
        tone="info"
        action={
          <Button asChild size="sm" variant="outline">
            <Link href={`/events/${e.slug}/setup/review`}>
              Review & publish
            </Link>
          </Button>
        }
      >
        Not on sale yet. Publish from Review to start selling.
      </Banner>
    );
  if (e.status === "postponed")
    return (
      <Banner tone="warning">
        Postponed
        {e.postponedFrom
          ? ` from ${formatDate(e.postponedFrom, "medium")}`
          : ""}
        . Tickets stay valid for the new date.
      </Banner>
    );
  if (e.status === "cancelled") {
    const pending = d.refundApproval?.decision === "pending";
    return (
      <Banner tone="danger">
        Cancelled. {d.summary.sold} tickets · refunds{" "}
        {pending ? "waiting for Finance approval" : "processed"}.
      </Banner>
    );
  }
  if (e.status === "completed" || (e.status === "on-sale" && phase === "ended"))
    return (
      <Banner
        tone="warning"
        action={
          <Button asChild size="sm">
            <Link href={`/events/${e.slug}/report`}>Close event</Link>
          </Button>
        }
      >
        Event ended. Close the event to lock figures.
      </Banner>
    );
  if (e.status === "closed")
    return (
      <Banner
        tone="info"
        action={
          <Button asChild size="sm" variant="outline">
            <Link href={`/events/${e.slug}/report`}>Final report</Link>
          </Button>
        }
      >
        Closed{e.closedAt ? ` on ${formatDate(e.closedAt, "medium")}` : ""}.
        Figures are locked.
      </Banner>
    );
  return null;
}

/** S22 layout: header, summary strip, route tabs and the shared detail for every tab. */
export function EventDetailShell({
  slug,
  children,
}: {
  slug: string;
  children: ReactNode;
}) {
  const detail = useQuery(() => eventsApi.getEvent(slug), [slug]);
  const d = detail.data;
  const sub = usePathname() !== `/events/${slug}`;
  const canEdit = useCan("events", "edit", { department: "events" });
  const canSell = useCan("events", "sell", { department: "events" });
  const canDoor = useCan("events", "check-in", { department: "events" });
  // Door staff and ticket agents see the event but not its money (S22 §6).
  const canCreate = useCan("events", "create", { department: "events" });
  const canLedger = useCan("transactions", "view");
  const canMoney = canCreate || canLedger;
  const [items, modals] = useEventActions(d?.event, {
    sold: d?.summary.sold,
    refundTotal: d?.summary.revenue,
    include: ["report", "history"],
  });

  if (detail.error && !d) {
    const code = (detail.error as ApiError).code;
    if (code === "forbidden")
      return (
        <NoAccess
          module="Events & ticketing"
          title="You don't have access to Events"
          description="Ask a system admin."
        />
      );
    return (
      <ErrorState
        title={
          code === "not-found"
            ? "Event not found. It may have been deleted or the link is wrong."
            : "We couldn't load this event."
        }
        description={code === "not-found" ? undefined : errorText(detail.error)}
        onRetry={code === "not-found" ? undefined : detail.retry}
        action={
          code === "not-found" ? (
            <Button asChild variant="outline">
              <Link href="/events/list">Back to events</Link>
            </Button>
          ) : undefined
        }
      />
    );
  }
  if (!d)
    return (
      <div className="flex flex-col gap-6" aria-busy="true">
        <div className="flex gap-4">
          <Skeleton className="h-[200px] w-[320px] rounded-card max-md:hidden" />
          <div className="flex flex-1 flex-col gap-3">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
        <Skeleton className="h-16 w-full rounded-card" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full rounded-card" />
      </div>
    );
  const e = d.event;
  const base = `/events/${e.slug}`;
  const sell = canSell && e.status === "on-sale";
  const actions = (
    <>
      {sell ? (
        <Button asChild className="md:order-last">
          <Link href={`/events/sell?event=${e.slug}`}>
            <TicketIcon /> Sell ticket
          </Link>
        </Button>
      ) : null}
      {canEdit && e.status !== "closed" && e.status !== "cancelled" ? (
        <Button asChild variant="outline" className="max-md:hidden">
          <Link href={`${base}/setup/basics`}>
            <PencilIcon /> Edit
          </Link>
        </Button>
      ) : null}
      {canDoor && (e.status === "on-sale" || e.status === "completed") ? (
        <Button asChild variant="outline" className="max-md:hidden">
          <Link href={`${base}/check-in`}>
            <ScanLineIcon /> Open check-in
          </Link>
        </Button>
      ) : null}
      {items.length ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="rounded-control border border-line bg-surface shadow-xs">
              <ActionMenu items={items} label={`More actions for ${e.name}`} />
            </span>
          </TooltipTrigger>
          <TooltipContent>More actions</TooltipContent>
        </Tooltip>
      ) : null}
    </>
  );
  const done = d.tasks.filter((t) => t.doneAt).length;
  return (
    <EventCtx.Provider value={{ d, base, canEdit, canMoney }}>
      <DetailPage
        header={
          <div className="flex flex-col gap-5">
            <Link
              href="/events/list"
              className="inline-flex w-fit items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
            >
              ← Back to events
            </Link>
            <EventHeader d={d} actions={actions} compact={sub} />
            <div className={cn(sub && "max-md:hidden")}>
              <EventSummaryStrip d={d} showMoney={canMoney} />
            </div>
          </div>
        }
        tabsLabel="Event sections"
        tabs={[
          { href: base, label: "Overview" },
          {
            href: `${base}/tickets`,
            label: "Tickets",
            count: d.ticketTypes.length,
          },
          { href: `${base}/sales`, label: "Sales", count: d.summary.sold },
          { href: `${base}/attendees`, label: "Attendees" },
          ...(canMoney
            ? [{ href: `${base}/budget`, label: "Budget & costs" }]
            : []),
          {
            href: `${base}/tasks`,
            label: "Tasks",
            count: d.tasks.length - done || undefined,
          },
          {
            href: `${base}/documents`,
            label: "Documents",
            count: d.documents.length || undefined,
          },
          { href: `${base}/history`, label: "History" },
          { href: `/events/manage/dashboard?event=${slug}`, label: "Plan, sell & run" },
        ]}
        banner={<StatusBanner d={d} />}
      >
        {children}
      </DetailPage>
      {modals}
    </EventCtx.Provider>
  );
}
