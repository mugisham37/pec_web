"use client";

import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  CheckIcon,
  CloudIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { StickyFooterBar } from "@/components/blocks/bars";
import { PageHeader } from "@/components/blocks/entity-header";
import { Tracker } from "@/components/blocks/timeline";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { now } from "@/data/clock";
import { formatRelative } from "@/lib/format";
import { fadeSwap } from "@/lib/motion";

export type DraftState = {
  status: "idle" | "saving" | "saved" | "error";
  savedAt?: Date;
  retry?: () => void;
};

/**
 * Debounced autosave. Calls `save(value)` `delay` ms after the last change (never on mount)
 * and reports a DraftState for DraftStatus. Errors keep the data and offer Retry.
 */
export function useAutosave<T>(
  value: T,
  save: (v: T) => Promise<unknown>,
  delay = 800,
): DraftState {
  const [state, setState] = useState<DraftState>({ status: "idle" });
  const first = useRef(true);
  const latest = useRef(value);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
    latest.current = value;
  });
  const run = useCallback(async () => {
    setState((s) => ({ ...s, status: "saving" }));
    try {
      await saveRef.current(latest.current);
      setState({ status: "saved", savedAt: now() });
    } catch {
      setState((s) => ({ ...s, status: "error" }));
    }
  }, []);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(run, delay);
    return () => clearTimeout(t);
  }, [value, delay, run]);
  return { ...state, retry: run };
}

/** "Saving…" · "Draft saved · 2 min" · "Couldn't save draft. Retry". Polite live region. */
export function DraftStatus({ state }: { state: DraftState }) {
  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-1.5 text-[13px] text-ink-4"
    >
      {state.status === "saving" ? (
        <>
          <Spinner className="size-3.5" /> Saving…
        </>
      ) : state.status === "saved" ? (
        <>
          <CheckIcon className="size-3.5 text-success" /> Draft saved
          {state.savedAt ? (
            <span className="max-sm:hidden">
              {" "}
              · {formatRelative(state.savedAt, now())}
            </span>
          ) : null}
        </>
      ) : state.status === "error" ? (
        <>
          <AlertCircleIcon className="size-3.5 text-danger" />
          <span className="text-danger">Couldn&apos;t save draft.</span>
          {state.retry ? (
            <Button variant="link" size="sm" onClick={state.retry}>
              Retry
            </Button>
          ) : null}
        </>
      ) : (
        <>
          <CloudIcon className="size-3.5" /> Drafts save automatically
        </>
      )}
    </span>
  );
}

export type WizardStep = {
  id: string;
  label: string;
  content: ReactNode;
  /** False disables Continue; `blockedReason` says why. */
  canContinue?: boolean;
  blockedReason?: string;
  continueLabel?: string;
  optional?: boolean;
};

/**
 * Multi-step create flow as a page: tracker, one step per screen, aside preview/summary,
 * autosave status and a sticky Back / Continue footer. The step index is controlled so the
 * page can keep it in the URL (`?step=`). Used by S10 S12 S21 S28 S34 S40.
 */
export function WizardPage({
  title,
  description,
  back,
  steps,
  step,
  onStepChange,
  aside,
  draft,
  onFinish,
  finishing,
  finishLabel = "Finish",
  done,
}: {
  title: ReactNode;
  description?: ReactNode;
  back?: { href: string; label: string };
  steps: WizardStep[];
  step: number;
  onStepChange: (i: number) => void;
  aside?: ReactNode;
  draft?: DraftState;
  onFinish: () => void;
  finishing?: boolean;
  finishLabel?: string;
  /** Replaces the steps after finishing (SuccessReceipt). */
  done?: ReactNode;
}) {
  const i = Math.min(Math.max(step, 0), steps.length - 1);
  const current = steps[i]!;
  const last = i === steps.length - 1;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  // Move focus to the new step's heading so keyboard and screen-reader users land in context.
  useEffect(() => {
    if (moved.current) headingRef.current?.focus();
    moved.current = true;
  }, [i]);

  return (
    <div className="flex flex-col gap-5 md:gap-6">
      <PageHeader
        title={title}
        description={description}
        back={back}
        actions={draft && !done ? <DraftStatus state={draft} /> : null}
      />
      <Tracker
        steps={steps.map((s, k) => ({
          label: s.label,
          state:
            done || k < i
              ? "done"
              : k === i
                ? "current"
                : s.optional
                  ? "optional"
                  : "upcoming",
        }))}
        className="max-md:hidden"
      />
      <p className="text-[13px] font-medium text-ink-4 md:hidden">
        Step {i + 1} of {steps.length} · {current.label}
      </p>
      <div
        className={
          aside ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]" : undefined
        }
      >
        <div className="min-w-0 rounded-card border border-line bg-surface p-4 shadow-xs md:p-6">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={done ? "done" : current.id}
              variants={fadeSwap}
              initial="initial"
              animate="animate"
              exit="exit"
            >
              {done ?? (
                <>
                  <h2
                    ref={headingRef}
                    tabIndex={-1}
                    className="mb-4 text-lg font-semibold outline-none"
                  >
                    {current.label}
                  </h2>
                  {current.content}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
        {aside ? (
          <aside className="flex flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
            {aside}
          </aside>
        ) : null}
      </div>
      {done ? null : (
        <StickyFooterBar
          summary={
            current.canContinue === false && current.blockedReason ? (
              <span className="text-ink-4">{current.blockedReason}</span>
            ) : null
          }
        >
          <Button
            variant="ghost"
            onClick={() => onStepChange(i - 1)}
            disabled={i === 0}
          >
            <ArrowLeftIcon /> Back
          </Button>
          <Button
            disabled={current.canContinue === false}
            loading={last && finishing}
            onClick={() => (last ? onFinish() : onStepChange(i + 1))}
          >
            {current.continueLabel ?? (last ? finishLabel : "Continue")}
          </Button>
        </StickyFooterBar>
      )}
    </div>
  );
}
