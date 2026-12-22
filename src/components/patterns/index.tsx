"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowLeftIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Tracker, type Step } from "@/components/blocks/timeline";
import { Button } from "@/components/ui/button";
import { fadeSwap } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * List page: header, filter bar, table; the selected row opens in a side panel
 * (pass a SidePanel as `panel`; it overlays, so the table keeps its width).
 */
export function ListWithSidePanel({
  header,
  filters,
  children,
  panel,
}: {
  header: ReactNode;
  filters?: ReactNode;
  children: ReactNode;
  panel?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5">
      {header}
      {filters ? (
        <div className="flex flex-wrap items-center gap-2">{filters}</div>
      ) : null}
      {children}
      {panel}
    </div>
  );
}

/** Form on the left, sticky summary card on the right (stacks under on tablet/phone). */
export function FormPageWithSummary({
  header,
  children,
  summary,
}: {
  header: ReactNode;
  children: ReactNode;
  summary: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      {header}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="flex min-w-0 flex-col gap-6">{children}</div>
        <aside className="lg:sticky lg:top-24 lg:self-start">{summary}</aside>
      </div>
    </div>
  );
}

/** Dashboard: KPI row, then a 12-column grid. Children set their own span via `DashboardGrid.Item`. */
export function DashboardGrid({
  kpis,
  children,
}: {
  kpis?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      {kpis}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">{children}</div>
    </div>
  );
}
DashboardGrid.Item = function DashboardItem({
  span = 6,
  children,
  className,
}: {
  span?: 4 | 5 | 6 | 7 | 8 | 12;
  children: ReactNode;
  className?: string;
}) {
  const spans = {
    4: "lg:col-span-4",
    5: "lg:col-span-5",
    6: "lg:col-span-6",
    7: "lg:col-span-7",
    8: "lg:col-span-8",
    12: "lg:col-span-12",
  };
  return (
    <div className={cn("min-w-0", spans[span], className)}>{children}</div>
  );
};

export type FlowStep = {
  id: string;
  label: string;
  content: ReactNode;
  canContinue?: boolean;
  continueLabel?: string;
};

/**
 * Multi-step flow (record payment, setup wizard, import): tracker on top, one step at a time,
 * Back / Continue below. `onFinish` runs on the last step.
 */
export function StepFlow({
  steps,
  onFinish,
  finishing,
  done,
}: {
  steps: FlowStep[];
  onFinish: () => void;
  finishing?: boolean;
  /** Shown instead of the steps after finishing (e.g. SuccessReceipt). */
  done?: ReactNode;
}) {
  const [i, setI] = useState(0);
  const step = steps[i]!;
  const last = i === steps.length - 1;
  const tracker: Step[] = steps.map((s, k) => ({
    label: s.label,
    state: done || k < i ? "done" : k === i ? "current" : "upcoming",
  }));
  return (
    <div className="flex flex-col gap-6">
      <Tracker steps={tracker} />
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={done ? "done" : step.id}
          variants={fadeSwap}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          {done ?? step.content}
        </motion.div>
      </AnimatePresence>
      {done ? null : (
        <div className="flex items-center justify-between gap-2 border-t border-line pt-4">
          <Button
            variant="ghost"
            onClick={() => setI(i - 1)}
            disabled={i === 0}
          >
            <ArrowLeftIcon /> Back
          </Button>
          <Button
            disabled={step.canContinue === false}
            loading={last && finishing}
            onClick={() => (last ? onFinish() : setI(i + 1))}
          >
            {step.continueLabel ?? (last ? "Finish" : "Continue")}
          </Button>
        </div>
      )}
    </div>
  );
}
