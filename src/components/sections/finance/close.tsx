"use client";

import {
  CheckCircle2Icon,
  ChevronRightIcon,
  CircleDashedIcon,
  CircleIcon,
  ClipboardListIcon,
  DownloadIcon,
  LockIcon,
  UnlockIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useCan, useSession } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { PageHeader } from "@/components/blocks/entity-header";
import { ConfirmDialog, Modal } from "@/components/blocks/overlays";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Textarea } from "@/components/ui/textarea";
import { MoneyField } from "@/components/ui/money-field";
import { useFinanceRefs } from "./parts";
import { financeApi, useQuery } from "@/data/api";
import { periodEnd, today, lastPeriods } from "@/data/clock";
import {
  monthLabel,
  monthOfPeriod,
  type CloseStatus,
  type CloseTaskView,
} from "@/data/selectors/finance-views";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF, formatRelative } from "@/lib/format";
import type { StatusTone } from "@/lib/tones";
import { cn } from "@/lib/utils";

const STATUS: Record<
  CloseStatus,
  { label: string; tone: StatusTone; icon: React.ReactNode }
> = {
  done: {
    label: "Done",
    tone: "success",
    icon: <CheckCircle2Icon className="size-5 text-success" />,
  },
  "in-progress": {
    label: "In progress",
    tone: "info",
    icon: <CircleDashedIcon className="size-5 text-info" />,
  },
  blocked: {
    label: "Blocker",
    tone: "danger",
    icon: <XCircleIcon className="size-5 text-danger" />,
  },
  "not-started": {
    label: "Not started",
    tone: "neutral",
    icon: <CircleIcon className="size-5 text-ink-5" />,
  },
};
const SECTIONS = [
  "Cash & bank",
  "Operations",
  "Adjustments",
  "Tax & review",
] as const;
const short = (p: string) => monthOfPeriod(p).slice(0, 3);

