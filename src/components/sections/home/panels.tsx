"use client";

import {
  AlertTriangleIcon,
  CalendarDaysIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  CircleIcon,
  ClockIcon,
  InboxIcon,
  ListChecksIcon,
  PlusIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  WrenchIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ListCard, Panel } from "@/components/blocks/cards";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { EmptyState } from "@/components/blocks/states";
import {
  LinesSkeleton,
  PanelBoundary,
} from "@/components/sections/scaffold/overview-page";
import {
  RequestProgress,
  RequisitionStatusChip,
} from "@/components/sections/operations/requisition-bits";
import { WeekStrip } from "@/components/sections/shared/lists";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Money, MonoRef } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  eventsApi,
  homeApi,
  operationsApi,
  useMutation,
  useQuery,
} from "@/data/api";
import { addDays, at, kigaliDate, now, today, weekday } from "@/data/clock";
import { needsMyAction, type HomeTask } from "@/data/selectors/home";
import type { Requisition } from "@/domain/operations";
import { dueState } from "@/lib/due";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const taskIcon = {
  "event-task": CalendarDaysIcon,
  receipts: ReceiptIcon,
  changes: CircleAlertIcon,
  decision: ShieldCheckIcon,
  maintenance: WrenchIcon,
} as const;

function dueChip(t: HomeTask) {
  if (t.done) return <Chip tone="success">Done</Chip>;
  const s = dueState(t.due, today(), 2);
  const label =
    s.days === 0
      ? "Due today"
      : s.days < 0
        ? `Overdue ${-s.days}d`
        : s.days < 7
          ? DAY[weekday(t.due)]
          : t.due.slice(8) +
            " " +
            new Date(at(t.due)).toLocaleString("en-GB", {
              month: "short",
              timeZone: "Africa/Kigali",
            });
  return (
    <Chip tone={s.days < 0 ? "danger" : s.days === 0 ? "warning" : "neutral"}>
      {label}
    </Chip>
  );
}

