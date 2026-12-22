"use client";

import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  KanbanBoard as KBoard,
  KanbanCard,
  KanbanCards,
  KanbanHeader,
  KanbanProvider,
} from "@/components/kibo-ui/kanban";
import { cn } from "@/lib/utils";

export type CalendarEvent = {
  id: string;
  date: Date;
  title: string;
  color?: string;
};

/**
 * Month grid (events, rent due dates, tax deadlines). Weeks start Monday.
 * Phones get an agenda list in place of the grid.
 */
export function MonthCalendar({
  month,
  onMonthChange,
  events,
  onEventClick,
  onDayClick,
  today,
}: {
  month: Date;
  onMonthChange: (m: Date) => void;
  events: CalendarEvent[];
  onEventClick?: (e: CalendarEvent) => void;
  onDayClick?: (d: Date) => void;
  /** Passed in (not `new Date()` here) so server and client render the same day. */
  today: Date;
}) {
  const days = eachDayOfInterval({
    start: startOfWeek(startOfMonth(month), { weekStartsOn: 1 }),
    end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
  });
  const on = (d: Date) => events.filter((e) => isSameDay(e.date, d));
  const monthEvents = events
    .filter((e) => isSameMonth(e.date, month))
    .sort((a, b) => +a.date - +b.date);
  const chip = (e: CalendarEvent) => (
    <button
      key={e.id}
      type="button"
      onClick={(ev) => {
        ev.stopPropagation();
        onEventClick?.(e);
      }}
      className="block w-full truncate rounded-[6px] px-1.5 py-0.5 text-left text-[11px] font-medium text-white"
      style={{ background: e.color ?? "var(--brand)" }}
    >
      {e.title}
    </button>
  );

  return (
    <div className="rounded-card border border-line bg-surface shadow-xs">
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <h2 className="flex-1 text-base font-semibold">
          {format(month, "MMMM yyyy")}
        </h2>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onMonthChange(startOfMonth(today))}
        >
          Today
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Previous month"
          onClick={() => onMonthChange(addMonths(month, -1))}
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Next month"
          onClick={() => onMonthChange(addMonths(month, 1))}
        >
          <ChevronRightIcon />
        </Button>
      </div>

      <div className="hidden md:block">
        <div className="grid grid-cols-7 border-b border-line text-xs font-medium text-ink-4">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
            <div key={d} className="px-2 py-2">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {days.map((d) => {
            const list = on(d);
            return (
              <div
                key={d.toISOString()}
                onClick={onDayClick ? () => onDayClick(d) : undefined}
                className={cn(
                  "min-h-24 border-r border-b border-divider p-1.5 [&:nth-child(7n)]:border-r-0",
                  !isSameMonth(d, month) && "bg-subtle text-ink-5",
                  onDayClick && "cursor-pointer hover:bg-subtle",
                )}
              >
                <span
                  className={cn(
                    "mb-1 inline-grid size-6 place-items-center rounded-full text-xs tabular-nums",
                    isSameDay(d, today) && "bg-brand font-semibold text-white",
                  )}
                >
                  {format(d, "d")}
                </span>
                <div className="flex flex-col gap-0.5">
                  {list.slice(0, 3).map(chip)}
                  {list.length > 3 ? (
                    <span className="px-1 text-[11px] text-ink-4">
                      +{list.length - 3} more
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <ul className="divide-y divide-divider md:hidden">
        {monthEvents.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-ink-4">
            Nothing this month
          </li>
        ) : null}
        {monthEvents.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              onClick={() => onEventClick?.(e)}
              className="flex w-full items-center gap-3 px-4 py-3 text-left"
            >
              <span className="w-12 text-center">
                <span className="block text-[11px] text-ink-4 uppercase">
                  {format(e.date, "EEE")}
                </span>
                <span className="block text-lg font-semibold tabular-nums">
                  {format(e.date, "d")}
                </span>
              </span>
              <span
                className="size-2 rounded-full"
                style={{ background: e.color ?? "var(--brand)" }}
              />
              <span className="text-sm font-medium">{e.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export type BoardColumn = {
  id: string;
  name: string;
  color?: string;
  /** Extra header content under the name (column value, share bar). */
  meta?: ReactNode;
  /** Shown under the cards (e.g. "+ 3 more"). */
  footer?: ReactNode;
};
export type BoardItem = { id: string; name: string; column: string } & Record<
  string,
  unknown
>;

/** Drag-and-drop status board (states board, deals, maintenance tickets). Scrolls sideways on small screens. */
export function KanbanBoard<T extends BoardItem>({
  columns,
  items,
  onItemsChange,
  renderCard,
}: {
  columns: BoardColumn[];
  items: T[];
  onItemsChange: (items: T[]) => void;
  renderCard: (item: T) => ReactNode;
}) {
  return (
    <div className="overflow-x-auto pb-2">
      <KanbanProvider
        columns={columns}
        data={items}
        onDataChange={onItemsChange}
        className="grid-flow-col auto-cols-[minmax(260px,1fr)]"
      >
        {(col) => (
          <KBoard
            key={col.id}
            id={col.id}
            className="rounded-card border-line bg-subtle"
          >
            <KanbanHeader className="flex items-center gap-2 px-3 pt-3">
              <span
                className="size-2 rounded-full"
                style={{
                  background: (col as BoardColumn).color ?? "var(--ink-4)",
                }}
              />
              {col.name}
              <span className="ml-auto text-xs font-normal text-ink-4 tabular-nums">
                {items.filter((i) => i.column === col.id).length}
              </span>
            </KanbanHeader>
            {(col as BoardColumn).meta ? <div className="px-3 text-xs text-ink-3">{(col as BoardColumn).meta}</div> : null}
            <KanbanCards id={col.id}>
              {(item: T) => (
                <KanbanCard
                  key={item.id}
                  id={item.id}
                  name={item.name}
                  column={item.column}
                  className="rounded-[12px] border-line bg-surface shadow-none"
                >
                  {renderCard(item)}
                </KanbanCard>
              )}
            </KanbanCards>
            {(col as BoardColumn).footer ? <div className="px-3 pb-3">{(col as BoardColumn).footer}</div> : null}
          </KBoard>
        )}
      </KanbanProvider>
    </div>
  );
}
