"use client";

import { LifeBuoyIcon, PlusIcon } from "lucide-react";
import Link from "next/link";
import type { FormEvent, ReactNode, Ref } from "react";
import { Button } from "@/components/ui/button";
import { StatusCircle } from "@/components/ui/indicators";
import { ProgressBar } from "@/components/ui/progress-bar";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/** Eyebrow "STEP 3 · MONEY", the step H1 (focus target on step change) and one lead line. */
export function StepHeading({
  eyebrow,
  title,
  description,
  headingRef,
  className,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
  className?: string;
}) {
  return (
    <header className={cn("flex flex-col gap-2", className)}>
      {eyebrow ? (
        <p className="text-xs font-semibold tracking-[0.08em] text-brand-ink uppercase">
          {eyebrow}
        </p>
      ) : null}
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="text-[clamp(1.5rem,1.2rem+1.2vw,2rem)] leading-tight font-semibold text-balance outline-none"
      >
        {title}
      </h1>
      {description ? (
        <p className="max-w-prose text-[15px] text-pretty text-ink-3">
          {description}
        </p>
      ) : null}
    </header>
  );
}

/**
 * Brand-framed row of fields + Add (setup accounts, "Fix all like this"). A real form, so Enter adds.
 * Fields wrap: one per line on phones, side by side when the card is wide (container query).
 */
export function InlineAddRow({
  children,
  onAdd,
  canAdd,
  addLabel = "Add",
  label = "Add a row",
  className,
}: {
  children: ReactNode;
  onAdd: () => void;
  canAdd: boolean;
  addLabel?: string;
  /** Accessible name of the form. */
  label?: string;
  className?: string;
}) {
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (canAdd) onAdd();
  };
  return (
    <form
      aria-label={label}
      onSubmit={submit}
      className={cn(
        "@container rounded-card border-[1.5px] border-brand/60 bg-brand-tint/40 p-3 ring-3 ring-brand-ring/40 sm:p-4",
        className,
      )}
    >
      <div className="flex flex-col gap-3 @2xl:flex-row @2xl:items-end">
        <div className="grid min-w-0 flex-1 grid-cols-1 gap-3 @md:grid-cols-2 @2xl:flex @2xl:[&>*]:min-w-0 @2xl:[&>*]:flex-1 [&_input]:max-md:h-11">
          {children}
        </div>
        <Button
          type="submit"
          disabled={!canAdd}
          className="max-md:h-11 @max-2xl:w-full"
        >
          <PlusIcon /> {addLabel}
        </Button>
      </div>
    </form>
  );
}

export type StepState = "done" | "current" | "upcoming" | "skipped";
export type RailStep = {
  id: string;
  label: string;
  summary?: ReactNode;
  state: StepState;
  href?: string;
};

function StepMarker({ state, index }: { state: StepState; index: number }) {
  if (state === "done") return <StatusCircle state="done" className="size-6" />;
  if (state === "skipped")
    return <StatusCircle state="skipped" className="size-6" />;
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums",
        state === "current"
          ? "bg-brand text-white shadow-glow"
          : "border-[1.5px] border-line-strong bg-surface text-ink-4",
      )}
    >
      {index + 1}
    </span>
  );
}

const stateWord: Record<StepState, string> = {
  done: "done",
  current: "current step",
  upcoming: "not started",
  skipped: "skipped",
};

/** "2 of 6 done" + bar. Also the compact header below lg ("Step 3 of 6"). */
export function StepCount({
  steps,
  compact,
  className,
}: {
  steps: RailStep[];
  compact?: boolean;
  className?: string;
}) {
  const done = steps.filter((s) => s.state === "done").length;
  const current = steps.findIndex((s) => s.state === "current");
  const label =
    compact && current >= 0
      ? `Step ${current + 1} of ${steps.length}`
      : `${done} of ${steps.length} done`;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-medium text-ink-2 tabular-nums">{label}</span>
        {compact && current >= 0 ? (
          <span className="truncate text-ink-4">{steps[current]!.label}</span>
        ) : null}
      </div>
      <ProgressBar
        value={steps.length ? done / steps.length : 0}
        label={`${done} of ${steps.length} steps done`}
      />
    </div>
  );
}

/**
 * Vertical setup rail: progress, steps with status + saved-answer summary, help card at the foot.
 * Done/skipped/current steps link back; upcoming ones say what to finish first.
 */
export function StepRail({
  steps,
  help,
  className,
}: {
  steps: RailStep[];
  /** Defaults to the "Need help?" card; pass null to hide. */
  help?: ReactNode;
  className?: string;
}) {
  const current = steps.find((s) => s.state === "current");
  return (
    <aside
      aria-label="Setup steps"
      className={cn("flex h-full flex-col gap-5", className)}
    >
      <StepCount steps={steps} />
      <ol className="flex flex-col border-t border-line pt-4">
        {steps.map((s, i) => {
          const last = i === steps.length - 1;
          const open = s.href && s.state !== "upcoming";
          const body = (
            <>
              <span className="relative flex flex-col items-center self-stretch">
                <StepMarker state={s.state} index={i} />
                {!last ? (
                  <span
                    aria-hidden
                    className={cn(
                      "mt-1 w-0.5 flex-1 rounded-full",
                      s.state === "done" ? "bg-success" : "bg-line",
                    )}
                  />
                ) : null}
              </span>
              <span className="flex min-w-0 flex-col pb-5">
                <span
                  className={cn(
                    "text-sm font-medium",
                    s.state === "current"
                      ? "text-brand-ink"
                      : s.state === "upcoming"
                        ? "text-ink-3"
                        : "text-ink",
                  )}
                >
                  {s.label}
                  <span className="sr-only">, {stateWord[s.state]}</span>
                </span>
                {s.summary ? (
                  <span
                    className={cn(
                      "text-xs text-pretty",
                      s.state === "current"
                        ? "text-brand-ink/80"
                        : "text-ink-4",
                    )}
                  >
                    {s.summary}
                  </span>
                ) : null}
              </span>
            </>
          );
          const row =
            "flex gap-3 rounded-control px-1 pt-0.5 outline-none focus-visible:ring-3 focus-visible:ring-brand-ring";
          return (
            <li key={s.id}>
              {open ? (
                <Link
                  href={s.href!}
                  aria-current={s.state === "current" ? "step" : undefined}
                  className={cn(row, "hover:bg-subtle")}
                >
                  {body}
                </Link>
              ) : s.state === "upcoming" && current ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      tabIndex={0}
                      aria-disabled
                      className={cn(row, "cursor-not-allowed")}
                    >
                      {body}
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="right">
                    Finish {current.label} first
                  </TooltipContent>
                </Tooltip>
              ) : (
                <div
                  aria-current={s.state === "current" ? "step" : undefined}
                  className={row}
                >
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      {help === undefined ? (
        <div className="mt-auto flex gap-3 rounded-card border border-line bg-surface p-4 text-sm shadow-xs">
          <LifeBuoyIcon
            aria-hidden
            className="mt-0.5 size-5 shrink-0 text-ink-3"
          />
          <div>
            <div className="font-semibold">Need help?</div>
            <p className="text-xs text-ink-4">
              Our team can set this up with you ·{" "}
              <a
                href="mailto:support@pec.rw?subject=Setup%20help"
                className="font-medium text-brand-ink hover:underline"
              >
                Book a call
              </a>
            </p>
          </div>
        </div>
      ) : (
        help
      )}
    </aside>
  );
}