/** S47: month-end checklist (auto tasks read from the data, manual tasks ticked), readiness and sign-off. */
export function ClosePage({ period }: { period: string }) {
  const { user } = useSession();
  const canEdit = useCan("reconciliation", "edit");
  const res = useQuery(() => financeApi.getClose(period), [period]);
  const [lock, setLock] = useState(false);
  const [reopen, setReopen] = useState(false);
  const [count, setCount] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      notify.success(ok);
      return true;
    } catch (e) {
      notify.error("Couldn't save that.", { description: errorText(e) });
      return false;
    } finally {
      setBusy(false);
    }
  };
  const v = res.data;
  const label = monthLabel(period);
  const header = (
    <PageHeader
      back={{ href: "/finance/reconciliation", label: "Reconciliation" }}
      title={`Close ${label}`}
      description={
        v?.locked
          ? `Locked${v.lockedBy ? ` by ${v.lockedBy}` : ""}${v.mc?.lockedAt ? ` · ${formatDate(v.mc.lockedAt, "medium")}` : ""}`
          : `Lock the month once every task is done · numbers can change until then`
      }
      actions={
        v ? (
          <nav aria-label="Months" className="flex flex-wrap gap-1.5">
            {v.periods.slice(-4).map((p) => (
              <Link
                key={p.period}
                href={`/finance/close/${p.period}`}
                aria-current={p.period === period ? "page" : undefined}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm",
                  p.period === period
                    ? "border-brand bg-brand text-white"
                    : p.status === "locked"
                      ? "border-success/30 bg-success-soft"
                      : "border-line bg-surface hover:bg-sunken",
                )}
              >
                {short(p.period)} ·{" "}
                {p.status === "locked"
                  ? "locked"
                  : p.status === "in-review"
                    ? "in review"
                    : "in progress"}
              </Link>
            ))}
          </nav>
        ) : null
      }
    />
  );
  if (res.error && !v)
    return (
      <ErrorState
        title="Couldn't load the close."
        description={errorText(res.error)}
        onRetry={res.retry}
      />
    );
  if (!v) return <LinesSkeleton rows={12} />;
  if (!v.mc)
    return (
      <div className="flex flex-col gap-5">
        {header}
        <EmptyState
          icon={<ClipboardListIcon />}
          title={`${label} close hasn't started.`}
          description="Starting creates the checklist. Auto tasks fill in from reconciliations, bills and transactions."
          action={
            canEdit ? (
              <Button
                disabled={busy}
                onClick={() =>
                  run(
                    () => financeApi.startClose(period),
                    `Started the ${label} close.`,
                  )
                }
              >
                Start close
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  const total = v.tasks.length;
  const pct = total ? v.counts.done / total : 0;
  const isCeo = user?.role === "ceo";
  const lockLabel = isCeo
    ? `Lock ${label}`
    : v.status === "in-review"
      ? "Waiting for the CEO"
      : "Send to CEO to lock";
  const confirmText = `LOCK ${short(period).toUpperCase()} ${period.slice(0, 4)}`;
  return (
    <div className="flex flex-col gap-5">
      {header}
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-medium">
          {v.counts.done} of {total} done · {Math.round(pct * 100)}%
        </span>
        <ProgressBar
          className="min-w-40 flex-1"
          segments={[
            { value: pct, tone: "success", label: "Done" },
            {
              value: v.counts["in-progress"] / total,
              tone: "warning",
              label: "In progress",
            },
          ]}
          label={`${v.counts.done} of ${total} tasks done`}
        />
        {v.counts.blocked ? (
          <Chip tone="danger">{v.counts.blocked} blocker</Chip>
        ) : null}
        <Chip tone="info">{v.counts["in-progress"]} in progress</Chip>
        <Chip tone="neutral">{v.counts["not-started"]} not started</Chip>
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Panel title="Close checklist" bodyClassName="px-0 pb-2">
          {SECTIONS.map((s, i) => (
            <section key={s} aria-label={s}>
              <h3 className="px-5 pt-3 pb-1 text-[12px] font-semibold tracking-wide text-ink-3 uppercase">
                {i + 1}. {s}
              </h3>
              <ul>
                {v.tasks
                  .filter((t) => t.section === s)
                  .map((t) => (
                    <TaskRow
                      key={t.id}
                      t={t}
                      owner={v.ownerName(t.ownerId)}
                      editable={canEdit && !v.locked}
                      onToggle={(done) =>
                        done && t.id === "petty-cash"
                          ? setCount(true)
                          : run(
                          () => financeApi.setCloseTask(period, t.id, done),
                          done
                            ? `Marked '${t.title}' done.`
                            : `Reopened '${t.title}'.`,
                        )
                      }
                    />
                  ))}
              </ul>
            </section>
          ))}
          <p className="mx-5 mt-3 rounded-lg bg-sunken px-3 py-2 text-center text-xs text-ink-3">
            {total} tasks: {v.counts.done} done + {v.counts["in-progress"]} in
            progress + {v.counts.blocked} blocker + {v.counts["not-started"]}{" "}
            not started
          </p>
        </Panel>
        <div className="flex flex-col gap-4">
          <Panel title="Close readiness">
            <p className="text-3xl font-semibold tabular-nums">
              {Math.round(pct * 100)}%{" "}
              <span className="text-base font-normal text-ink-3">
                · {v.counts.done} / {total}
              </span>
            </p>
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {(Object.keys(STATUS) as CloseStatus[]).map((k) => (
                <li key={k} className="flex justify-between">
                  <span className="flex items-center gap-2">
                    <span
                      className={cn(
                        "size-2.5 rounded-full",
                        {
                          done: "bg-success",
                          "in-progress": "bg-info",
                          blocked: "bg-danger",
                          "not-started": "bg-ink-5",
                        }[k],
                      )}
                      aria-hidden
                    />
                    {STATUS[k].label}
                  </span>
                  <span className="font-medium tabular-nums">
                    {v.counts[k]}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel
            title={`${monthOfPeriod(period)} at a glance${v.locked ? "" : " (unlocked numbers)"}`}
          >
            <dl className="grid grid-cols-3 gap-2 text-center">
              {[
                ["Revenue", v.pnl.income],
                ["Expenses", v.pnl.expenses],
                ["Net", v.pnl.net],
              ].map(([k, n]) => (
                <div key={k as string}>
                  <dt className="text-xs text-ink-3">{k}</dt>
                  <dd
                    className={cn(
                      "font-semibold tabular-nums",
                      (n as number) < 0 && "text-danger",
                    )}
                  >
                    {formatRWF(n as number)}
                  </dd>
                </div>
              ))}
            </dl>
            {!v.locked ? (
              <p className="mt-3 rounded-lg bg-sunken px-3 py-1.5 text-xs text-ink-3">
                May still change until locked
              </p>
            ) : null}
            <Link
              href={`/reports/profit-loss?period=${period}`}
              className="mt-2 inline-block text-sm text-brand hover:underline"
            >
              Open P&amp;L
            </Link>
          </Panel>
          <Panel title="Sign-off">
            <ol className="mb-3 flex flex-col gap-1.5 text-sm">
              <li>
                Prepared by {v.submittedBy ?? "finance"} ·{" "}
                {v.status === "open" ? "pending" : "done"}
              </li>
              <li>
                Approved by the CEO ·{" "}
                {v.locked
                  ? `locked${v.lockedBy ? ` by ${v.lockedBy}` : ""}`
                  : "pending"}
              </li>
            </ol>
            {v.locked ? (
              isCeo ? (
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setReopen(true)}
                >
                  <UnlockIcon /> Reopen {label}
                </Button>
              ) : (
                <Callout tone="success">
                  Locked. Only the CEO can reopen it.
                </Callout>
              )
            ) : canEdit ? (
              <div className="flex flex-col gap-1">
                <Button
                  className="w-full"
                  disabled={
                    v.open > 0 || busy || (!isCeo && v.status === "in-review")
                  }
                  onClick={() => setLock(true)}
                >
                  <LockIcon /> {lockLabel}
                </Button>
                {v.open ? (
                  <span className="text-center text-xs text-ink-4">
                    Finish the {v.open} open task{v.open === 1 ? "" : "s"} first
                  </span>
                ) : null}
              </div>
            ) : null}
            <Button
              variant="outline"
              className="mt-2 w-full"
              onClick={() =>
                notify
                  .promise(new Promise((r) => setTimeout(r, 700)), {
                    loading: "Preparing close pack…",
                    success: "Close pack ready.",
                    error: "Export failed — try again.",
                  })
                  .then(() => window.print())
              }
            >
              <DownloadIcon /> Export close pack (PDF)
            </Button>
          </Panel>
          <Panel title="Activity">
            {v.activity.length ? (
              <ul className="flex flex-col gap-2 text-sm">
                {v.activity.map((e) => (
                  <li key={e.id}>
                    <span className="font-medium">{e.actor}</span>{" "}
                    {e.summary.charAt(0).toLowerCase() + e.summary.slice(1)}{" "}
                    <span className="text-ink-4">· {formatRelative(e.at)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-3">Nothing yet.</p>
            )}
          </Panel>
        </div>
      </div>
      <ConfirmDialog
        open={lock}
        onOpenChange={setLock}
        title={isCeo ? `Lock ${label}?` : `Send ${label} to the CEO?`}
        description={
          isCeo
            ? "Nobody can add, edit or delete transactions dated in this month after it's locked. Only you can reopen it."
            : "The CEO gets a request to review and lock the month."
        }
        confirmLabel={isCeo ? "Lock month" : "Send"}
        confirmText={isCeo ? confirmText : undefined}
        loading={busy}
        onConfirm={() =>
          run(
            () => financeApi.lockPeriod(period),
            isCeo ? `${label} locked.` : `Sent ${label} to the CEO to lock.`,
          ).then(() => setLock(false))
        }
      />
      {reopen ? (
        <ReopenModal period={period} onClose={() => setReopen(false)} />
      ) : null}
      {count ? (
        <PettyCountModal period={period} onClose={() => setCount(false)} />
      ) : null}
    </div>
  );
}

function TaskRow({
  t,
  owner,
  editable,
  onToggle,
}: {
  t: CloseTaskView;
  owner?: string;
  editable: boolean;
  onToggle: (done: boolean) => void;
}) {
  const s = STATUS[t.status];
  return (
    <li className="border-t border-divider first:border-t-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-sm">
        {!t.auto && editable ? (
          <Checkbox
            aria-label={`Mark '${t.title}' done`}
            checked={t.status === "done"}
            onCheckedChange={(c) => onToggle(!!c)}
            className="size-5"
          />
        ) : (
          <span aria-hidden>{s.icon}</span>
        )}
        <span className="min-w-0 flex-1">
          {t.title}
          {t.auto ? (
            <span className="ml-1.5 text-xs text-ink-4">(auto)</span>
          ) : null}
          {t.refs?.length ? (
            <span className="block text-xs text-danger">
              {t.refs.slice(0, 3).join(", ")}
            </span>
          ) : null}
        </span>
        <span className="text-xs text-ink-4 max-sm:hidden">
          {owner
            ? `${owner}${t.doneAt ? ` · ${formatDate(t.doneAt, "short")}` : ""}`
            : "—"}
        </span>
        <Chip tone={s.tone}>
          {t.detail ? `${s.label} · ${t.detail}` : s.label}
        </Chip>
        {t.href ? (
          <Link
            href={t.href}
            aria-label={`Open ${t.title}`}
            className="grid size-7 place-items-center rounded-control text-ink-3 hover:bg-subtle"
          >
            <ChevronRightIcon className="size-4" />
          </Link>
        ) : (
          <span className="size-7" />
        )}
      </div>
      {t.children ? (
        <ul className="mx-5 mb-2 ml-12 flex flex-col gap-1 border-l border-line pl-3 text-[13px]">
          {t.children.map((c) => (
            <li key={c.label} className="flex flex-wrap items-center gap-2">
              <Link href={c.href ?? "#"} className="hover:underline">
                {c.label}
              </Link>
              {c.ok ? (
                <CheckCircle2Icon
                  className="size-3.5 text-success"
                  aria-label="Done"
                />
              ) : null}
              <span className="text-xs text-ink-4">{c.detail}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/** S47 "Count petty cash": enter the cash in the box; any difference is posted so the books match. */
function PettyCountModal({
  period,
  onClose,
}: {
  period: string;
  onClose: () => void;
}) {
  const db = useFinanceRefs();
  const box = db.accounts.find((a) => a.kind === "cash");
  const asOf = periodEnd(period) < today() ? periodEnd(period) : today();
  // Month ends come from the account's six-month trend; the current month is today's balance.
  const back = lastPeriods(6, today()).indexOf(period);
  const expected = (box && db.rows.find((r) => r.account.id === box.id)?.trend[back]) || 0;
  const [counted, setCounted] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const diff = counted === null ? 0 : counted - expected;
  const go = async () => {
    if (counted === null) return;
    setBusy(true);
    try {
      const r = await financeApi.countPettyCash(period, counted);
      notify.success(`Petty cash counted: ${r.note}.`);
      onClose();
    } catch (e) {
      notify.error("Couldn't save the count.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title="Count petty cash"
      description={`${box?.name ?? "Cash box"} · books say ${formatRWF(expected)} RWF on ${formatDate(asOf, "short")}.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={busy || counted === null} onClick={go}>
            {diff ? `Post ${diff < 0 ? "shortage" : "overage"} & mark done` : "Mark done"}
          </Button>
        </>
      }
    >
      <FormField label="Cash counted" htmlFor="petty-counted" required>
        <MoneyField id="petty-counted" value={counted} onChange={setCounted} />
      </FormField>
      {counted !== null ? (
        <Callout tone={diff ? "warning" : "success"} className="mt-3">
          {diff
            ? `${diff < 0 ? "Short" : "Over"} by ${formatRWF(Math.abs(diff))} RWF — posted to ${diff < 0 ? "Supplies" : "Other income"} (Admin) on ${formatDate(asOf, "short")}.`
            : "Matches the books."}
        </Callout>
      ) : null}
    </Modal>
  );
}

function ReopenModal({
  period,
  onClose,
}: {
  period: string;
  onClose: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await financeApi.reopenPeriod(period, reason);
      notify.success(`${monthLabel(period)} reopened.`);
      onClose();
    } catch (e) {
      notify.error("Couldn't reopen.", { description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Reopen ${monthLabel(period)}?`}
      description="Transactions in this month become editable again. The reason is kept in the audit log."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={busy || !reason.trim()}
            onClick={go}
          >
            Reopen
          </Button>
        </>
      }
    >
      <FormField label="Reason" htmlFor="reopen-why" required>
        <Textarea
          id="reopen-why"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
        />
      </FormField>
    </Modal>
  );
}
