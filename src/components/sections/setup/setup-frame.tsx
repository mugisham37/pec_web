"use client";

/**
 * S59 setup controller: rail state from company.setup, step heading, footer (Back · Skip · Continue),
 * Save & finish later, Ctrl/⌘+Enter, focus on the H1 at each step. Each step renders its body inside.
 */

import { useOrgDb } from "@/data/api/org-db";
import { ArrowLeftIcon, ArrowRightIcon, PhoneIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useSession } from "@/components/auth/session";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { StepHeading, type RailStep } from "@/components/blocks/steps";
import { SetupLayout } from "@/components/shell/focus-layout";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { setupApi } from "@/data/api";
import type { DB } from "@/data/schema";
import { SETUP_STEPS, type SetupStepId } from "@/domain/settings";
import { useOnline } from "@/hooks/use-online";
import { errorText, notify } from "@/lib/feedback";
import { formatRWF } from "@/lib/format";

export const SETUP_DEFERRED_KEY = "pec:setup-deferred";

export const STEP_META: Record<
  SetupStepId,
  { label: string; hint: string; skippable: boolean }
> = {
  company: {
    label: "Company",
    hint: "Name, TIN, books start",
    skippable: false,
  },
  departments: {
    label: "Departments",
    hint: "Which parts of PEC you run",
    skippable: false,
  },
  money: {
    label: "Money",
    hint: "Bank accounts and mobile money",
    skippable: true,
  },
  taxes: { label: "Taxes", hint: "VAT, PAYE, WHT, RSSB", skippable: true },
  approvals: { label: "Approvals", hint: "Who approves what", skippable: true },
  invite: { label: "Invite people", hint: "Add your team", skippable: true },
};

const spacedTin = (t: string) =>
  t.replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3");
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/** One-line saved answer per step, read from the real stores (shown in the rail and on Done). */
export function stepSummary(db: DB, id: SetupStepId): string | undefined {
  const c = db.company;
  switch (id) {
    case "company":
      return `${c.legalName ?? c.name} · TIN ${spacedTin(c.tin)}`;
    case "departments":
      return db.departments
        .filter((d) => !d.archived)
        .map((d) => d.name)
        .join(", ");
    case "money": {
      const total = db.accounts.reduce((s, a) => s + a.openingBalance, 0);
      return db.accounts.length
        ? `${plural(db.accounts.length, "account")} · ${formatRWF(total)} RWF`
        : undefined;
    }
    case "taxes":
      return (
        [
          c.vatRegistered ? "VAT" : null,
          c.taxes?.paye !== false ? "PAYE" : null,
          c.taxes?.wht ? "WHT" : null,
          c.taxes?.rssbNumber ? "RSSB" : null,
        ]
          .filter(Boolean)
          .join(", ") || "No taxes yet"
      );
    case "approvals": {
      const n = db.approvalRules.filter(
        (r) => r.subject === "requisition" && r.enabled,
      ).length;
      return plural(n, "spending rule");
    }
    case "invite": {
      const n = db.users.filter((u) => u.status === "invited").length;
      return n ? plural(n, "invite") + " pending" : undefined;
    }
  }
}

export function railSteps(db: DB, current?: SetupStepId): RailStep[] {
  const saved = db.company.setup?.steps ?? {};
  return SETUP_STEPS.map((id) => {
    const s = saved[id];
    const state =
      id === current
        ? "current"
        : s === "done"
          ? "done"
          : s === "skipped"
            ? "skipped"
            : "upcoming";
    return {
      id,
      label: STEP_META[id].label,
      summary:
        state === "done"
          ? (stepSummary(db, id) ?? STEP_META[id].hint)
          : STEP_META[id].hint,
      state,
      href: `/setup/${id}`,
    };
  });
}

export function SetupHelp() {
  return (
    <div className="flex gap-3 rounded-card border border-line bg-surface p-3.5 text-sm shadow-xs">
      <PhoneIcon aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-4" />
      <p className="text-ink-3">
        <span className="block font-medium text-ink">Need help?</span>
        Our team can set this up with you ·{" "}
        <a
          href="tel:+250788300100"
          className="font-medium text-brand-ink underline-offset-2 hover:underline"
        >
          Book a call
        </a>
      </p>
    </div>
  );
}

