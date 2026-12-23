"use client";

/** S59 Done ("PEC is ready"), the /setup entry redirect, and the Home resume card + guard. */

import { IS_API } from "@/data/api/source";
import { OrgGate, useOrgDb } from "@/data/api/org-db";
import { ArrowRightIcon, CheckIcon, MinusIcon, RocketIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/components/auth/session";
import { SuccessReceipt } from "@/components/blocks/states";
import { FocusTopBar } from "@/components/shell/focus-layout";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { ProgressBar } from "@/components/ui/progress-bar";
import { needsSetup, nextSetupStep, SETUP_STEPS } from "@/domain/settings";
import { formatDate } from "@/lib/format";
import { SETUP_DEFERRED_KEY, STEP_META, stepSummary } from "./setup-frame";

export function SetupDone() {
  const db = useOrgDb();
  const { user } = useSession();
  const router = useRouter();
  const s = db.company.setup;
  useEffect(() => {
    if (!s?.completedAt)
      router.replace(
        `/setup/${nextSetupStep({ steps: s?.steps ?? {} }) ?? "company"}`,
      );
  }, [s, router]);
  if (!s?.completedAt) return null;
  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <FocusTopBar
        title="Set up PEC"
        meta={`Finished ${formatDate(s.completedAt.slice(0, 10), "medium")}`}
        user={user ?? undefined}
      />
      <main
        id="main"
        className="mx-auto w-full max-w-xl flex-1 px-4 py-8 md:py-14"
      >
        <div className="rounded-card border border-line bg-surface px-4 shadow-xs sm:px-8">
          <SuccessReceipt
            title="PEC is ready"
            description={`Set up on ${formatDate(s.completedAt.slice(0, 10), "medium")}. Change any of this in Settings.`}
            actions={
              <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
                <Button asChild variant="outline" className="max-sm:h-11">
                  <Link href="/settings/import/tenants">Import tenants</Link>
                </Button>
                <Button asChild variant="outline" className="max-sm:h-11">
                  <Link href="/real-estate/properties/new">Add a property</Link>
                </Button>
                <Button asChild className="max-sm:h-11">
                  <Link href="/">
                    Go to My work <ArrowRightIcon />
                  </Link>
                </Button>
              </div>
            }
          >
            <ul className="w-full divide-y divide-divider text-left text-sm">
              {SETUP_STEPS.map((id) => {
                const done = s.steps[id] === "done";
                return (
                  <li key={id} className="flex items-center gap-3 py-2.5">
                    {done ? (
                      <CheckIcon
                        aria-hidden
                        className="size-4 shrink-0 text-success"
                      />
                    ) : (
                      <MinusIcon
                        aria-hidden
                        className="size-4 shrink-0 text-ink-4"
                      />
                    )}
                    <span className="w-28 shrink-0 font-medium">
                      {STEP_META[id].label}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-ink-3">
                      {done ? (
                        stepSummary(db, id)
                      ) : (
                        <Link
                          href={`/setup/${id}`}
                          className="text-brand-ink underline-offset-2 hover:underline"
                        >
                          Skipped · finish now
                        </Link>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </SuccessReceipt>
        </div>
        <p className="mt-4 text-center text-sm text-ink-4">
          <Link href="/settings" className="underline-offset-2 hover:underline">
            Change settings
          </Link>
        </p>
      </main>
    </div>
  );
}

/** `/setup`: first unfinished step, or Done when complete. */
export function SetupEntry() {
  const db = useOrgDb();
  const router = useRouter();
  const s = db.company.setup;
  useEffect(() => {
    router.replace(
      s?.completedAt
        ? "/setup/done"
        : `/setup/${nextSetupStep({ steps: s?.steps ?? {} }) ?? "invite"}`,
    );
  }, [s, router]);
  return null;
}

/**
 * Home: sends admin/CEO into the wizard once per session while setup is open ("Save & finish later"
 * stops it), then shows a resume card. Everyone else sees who is setting PEC up.
 */
export function SetupResumeCard() {
  const { user } = useSession();
  if (!IS_API) return <ResumeCard />;
  // Only admins and the CEO may read setup state; this card sits outside the settings screens.
  return user && (user.role === "system-admin" || user.role === "ceo") ? (
    <OrgGate part="org" fallback={null}>
      <ResumeCard />
    </OrgGate>
  ) : null;
}

function ResumeCard() {
  const db = useOrgDb();
  const { user } = useSession();
  const router = useRouter();
  const s = db.company.setup;
  const owner = needsSetup(user, db.company);
  useEffect(() => {
    if (owner && !sessionStorage.getItem(SETUP_DEFERRED_KEY))
      router.replace("/setup");
  }, [owner, router]);
  if (!user || s?.completedAt) return null;
  if (!owner) {
    const admin = db.users.find(
      (u) => u.role === "system-admin" && u.status === "active",
    );
    return (
      <Banner tone="info">
        PEC is still being set up{admin ? ` by ${admin.name}` : ""}. Some
        numbers may be missing.
      </Banner>
    );
  }
  const done = SETUP_STEPS.filter((id) => s?.steps[id] === "done").length;
  const next = nextSetupStep({ steps: s?.steps ?? {} });
  return (
    <section
      aria-label="Finish setting up PEC"
      className="flex flex-col gap-3 rounded-card border border-brand/40 bg-brand-tint/40 p-4 sm:flex-row sm:items-center sm:gap-5"
    >
      <RocketIcon
        aria-hidden
        className="size-6 shrink-0 text-brand-ink max-sm:hidden"
      />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Finish setting up PEC</p>
        <p className="text-sm text-ink-3">
          {done} of {SETUP_STEPS.length} done
          {next ? ` · next: ${STEP_META[next].label}` : ""}
        </p>
        <ProgressBar
          value={done / SETUP_STEPS.length}
          label={`${done} of ${SETUP_STEPS.length} setup steps done`}
          className="mt-2 max-w-xs"
        />
      </div>
      <Button asChild className="max-sm:h-11">
        <Link href="/setup">
          Resume <ArrowRightIcon />
        </Link>
      </Button>
    </section>
  );
}
