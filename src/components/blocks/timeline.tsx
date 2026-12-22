import { ArrowRightIcon, CheckIcon, LockIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PersonAvatar } from "@/components/ui/identity";
import { cn } from "@/lib/utils";

export type StepState =
  "done" | "current" | "upcoming" | "optional" | "blocked";
export type Step = { label: ReactNode; meta?: ReactNode; state: StepState };

function StepDot({ state, index }: { state: StepState; index: number }) {
  return (
    <span
      className={cn(
        "relative z-[1] grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold",
        state === "done" && "bg-brand text-white",
        state === "current" && "bg-brand text-white ring-4 ring-brand-ring",
        state === "upcoming" &&
          "border-[1.5px] border-line-strong bg-surface text-ink-4",
        state === "optional" &&
          "border-[1.5px] border-dashed border-line-strong bg-surface text-ink-5",
        state === "blocked" && "bg-danger text-white",
      )}
    >
      {state === "done" ? (
        <CheckIcon className="size-4" strokeWidth={3} />
      ) : state === "blocked" ? (
        <LockIcon className="size-3.5" />
      ) : (
        index + 1
      )}
    </span>
  );
}

/** Horizontal lifecycle tracker: Submitted ✓ — Manager ✓ — Finance (current) — Payment — Receipts. */
export function Tracker({
  steps,
  className,
}: {
  steps: Step[];
  className?: string;
}) {
  return (
    <ol
      className={cn("flex w-full items-start overflow-x-auto pb-1", className)}
    >
      {steps.map((s, i) => (
        <li
          key={i}
          className="relative flex min-w-[4.5rem] flex-1 flex-col items-center text-center"
        >
          {i > 0 ? (
            <span
              aria-hidden
              className={cn(
                "absolute top-3.5 right-1/2 left-[-50%] h-0.5",
                s.state === "done" || s.state === "current"
                  ? "bg-brand"
                  : "bg-line",
              )}
            />
          ) : null}
          <StepDot state={s.state} index={i} />
          <span
            className={cn(
              "mt-2 text-[13px] font-medium",
              s.state === "current" ? "text-brand-ink" : "text-ink-2",
            )}
          >
            {s.label}
          </span>
          {s.meta ? <span className="text-xs text-ink-4">{s.meta}</span> : null}
        </li>
      ))}
    </ol>
  );
}

/** Vertical approval path (S34, S37 test box). */
export function VerticalPath({
  steps,
  className,
}: {
  steps: Step[];
  className?: string;
}) {
  return (
    <ol className={cn("relative", className)}>
      {steps.map((s, i) => (
        <li key={i} className="relative flex gap-3 pb-4 last:pb-0">
          {i < steps.length - 1 ? (
            <span
              aria-hidden
              className={cn(
                "absolute top-7 bottom-0 left-3.5 w-0.5",
                s.state === "done" ? "bg-brand" : "bg-line",
              )}
            />
          ) : null}
          <StepDot state={s.state} index={i} />
          <div className="min-w-0 pt-1">
            <div
              className={cn(
                "text-sm",
                s.state === "current" ? "font-semibold text-ink" : "text-ink-2",
              )}
            >
              {s.label}
            </div>
            {s.meta ? <div className="text-xs text-ink-4">{s.meta}</div> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

export type ActivityItem = {
  id: string;
  actor: string;
  action: ReactNode;
  time: ReactNode;
  quote?: ReactNode;
};

/** Approval trail / activity feed: avatar · who did what · when · optional quote. */
export function ActivityTimeline({
  items,
  className,
}: {
  items: ActivityItem[];
  className?: string;
}) {
  return (
    <ul className={cn("flex flex-col gap-3", className)}>
      {items.map((it) => (
        <li key={it.id} className="flex gap-3">
          <PersonAvatar name={it.actor} size="xs" className="mt-0.5" />
          <div className="min-w-0 text-sm">
            <div className="text-ink-2">
              <span className="font-medium text-ink">{it.actor}</span>{" "}
              {it.action}
            </div>
            <div className="text-xs text-ink-4">{it.time}</div>
            {it.quote ? (
              <blockquote className="mt-1 border-l-2 border-line pl-2 text-[13px] text-ink-3 italic">
                {it.quote}
              </blockquote>
            ) : null}
          </div>
        </li>
      ))}
    </ul>
  );
}

export type DiffChange = {
  field: ReactNode;
  before: ReactNode;
  after: ReactNode;
  unchanged?: boolean;
};

/** Before → after rows (audit log, publish rules, budget move). */
export function DiffBlock({
  changes,
  className,
}: {
  changes: DiffChange[];
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-[12px] bg-subtle p-3",
        className,
      )}
    >
      {changes.map((c, i) => (
        <div
          key={i}
          className="grid gap-1 text-sm md:grid-cols-[minmax(8rem,auto)_1fr] md:items-center md:gap-3"
        >
          <span className="font-mono text-xs text-ink-4">{c.field}</span>
          {c.unchanged ? (
            <span className="text-ink-3">
              {c.after} <span className="text-xs text-ink-5">(unchanged)</span>
            </span>
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              <span className="rounded-[6px] bg-danger-tint px-1.5 text-danger line-through">
                {c.before}
              </span>
              <ArrowRightIcon
                className="size-3.5 text-ink-5"
                aria-label="changed to"
              />
              <span className="rounded-[6px] bg-success-tint px-1.5 text-success">
                {c.after}
              </span>
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
