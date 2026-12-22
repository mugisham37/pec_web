"use client";

import {
  ArrowRightIcon,
  CheckCircle2Icon,
  LockIcon,
  LockOpenIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Panel, SummaryStrip } from "@/components/blocks/cards";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { StatusCircle, type CircleState } from "@/components/ui/indicators";
import { Money } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import { CheckItem } from "@/components/ui/rows";
import { cn } from "@/lib/utils";
import {
  LinesSkeleton,
  PanelBoundary,
  type AsyncProps,
} from "../scaffold/overview-page";

export type ReadinessCheck = {
  id: string;
  state: "ok" | "warn" | "fail" | "info";
  label: ReactNode;
  fix?: { label: string; href?: string; onClick?: () => void };
};

/** Blocking problems count; warnings don't block. */
export const readinessBlockers = (checks: ReadinessCheck[]) =>
  checks.filter((c) => c.state === "fail").length;

/**
 * "Ready to file?" / "Ready to decide?": ✓ / ⚠ / ✕ lines, each failing line with its fix,
 * and a summary of what blocks. Used by S25 S34 S35 S49.
 */
export function ReadinessChecklist({
  title = "Ready?",
  checks,
  ...state
}: AsyncProps & { title?: string; checks: ReadinessCheck[] | undefined }) {
  const blockers = readinessBlockers(checks ?? []);
  return (
    <Panel title={title}>
      <PanelBoundary
        {...state}
        skeleton={<LinesSkeleton rows={3} />}
        isEmpty={!checks?.length}
        empty={<p className="text-sm text-ink-4">No checks for this item.</p>}
      >
        <div className="flex flex-col">
          {(checks ?? []).map((c) => (
            <CheckItem
              key={c.id}
              state={c.state}
              action={
                c.fix && c.state !== "ok" ? (
                  c.fix.href ? (
                    <Button asChild variant="link" size="sm">
                      <Link href={c.fix.href}>{c.fix.label}</Link>
                    </Button>
                  ) : (
                    <Button variant="link" size="sm" onClick={c.fix.onClick}>
                      {c.fix.label}
                    </Button>
                  )
                ) : undefined
              }
            >
              {c.label}
            </CheckItem>
          ))}
        </div>
        <p
          role="status"
          className={cn(
            "mt-3 text-[13px] font-medium",
            blockers ? "text-danger" : "text-success",
          )}
        >
          {blockers
            ? `${blockers} thing${blockers === 1 ? "" : "s"} to fix first`
            : "All set"}
        </p>
      </PanelBoundary>
    </Panel>
  );
}

export type CloseTask = {
  id: string;
  title: string;
  detail?: string;
  state: CircleState;
  owner?: string;
  href?: string;
};

/**
 * Month-end close steps with progress; each step links to where it gets done. Used by S47.
 */
export function CloseChecklist({
  title = "Close checklist",
  tasks,
  ...state
}: AsyncProps & { title?: string; tasks: CloseTask[] | undefined }) {
  const done = (tasks ?? []).filter((t) => t.state === "done").length;
  const total = tasks?.length ?? 0;
  return (
    <Panel
      title={title}
      action={
        total && !state.error ? (
          <span className="text-xs text-ink-4 tabular-nums">
            {done} of {total} done
          </span>
        ) : null
      }
    >
      <PanelBoundary
        {...state}
        skeleton={<LinesSkeleton rows={5} />}
        isEmpty={total === 0}
        empty={<p className="text-sm text-ink-4">No close steps set up.</p>}
      >
        <ProgressBar
          value={total ? done / total : 0}
          label={`${done} of ${total} close steps done`}
          className="mb-3"
        />
        <ol className="divide-y divide-divider">
          {(tasks ?? []).map((t, i) => {
            const body = (
              <>
                <StatusCircle state={t.state} />
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block text-sm",
                      t.state === "done"
                        ? "text-ink-4"
                        : "font-medium text-ink",
                    )}
                  >
                    {i + 1}. {t.title}
                  </span>
                  {t.detail ? (
                    <span className="block text-xs text-ink-4">{t.detail}</span>
                  ) : null}
                </span>
                {t.owner ? (
                  <span className="text-xs text-ink-4 max-sm:hidden">
                    {t.owner}
                  </span>
                ) : null}
                {t.href ? (
                  <ArrowRightIcon className="size-4 text-ink-5" aria-hidden />
                ) : null}
              </>
            );
            return (
              <li key={t.id}>
                {t.href ? (
                  <Link
                    href={t.href}
                    className="flex items-center gap-3 py-2.5 hover:bg-subtle"
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 py-2.5">{body}</div>
                )}
              </li>
            );
          })}
        </ol>
      </PanelBoundary>
    </Panel>
  );
}

/**
 * A − B = C as joined stat cells ("Output VAT − Input VAT = VAT payable"). The result cell is
 * highlighted; `difference` adds a matched/unmatched note. Used by S43 S47 S49.
 */
export function EquationStrip({
  left,
  right,
  result,
  op = "minus",
  note,
}: {
  left: { label: string; amount: number };
  right: { label: string; amount: number };
  result: { label: string; amount: number };
  op?: "minus" | "plus";
  note?: ReactNode;
}) {
  const cell = (c: { label: string; amount: number }, strong?: boolean) => (
    <div>
      <div className="text-xs text-ink-4">{c.label}</div>
      <Money
        amount={c.amount}
        unit
        className={cn(
          "mt-0.5 block text-[clamp(1.05rem,2vw,1.375rem)] font-semibold",
          strong && "text-brand-ink",
        )}
      />
    </div>
  );
  return (
    <div className="flex flex-col gap-2">
      <SummaryStrip
        operators={[op === "minus" ? "minus" : null, "equals"]}
        highlightLast
      >
        {cell(left)}
        {cell(right)}
        {cell(result, true)}
      </SummaryStrip>
      {note ? <p className="text-[13px] text-ink-3">{note}</p> : null}
    </div>
  );
}

/**
 * Persistent page banner when a period is locked (or reopened). Used by S39 S46 S48 S49.
 */
export function PeriodLockBanner({
  period,
  lockedBy,
  reopened,
  onRequestReopen,
}: {
  period: string;
  lockedBy?: string;
  reopened?: boolean;
  onRequestReopen?: () => void;
}) {
  if (reopened)
    return (
      <Banner tone="warning">
        <span className="inline-flex items-center gap-2">
          <LockOpenIcon className="size-4" aria-hidden /> {period} was reopened.
          Changes now affect filed reports.
        </span>
      </Banner>
    );
  return (
    <Banner
      tone="warning"
      action={
        onRequestReopen ? (
          <Button variant="outline" size="sm" onClick={onRequestReopen}>
            Ask to reopen
          </Button>
        ) : undefined
      }
    >
      <span className="inline-flex items-center gap-2">
        <LockIcon className="size-4" aria-hidden /> Period {period} is locked
        {lockedBy ? ` by ${lockedBy}` : ""}. Changes need the CEO to reopen it.
      </span>
    </Banner>
  );
}

/** Small "Matched" confirmation used under an EquationStrip when the difference is zero. */
export function MatchedNote({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-success">
      <CheckCircle2Icon className="size-4" aria-hidden /> {children}
    </span>
  );
}