export function SetupFrame({
  step,
  title,
  description,
  summary,
  onContinue,
  continueLabel,
  busy,
  children,
}: {
  step: SetupStepId;
  title: ReactNode;
  description?: ReactNode;
  /** Live line on the left of the footer ("4 accounts · 64,080,000 RWF opening"). */
  summary?: ReactNode;
  /** Validate + save. Return false to stay on the step. */
  onContinue: () => Promise<boolean | void>;
  continueLabel?: string;
  busy?: boolean;
  children: ReactNode;
}) {
  const db = useOrgDb();
  const { user } = useSession();
  const router = useRouter();
  const online = useOnline();
  const heading = useRef<HTMLHeadingElement>(null);
  const [moving, setMoving] = useState(false);
  const [confirmSkipped, setConfirmSkipped] = useState(false);
  const i = SETUP_STEPS.indexOf(step);
  const next = SETUP_STEPS[i + 1];
  const prev = SETUP_STEPS[i - 1];
  const meta = STEP_META[step];

  useEffect(() => heading.current?.focus({ preventScroll: true }), [step]);

  const finish = async () => {
    try {
      await setupApi.completeSetup();
      sessionStorage.removeItem(SETUP_DEFERRED_KEY);
      router.push("/setup/done");
    } catch (e) {
      notify.error(errorText(e));
    }
  };
  const advance = async (state: "done" | "skipped") => {
    await setupApi.setSetupStep(step, state);
    if (next) return router.push(`/setup/${next}`);
    const skipped =
      SETUP_STEPS.filter(
        (s) => s !== step && db.company.setup?.steps[s] !== "done",
      ).length + (state === "skipped" ? 1 : 0);
    if (skipped) setConfirmSkipped(true);
    else await finish();
  };
  const go = async () => {
    if (moving || busy) return;
    setMoving(true);
    try {
      const ok = await onContinue();
      if (ok === false) return;
      if (!online)
        return notify.info(
          "Saved on this device",
          "This step is marked done when you're back online.",
        );
      await advance("done");
    } catch (e) {
      notify.error(`Couldn't save ${meta.label}`, { description: errorText(e) });
    } finally {
      setMoving(false);
    }
  };
  const skip = async () => {
    setMoving(true);
    try {
      await advance("skipped");
    } catch (e) {
      notify.error(errorText(e));
    } finally {
      setMoving(false);
    }
  };
  const saveLater = () => {
    sessionStorage.setItem(SETUP_DEFERRED_KEY, "1");
    notify.info("Setup saved. Pick up from Home any time.");
    router.push("/");
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        void go();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const label =
    continueLabel ??
    (next ? `Continue to ${STEP_META[next].label}` : "Finish setup");
  const skippedCount = SETUP_STEPS.filter(
    (s) => db.company.setup?.steps[s] === "skipped",
  ).length;

  return (
    <SetupLayout
      steps={railSteps(db, step)}
      user={user ?? undefined}
      onSaveLater={saveLater}
      help={<SetupHelp />}
      footer={
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p
            aria-live="polite"
            className="min-w-0 truncate text-sm font-semibold text-ink tabular-nums"
          >
            {summary}
          </p>
          <div className="flex items-center gap-2">
            {prev ? (
              <Button
                variant="outline"
                className="max-sm:size-11 max-sm:px-0"
                aria-label="Back"
                onClick={() => router.push(`/setup/${prev}`)}
              >
                <ArrowLeftIcon className="sm:hidden" />
                <span className="max-sm:hidden">Back</span>
              </Button>
            ) : null}
            {meta.skippable ? (
              <Button
                variant="ghost"
                className="max-sm:h-11"
                disabled={moving}
                onClick={skip}
              >
                <span className="sm:hidden">Skip</span><span className="max-sm:hidden">Skip for now</span>
              </Button>
            ) : null}
            <Button
              className="max-sm:h-11 max-sm:flex-1"
              disabled={moving || busy}
              onClick={go}
            >
              {label} {next ? <ArrowRightIcon /> : null}
            </Button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-6">
        {!online ? (
          <Banner tone="warning">
            You&apos;re offline. Your answers are saved on this device.
          </Banner>
        ) : null}
        <StepHeading
          eyebrow={`Step ${i + 1} · ${meta.label}`}
          title={title}
          description={description}
          headingRef={heading}
        />
        {children}
      </div>
      <ConfirmDialog
        open={confirmSkipped}
        onOpenChange={setConfirmSkipped}
        title={`${plural(skippedCount || 1, "step")} skipped`}
        description="You can finish them from Home. PEC works without them."
        confirmLabel="Finish setup"
        onConfirm={() => (setConfirmSkipped(false), void finish())}
      />
    </SetupLayout>
  );
}
