"use client";

import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BellIcon,
  CalendarClockIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  CircleIcon,
  InfoIcon,
  ListChecksIcon,
  MailIcon,
  PackageIcon,
  ShieldCheckIcon,
  TrophyIcon,
  WalletIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { ListCard, Panel } from "@/components/blocks/cards";
import { EmptyState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chip } from "@/components/ui/chip";
import { PersonAvatar } from "@/components/ui/identity";
import { Money } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import { DateTile } from "@/components/ui/rows";
import { addDays, at, now, today, weekday } from "@/data/clock";
import type { Notification } from "@/domain/people";
import { dueState } from "@/lib/due";
import { formatRelative } from "@/lib/format";
import type { StatusTone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import {
  LinesSkeleton,
  PanelBoundary,
  type AsyncProps,
} from "../scaffold/overview-page";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const asDate = (d: string) => new Date(at(d, "12:00"));

/** A row that is a link when it has an href (keeps rows keyboard reachable either way). */
function RowLink({
  href,
  children,
  className,
}: {
  href?: string;
  children: ReactNode;
  className?: string;
}) {
  return href ? (
    <Link
      href={href}
      className={cn(
        "block rounded-[10px] outline-offset-2 hover:bg-subtle",
        className,
      )}
    >
      {children}
    </Link>
  ) : (
    <div className={className}>{children}</div>
  );
}

export type Deadline = {
  id: string;
  title: string;
  date: string;
  meta?: ReactNode;
  href?: string;
  amount?: number;
};

/** Mini month grid with marked days (DeadlineList calendar variant). Weeks start Monday. */
function MiniMonth({
  month,
  marked,
  todayIso,
}: {
  month: string;
  marked: Set<string>;
  todayIso: string;
}) {
  const first = `${month}-01`;
  const lead = (weekday(first) + 6) % 7;
  const start = addDays(first, -lead);
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const label = asDate(first).toLocaleString("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "Africa/Kigali",
  });
  return (
    <div>
      <div className="mb-2 text-sm font-semibold">{label}</div>
      <div
        className="grid grid-cols-7 gap-y-1 text-center text-[11px] text-ink-4"
        role="grid"
        aria-label={label}
      >
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} aria-hidden>
            {d}
          </span>
        ))}
        {days.map((d) => {
          const inMonth = d.startsWith(month);
          const mark = marked.has(d);
          return (
            <span
              key={d}
              role="gridcell"
              aria-label={mark ? `${d}: deadline` : undefined}
              className={cn(
                "mx-auto grid size-7 place-items-center rounded-full text-xs tabular-nums",
                !inMonth && "text-ink-5",
                inMonth && "text-ink-2",
                mark && "bg-brand-tint font-semibold text-brand-ink",
                d === todayIso && "ring-2 ring-brand",
              )}
            >
              {Number(d.slice(8))}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Due-soon list, soonest first: overdue / today / soon in words and colour. `variant="calendar"`
 * adds a mini month with the deadline days marked. Used by S06 S07 S14 S48 S50 S51 S53.
 */
export function DeadlineList({
  title = "Coming up",
  items,
  variant = "list",
  limit = 5,
  viewAllHref,
  className,
  ...state
}: AsyncProps & {
  title?: string;
  items: Deadline[] | undefined;
  variant?: "list" | "calendar";
  limit?: number;
  viewAllHref?: string;
  className?: string;
}) {
  const t = today();
  const list = [...(items ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <ListCard
      title={title}
      icon={<CalendarClockIcon />}
      count={state.error ? undefined : items?.length}
      viewAllHref={viewAllHref}
      className={className}
    >
      <PanelBoundary
        {...state}
        isEmpty={list.length === 0}
        empty={
          <EmptyState
            className="py-6"
            icon={<CalendarClockIcon />}
            title="Nothing due"
            description="No deadlines in the next weeks."
          />
        }
      >
        {variant === "calendar" ? (
          <div className="pb-2">
            <MiniMonth
              month={t.slice(0, 7)}
              marked={new Set(list.map((d) => d.date))}
              todayIso={t}
            />
          </div>
        ) : null}
        {list.slice(0, limit).map((d) => {
          const s = dueState(d.date, t);
          return (
            <RowLink key={d.id} href={d.href}>
              <DateTile
                date={asDate(d.date)}
                title={d.title}
                meta={d.meta}
                aside={
                  <span className="flex flex-col items-end gap-1">
                    {d.amount !== undefined ? (
                      <Money
                        amount={d.amount}
                        className="text-sm font-medium"
                      />
                    ) : null}
                    <Chip tone={s.tone} dot>
                      {s.label}
                    </Chip>
                  </span>
                }
              />
            </RowLink>
          );
        })}
      </PanelBoundary>
    </ListCard>
  );
}

export type AlertItem = {
  id: string;
  tone: "danger" | "warning" | "info";
  title: string;
  description?: ReactNode;
  action?: { label: string; href?: string; onClick?: () => void };
};
const alertIcon: Record<AlertItem["tone"], LucideIcon> = {
  danger: CircleAlertIcon,
  warning: AlertTriangleIcon,
  info: InfoIcon,
};

/** Risk / anomaly list with an icon + colour per tone and one action each. Used by overviews and S11. */
export function AlertList({
  title = "Alerts",
  items,
  className,
  ...state
}: AsyncProps & {
  title?: string;
  items: AlertItem[] | undefined;
  className?: string;
}) {
  return (
    <ListCard
      title={title}
      icon={<AlertTriangleIcon />}
      count={state.error ? undefined : items?.length}
      className={className}
    >
      <PanelBoundary
        {...state}
        isEmpty={!items?.length}
        empty={
          <EmptyState
            className="py-6"
            icon={<CheckCircle2Icon />}
            title="No alerts"
            description="Everything looks normal."
          />
        }
      >
        {(items ?? []).map((a) => {
          const Icon = alertIcon[a.tone];
          return (
            <div key={a.id} className="flex items-start gap-3 py-3">
              <span
                className={cn(
                  "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full",
                  a.tone === "danger"
                    ? "bg-danger-tint text-danger"
                    : a.tone === "warning"
                      ? "bg-warning-tint text-warning"
                      : "bg-info-tint text-info",
                )}
              >
                <Icon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-ink">{a.title}</div>
                {a.description ? (
                  <div className="text-xs text-ink-4">{a.description}</div>
                ) : null}
              </div>
              {a.action ? (
                a.action.href ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={a.action.href}>{a.action.label}</Link>
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={a.action.onClick}
                  >
                    {a.action.label}
                  </Button>
                )
              ) : null}
            </div>
          );
        })}
      </PanelBoundary>
    </ListCard>
  );
}

export type AttentionItem = {
  id: string;
  label: string;
  count: number;
  href: string;
  tone?: StatusTone;
  icon?: ReactNode;
};

/** "3 leases expire in 30 days →" counters that link to the filtered list. Used by overviews and S11. */
export function NeedsAttentionList({
  title = "Needs attention",
  items,
  className,
  ...state
}: AsyncProps & {
  title?: string;
  items: AttentionItem[] | undefined;
  className?: string;
}) {
  const shown = (items ?? []).filter((i) => i.count > 0);
  return (
    <ListCard title={title} icon={<BellIcon />} className={className}>
      <PanelBoundary
        {...state}
        isEmpty={shown.length === 0}
        empty={
          <EmptyState
            className="py-6"
            icon={<CheckCircle2Icon />}
            title="Nothing needs attention"
            description="We'll list anything overdue or expiring here."
          />
        }
      >
        {shown.map((i) => (
          <Link
            key={i.id}
            href={i.href}
            className="group flex items-center gap-3 py-3 outline-offset-2"
          >
            <span
              className={cn(
                "grid min-w-9 place-items-center rounded-[8px] px-1.5 py-1 text-sm font-semibold tabular-nums",
                i.tone === "danger"
                  ? "bg-danger-tint text-danger"
                  : i.tone === "warning"
                    ? "bg-warning-tint text-warning"
                    : "bg-sunken text-ink-2",
              )}
            >
              {i.count}
            </span>
            <span className="flex-1 text-sm text-ink-2 group-hover:text-ink">
              {i.label}
            </span>
            <ArrowRightIcon
              className="size-4 text-ink-5 transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
        ))}
      </PanelBoundary>
    </ListCard>
  );
}

export type RankedItem = {
  id: string;
  label: string;
  value: number;
  meta?: ReactNode;
  href?: string;
};

/** Top N with proportional bars ("Top properties by rent"). Used by S08 S16 S19 S26. */
export function RankedList({
  title,
  items,
  limit = 5,
  format,
  money = true,
  viewAllHref,
  className,
  ...state
}: AsyncProps & {
  title: string;
  items: RankedItem[] | undefined;
  limit?: number;
  /** Value formatter; money (RWF) by default. */
  format?: (n: number) => string;
  money?: boolean;
  viewAllHref?: string;
  className?: string;
}) {
  const list = [...(items ?? [])]
    .sort((a, b) => b.value - a.value)
    .slice(0, limit);
  const max = Math.max(1, ...list.map((i) => i.value));
  return (
    <ListCard
      title={title}
      icon={<TrophyIcon />}
      viewAllHref={viewAllHref}
      className={className}
    >
      <PanelBoundary
        {...state}
        isEmpty={list.length === 0}
        empty={
          <EmptyState
            className="py-6"
            title="No data for this period"
            description="Try a longer period."
          />
        }
      >
        <ol className="flex flex-col gap-3 py-2">
          {list.map((i, k) => (
            <li key={i.id}>
              <RowLink href={i.href} className="-mx-2 px-2 py-1">
                <div className="flex items-baseline gap-3 text-sm">
                  <span className="w-4 text-xs text-ink-4 tabular-nums">
                    {k + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-ink">
                    {i.label}
                  </span>
                  <span className="font-medium tabular-nums">
                    {format ? (
                      format(i.value)
                    ) : money ? (
                      <Money amount={i.value} />
                    ) : (
                      i.value.toLocaleString("en-US")
                    )}
                  </span>
                </div>
                <div className="mt-1.5 ml-7 flex items-center gap-2">
                  <ProgressBar
                    value={i.value / max}
                    className="h-1.5"
                    label={i.label}
                  />
                </div>
                {i.meta ? (
                  <div className="mt-1 ml-7 text-xs text-ink-4">{i.meta}</div>
                ) : null}
              </RowLink>
            </li>
          ))}
        </ol>
      </PanelBoundary>
    </ListCard>
  );
}

/** Big tappable shortcut ("Record rent payment"). Used by S05 S06. */
export function QuickActionCard({
  icon,
  title,
  description,
  href,
  onClick,
  shortcut,
}: {
  icon: ReactNode;
  title: string;
  description?: string;
  href?: string;
  onClick?: () => void;
  shortcut?: string;
}) {
  const inner = (
    <>
      <span className="grid size-10 shrink-0 place-items-center rounded-[12px] bg-brand-tint text-brand-ink [&_svg]:size-5">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        {description ? (
          <span className="block text-xs text-ink-4">{description}</span>
        ) : null}
      </span>
      {shortcut ? (
        <kbd className="rounded border border-line bg-subtle px-1.5 text-[11px] text-ink-4 max-md:hidden">
          {shortcut}
        </kbd>
      ) : (
        <ArrowRightIcon className="size-4 text-ink-5" aria-hidden />
      )}
    </>
  );
  const cls =
    "flex min-h-16 w-full items-center gap-3 rounded-card border border-line bg-surface p-4 text-left shadow-xs transition-shadow hover:shadow-raised";
  return href ? (
    <Link href={href} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {inner}
    </button>
  );
}

export type SetupItem = {
  id: string;
  title: string;
  description?: string;
  done: boolean;
  href?: string;
  actionLabel?: string;
};

/** "Get set up · 3 of 5 done" with progress and a link per open step. Used by S05 S06. */
export function SetupChecklist({
  title = "Get set up",
  items,
  onDismiss,
}: {
  title?: string;
  items: SetupItem[];
  onDismiss?: () => void;
}) {
  const done = items.filter((i) => i.done).length;
  return (
    <Panel
      title={title}
      icon={<ListChecksIcon />}
      action={
        onDismiss && done === items.length ? (
          <Button variant="ghost" size="sm" onClick={onDismiss}>
            Hide
          </Button>
        ) : null
      }
    >
      <div className="mb-3 flex items-center gap-3">
        <ProgressBar
          value={items.length ? done / items.length : 0}
          label={`${done} of ${items.length} done`}
        />
        <span className="shrink-0 text-xs text-ink-4 tabular-nums">
          {done} of {items.length} done
        </span>
      </div>
      <ul className="divide-y divide-divider">
        {items.map((i) => (
          <li key={i.id} className="flex items-center gap-3 py-2.5">
            {i.done ? (
              <CheckCircle2Icon
                className="size-5 shrink-0 text-success"
                aria-label="Done"
              />
            ) : (
              <CircleIcon
                className="size-5 shrink-0 text-ink-5"
                aria-label="To do"
              />
            )}
            <div className="min-w-0 flex-1">
              <div
                className={cn(
                  "text-sm",
                  i.done ? "text-ink-4 line-through" : "font-medium text-ink",
                )}
              >
                {i.title}
              </div>
              {i.description && !i.done ? (
                <div className="text-xs text-ink-4">{i.description}</div>
              ) : null}
            </div>
            {!i.done && i.href ? (
              <Button asChild variant="outline" size="sm">
                <Link href={i.href}>{i.actionLabel ?? "Start"}</Link>
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export type TaskItem = {
  id: string;
  title: string;
  due?: string;
  assignee?: string;
  done: boolean;
};

/** Checkable tasks with due state and assignee. Used by S06 S22 S25. */
export function TaskList({
  title = "Tasks",
  tasks,
  onToggle,
  action,
  className,
  ...state
}: AsyncProps & {
  title?: string;
  tasks: TaskItem[] | undefined;
  onToggle?: (id: string, done: boolean) => void;
  action?: ReactNode;
  className?: string;
}) {
  const t = today();
  const list = [...(tasks ?? [])].sort(
    (a, b) =>
      Number(a.done) - Number(b.done) ||
      (a.due ?? "9").localeCompare(b.due ?? "9"),
  );
  return (
    <Panel
      title={title}
      icon={<ListChecksIcon />}
      action={action}
      className={className}
    >
      <PanelBoundary
        {...state}
        skeleton={<LinesSkeleton rows={3} />}
        isEmpty={list.length === 0}
        empty={
          <EmptyState
            className="py-6"
            icon={<ListChecksIcon />}
            title="No tasks"
            description="Tasks you add or get assigned show up here."
          />
        }
      >
        <ul className="divide-y divide-divider">
          {list.map((task) => {
            const s = task.due ? dueState(task.due, t, 2) : undefined;
            return (
              <li key={task.id} className="flex items-center gap-3 py-2.5">
                <Checkbox
                  id={`task-${task.id}`}
                  checked={task.done}
                  disabled={!onToggle}
                  onCheckedChange={(v) => onToggle?.(task.id, Boolean(v))}
                />
                <label
                  htmlFor={`task-${task.id}`}
                  className={cn(
                    "min-w-0 flex-1 text-sm",
                    task.done ? "text-ink-4 line-through" : "text-ink",
                  )}
                >
                  {task.title}
                </label>
                {s && !task.done ? (
                  <span
                    className={cn(
                      "shrink-0 text-xs",
                      s.tone === "danger"
                        ? "font-medium text-danger"
                        : s.tone === "warning"
                          ? "text-warning"
                          : "text-ink-4",
                    )}
                  >
                    {s.label}
                  </span>
                ) : null}
                {task.assignee ? (
                  <PersonAvatar name={task.assignee} size="xs" />
                ) : null}
              </li>
            );
          })}
        </ul>
      </PanelBoundary>
    </Panel>
  );
}

/**
 * Seven day tiles (Mon–Sun) with a dot count per day; ←/→ move between days.
 * Used by S06 My work and S22 event week.
 */
export function WeekStrip({
  start,
  counts = {},
  selected,
  onSelect,
}: {
  start: string;
  counts?: Record<string, number>;
  selected?: string;
  onSelect?: (date: string) => void;
}) {
  const t = today();
  const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const ref = useRef<HTMLDivElement>(null);
  const onKey = (e: KeyboardEvent) => {
    if (
      !onSelect ||
      !selected ||
      (e.key !== "ArrowRight" && e.key !== "ArrowLeft")
    )
      return;
    e.preventDefault();
    const i = Math.min(
      6,
      Math.max(0, days.indexOf(selected) + (e.key === "ArrowRight" ? 1 : -1)),
    );
    onSelect(days[i]!);
    ref.current?.querySelectorAll<HTMLButtonElement>("button")[i]?.focus();
  };
  return (
    <div
      ref={ref}
      role="radiogroup"
      tabIndex={-1}
      aria-label="Day"
      onKeyDown={onKey}
      className="grid grid-cols-7 gap-1.5"
    >
      {days.map((d) => {
        const on = d === selected;
        const n = counts[d] ?? 0;
        return (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (!selected && d === t) ? 0 : -1}
            aria-label={`${WEEKDAYS[weekday(d)]} ${Number(d.slice(8))}${n ? `, ${n} item${n === 1 ? "" : "s"}` : ""}`}
            onClick={() => onSelect?.(d)}
            className={cn(
              "flex flex-col items-center gap-0.5 rounded-[12px] border py-2 transition-colors",
              on
                ? "border-ink bg-ink text-white"
                : "border-line bg-surface hover:border-line-strong",
              d === t && !on && "border-brand",
            )}
          >
            <span
              className={cn("text-[11px]", on ? "text-white/70" : "text-ink-4")}
            >
              {WEEKDAYS[weekday(d)]}
            </span>
            <span className="text-base font-semibold tabular-nums">
              {Number(d.slice(8))}
            </span>
            <span
              aria-hidden
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                n ? (on ? "bg-white" : "bg-brand") : "bg-transparent",
              )}
            />
          </button>
        );
      })}
    </div>
  );
}

const notifIcon: Record<Notification["type"], LucideIcon> = {
  approval: ShieldCheckIcon,
  payment: WalletIcon,
  overdue: CircleAlertIcon,
  reminder: BellIcon,
  system: InfoIcon,
  mention: MailIcon,
  deadline: CalendarClockIcon,
  stock: PackageIcon,
};

/** One notification row: type icon, title, body, relative time, unread dot, mark read/unread. Used by S53, the bell popover and S06. */
export function NotificationItem({
  n,
  onOpen,
  onToggleRead,
  action,
  menu,
  tag,
}: {
  n: Notification;
  onOpen?: (n: Notification) => void;
  onToggleRead?: (n: Notification) => void;
  /** Primary inline action (Approve, Reply, View…). */
  action?: ReactNode;
  /** "⋯" menu (snooze, mute, done). */
  menu?: ReactNode;
  /** Department chip. */
  tag?: ReactNode;
}) {
  const Icon = notifIcon[n.type];
  const unread = !n.readAt;
  return (
    <div
      className={cn(
        "group flex items-start gap-3 rounded-[12px] px-3 py-3",
        action && "max-sm:flex-wrap",
        unread ? "bg-brand-tint/40" : "",
      )}
    >
      <span
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full",
          n.type === "overdue"
            ? "bg-danger-tint text-danger"
            : "bg-sunken text-ink-3",
        )}
      >
        <Icon className="size-4" aria-hidden />
      </span>
      <Link
        href={n.href}
        onClick={() => onOpen?.(n)}
        className="min-w-0 flex-1 outline-offset-2"
      >
        <div
          className={cn(
            "text-sm",
            unread ? "font-semibold text-ink" : "text-ink-2",
          )}
        >
          {unread ? <span className="sr-only">Unread: </span> : null}
          {n.title}
        </div>
        <div className="line-clamp-2 text-xs text-ink-4">{n.body}</div>
        <span className="mt-0.5 flex flex-wrap items-center gap-2">
          <time dateTime={n.createdAt} className="text-[11px] text-ink-4">
            {formatRelative(n.createdAt, now())}
          </time>
          {tag}
        </span>
      </Link>
      <div className={cn("flex shrink-0 items-center gap-1", action && "max-sm:order-last max-sm:w-full max-sm:pl-11")}>
        {action}
        {menu}
        {onToggleRead ? (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => onToggleRead(n)}
            className="opacity-100 md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100"
          >
            {unread ? "Mark read" : "Mark unread"}
          </Button>
        ) : null}
        {unread ? (
          <span aria-hidden className="mt-1.5 size-2 rounded-full bg-brand" />
        ) : null}
      </div>
    </div>
  );
}