/** S06 "My tasks": event tasks (tick off inline, Undo), receipts and changes owed, decisions and repairs. */
export function MyTasksPanel({ className }: { className?: string }) {
  const q = useQuery(() => homeApi.listMyTasks(), []);
  const [scope, setScope] = useState<"today" | "week">("today");
  const toggle = useMutation(eventsApi.setTaskDone);
  const t = today();
  const end = addDays(t, 6 - ((weekday(t) + 6) % 7));
  const list = (q.data ?? []).filter((x) =>
    scope === "today" ? x.due <= t : x.due <= end,
  );
  const open = list.filter((x) => !x.done).length;

  const setDone = async (task: HomeTask, done: boolean) => {
    try {
      await toggle.run(task.taskId!, done);
      if (done)
        toastUndo("Task marked done.", () =>
          eventsApi.setTaskDone(task.taskId!, false),
        );
    } catch (e) {
      notify.error("Couldn't update the task. Try again.", {
        description: errorText(e),
        retry: () => void setDone(task, done),
      });
    }
  };

  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          My tasks {scope === "today" ? "today" : "this week"}
          {q.data ? (
            <span className="rounded-full bg-sunken px-2 text-xs font-semibold text-ink-3 tabular-nums">
              {open}
            </span>
          ) : null}
        </span>
      }
      icon={<ListChecksIcon />}
      className={className}
      action={
        <SegmentedControl
          size="sm"
          aria-label="Task range"
          value={scope}
          onChange={setScope}
          segments={[
            { value: "today", label: "Today" },
            { value: "week", label: "This week" },
          ]}
        />
      }
    >
      <PanelBoundary
        loading={q.loading && !q.data}
        error={q.error ? "Couldn't load your tasks." : null}
        onRetry={q.retry}
        skeleton={<LinesSkeleton rows={4} />}
        isEmpty={list.length === 0}
        empty={
          <EmptyState
            className="py-6"
            icon={<CheckCircle2Icon />}
            title={
              scope === "today"
                ? "Nothing due today. Enjoy the calm."
                : "Nothing due this week."
            }
            action={
              scope === "today" ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setScope("week")}
                >
                  View this week
                </Button>
              ) : undefined
            }
          />
        }
      >
        <ul className="divide-y divide-divider">
          {list.slice(0, 6).map((task) => {
            const Icon = taskIcon[task.kind];
            const late = !task.done && task.due < t;
            return (
              <li key={task.id} className="flex items-center gap-3 py-2.5">
                {task.taskId ? (
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={task.done}
                    aria-label={`${task.done ? "Reopen" : "Mark done"}: ${task.title}`}
                    disabled={toggle.pending}
                    onClick={() => void setDone(task, !task.done)}
                    className="grid size-8 shrink-0 place-items-center rounded-full text-ink-5 hover:text-brand"
                  >
                    {task.done ? (
                      <CheckCircle2Icon className="size-5 text-success" />
                    ) : (
                      <CircleIcon className="size-5" />
                    )}
                  </button>
                ) : (
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-full",
                      late
                        ? "bg-danger-tint text-danger"
                        : "bg-sunken text-ink-3",
                    )}
                  >
                    {late ? (
                      <AlertTriangleIcon
                        className="size-4"
                        aria-label="Overdue"
                      />
                    ) : (
                      <Icon className="size-4" aria-hidden />
                    )}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <div
                    className={cn(
                      "truncate text-sm font-medium",
                      task.done ? "text-ink-4" : "text-ink",
                    )}
                  >
                    {task.title}
                  </div>
                  <div className="truncate text-xs text-ink-4">
                    {task.context}
                  </div>
                </div>
                <span className="shrink-0 max-sm:hidden">{dueChip(task)}</span>
                {!task.done ? (
                  <Button
                    asChild
                    variant={task.kind === "receipts" ? "outline" : "ghost"}
                    size="xs"
                    className="shrink-0"
                  >
                    <Link href={task.href}>{task.action}</Link>
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
        {list.length > 6 ? (
          <p className="pt-2 text-xs text-ink-4">
            {list.length - 6} more not shown
          </p>
        ) : null}
      </PanelBoundary>
    </Panel>
  );
}

/** S06 "Upcoming events": the next 7 days as a week strip (click a day to filter) and the events with sales so far. */
export function UpcomingEventsPanel({ className }: { className?: string }) {
  const q = useQuery(() => homeApi.listUpcomingEvents(7), []);
  const [day, setDay] = useState<string>();
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const e of q.data ?? [])
      c[kigaliDate(e.event.startsAt)] =
        (c[kigaliDate(e.event.startsAt)] ?? 0) + 1;
    return c;
  }, [q.data]);
  const list = (q.data ?? []).filter(
    (e) => !day || kigaliDate(e.event.startsAt) === day,
  );
  return (
    <ListCard
      title="Next 7 days"
      icon={<CalendarDaysIcon />}
      viewAllHref="/events/list"
      className={className}
    >
      <div className="pt-1 pb-3">
        <WeekStrip
          start={today()}
          counts={counts}
          selected={day}
          onSelect={(d) => setDay((cur) => (cur === d ? undefined : d))}
        />
      </div>
      <PanelBoundary
        loading={q.loading && !q.data}
        error={q.error ? "Couldn't load upcoming events." : null}
        onRetry={q.retry}
        skeleton={<LinesSkeleton rows={3} />}
        isEmpty={list.length === 0}
        empty={
          <EmptyState
            className="py-6"
            icon={<CalendarDaysIcon />}
            title={
              day ? "No events that day." : "No upcoming events this week."
            }
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/events/new">Create event</Link>
              </Button>
            }
          />
        }
      >
        <ul className="divide-y divide-divider">
          {list.map(({ event: e, summary: s }) => {
            const d = kigaliDate(e.startsAt);
            const time = new Date(e.startsAt).toLocaleTimeString("en-GB", {
              hour: "2-digit",
              minute: "2-digit",
              timeZone: "Africa/Kigali",
            });
            return (
              <li key={e.id}>
                <Link
                  href={`/events/${e.slug}`}
                  className="-mx-2 flex items-center gap-3 rounded-[10px] px-2 py-2.5 hover:bg-subtle"
                >
                  <span className="grid w-11 shrink-0 place-items-center rounded-[10px] border border-line py-1 leading-none">
                    <span className="text-[10px] font-medium text-ink-4 uppercase">
                      {DAY[weekday(d)]}
                    </span>
                    <span className="mt-0.5 text-base font-semibold tabular-nums">
                      {Number(d.slice(8))}
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">
                      {e.name}
                    </span>
                    <span className="block truncate text-xs text-ink-4">
                      {e.venue} · {time}
                    </span>
                  </span>
                  <span className="w-24 shrink-0 max-[420px]:w-20">
                    <span className="block text-right text-xs text-ink-3 tabular-nums">
                      {s.sold.toLocaleString("en-US")} /{" "}
                      {s.capacity.toLocaleString("en-US")}
                    </span>
                    <ProgressBar
                      value={s.sellThrough}
                      label={`${Math.round(s.sellThrough * 100)}% sold`}
                      className="mt-1 h-1.5"
                    />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </PanelBoundary>
    </ListCard>
  );
}

/** S06 "My requests": tabs All / Needs action / Paid, progress dots, Add receipts and Cancel (confirmed). */
export function MyRequestsPanel({ className }: { className?: string }) {
  const router = useRouter();
  const q = useQuery(() => homeApi.listMyRequests(), []);
  const [tab, setTab] = useState<"all" | "action" | "paid">("all");
  const [cancelling, setCancelling] = useState<Requisition>();
  const cancel = useMutation(operationsApi.cancelRequisition);
  const rows = q.data ?? [];
  const tabs = {
    all: rows,
    action: rows.filter((r) => needsMyAction(r.requisition)),
    paid: rows.filter((r) =>
      ["paid", "receipts-submitted", "reconciled"].includes(
        r.requisition.status,
      ),
    ),
  };
  const shown = tabs[tab].slice(0, 5);

  const doCancel = async () => {
    if (!cancelling) return;
    try {
      const r = await cancel.run(cancelling.id);
      notify.success(`${r.ref} cancelled.`, "Approvers no longer see it.");
      setCancelling(undefined);
    } catch (e) {
      notify.error(`Couldn't cancel ${cancelling.ref}.`, {
        description: errorText(e),
      });
    }
  };

  return (
    <Panel
      title="My requests"
      icon={<InboxIcon />}
      className={className}
      action={
        <Button asChild variant="outline" size="sm">
          <Link href="/requisitions/new">
            <PlusIcon /> Request funds
          </Link>
        </Button>
      }
    >
      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
        className="mb-2"
      >
        <TabsList variant="line" aria-label="Filter requests">
          <TabsTrigger value="all">
            All{" "}
            <span className="ml-1 text-ink-4 tabular-nums">
              {tabs.all.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="action">
            Needs action{" "}
            <span className="ml-1 text-ink-4 tabular-nums">
              {tabs.action.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="paid">
            Paid{" "}
            <span className="ml-1 text-ink-4 tabular-nums">
              {tabs.paid.length}
            </span>
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <PanelBoundary
        loading={q.loading && !q.data}
        error={q.error ? "Couldn't load your requests." : null}
        onRetry={q.retry}
        skeleton={<LinesSkeleton rows={3} />}
        isEmpty={shown.length === 0}
        empty={
          <EmptyState
            className="py-6"
            icon={<InboxIcon />}
            title={
              tab === "all"
                ? "You haven't requested funds yet."
                : tab === "action"
                  ? "Nothing needs your action."
                  : "No paid requests yet."
            }
            action={
              tab === "all" ? (
                <Button asChild size="sm">
                  <Link href="/requisitions/new">Request funds</Link>
                </Button>
              ) : undefined
            }
          />
        }
      >
        <ul className="divide-y divide-divider" aria-live="polite">
          {shown.map(({ requisition: r, total, progress }) => (
            <li key={r.id} className="flex items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <Link href={`/requisitions/${r.ref}`} className="block truncate text-sm font-medium text-ink hover:underline">
                  {r.title}
                </Link>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-4">
                  <MonoRef value={r.ref} />
                  <RequestProgress steps={progress} />
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Money amount={total} unit className="text-sm font-semibold" />
                <RequisitionStatusChip status={r.status} />
              </div>
              <div className="flex w-[132px] shrink-0 items-center justify-end gap-1 max-sm:w-auto">
                {r.status === "paid" ? (
                  <Button asChild variant="outline" size="xs" className="max-sm:hidden">
                    <Link href={`/requisitions/${r.ref}/reconcile`}>Add receipts</Link>
                  </Button>
                ) : r.status === "changes-requested" ? (
                  <Button asChild variant="outline" size="xs" className="max-sm:hidden">
                    <Link href={`/requisitions/${r.ref}`}>Update</Link>
                  </Button>
                ) : null}
                <ActionMenu
                  label={`Actions for ${r.ref}`}
                  items={[
                    { label: "View", onSelect: () => router.push(`/requisitions/${r.ref}`) },
                    ...(r.status === "paid" ? [{ label: "Add receipts", onSelect: () => router.push(`/requisitions/${r.ref}/reconcile`) }] : []),
                    ...(["draft", "pending-approval", "changes-requested"].includes(r.status) ? (["separator", { label: "Cancel request", danger: true, onSelect: () => setCancelling(r) }] as const) : []),
                  ]}
                />
              </div>
            </li>
          ))}
        </ul>
      </PanelBoundary>
      <ConfirmDialog
        open={!!cancelling}
        onOpenChange={(o) => !o && setCancelling(undefined)}
        title={`Cancel ${cancelling?.ref}?`}
        description={`${cancelling?.title}. Approvers stop seeing it and it can't be reopened; you'd need a new request.`}
        confirmLabel="Cancel request"
        
        danger
        loading={cancel.pending}
        onConfirm={doCancel}
      />
    </Panel>
  );
}

/** S06 "Recent activity": my notifications and changes to my records. */
export function RecentActivityPanel({ className }: { className?: string }) {
  const q = useQuery(() => homeApi.listMyActivity(6), []);
  return (
    <ListCard
      title="Recent activity"
      icon={<ClockIcon />}
      viewAllHref="/notifications"
      className={className}
    >
      <PanelBoundary
        loading={q.loading && !q.data}
        error={q.error ? "Couldn't load activity." : null}
        onRetry={q.retry}
        skeleton={<LinesSkeleton rows={4} />}
        isEmpty={!q.data?.length}
        empty={
          <EmptyState
            className="py-6"
            icon={<ClockIcon />}
            title="No activity yet."
          />
        }
      >
        <ul className="divide-y divide-divider">
          {(q.data ?? []).map((a) => {
            const body = (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "mt-1.5 size-2 shrink-0 rounded-full",
                    a.unread ? "bg-brand" : "bg-transparent",
                  )}
                />
                <span className="min-w-0 flex-1 text-sm text-ink-2">
                  {a.unread ? <span className="sr-only">Unread: </span> : null}
                  {a.text}
                </span>
                <time dateTime={a.at} className="shrink-0 text-xs text-ink-4">
                  {formatRelative(a.at, now())}
                </time>
              </>
            );
            return (
              <li key={a.id}>
                {a.href ? (
                  <Link
                    href={a.href}
                    className="-mx-2 flex items-start gap-2.5 rounded-[10px] px-2 py-2.5 hover:bg-subtle"
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-start gap-2.5 py-2.5">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </PanelBoundary>
    </ListCard>
  );
}
