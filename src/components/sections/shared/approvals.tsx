"use client";

import { useOpsDb } from "@/data/api/ops-db";
import { CheckIcon, ClockIcon, ShieldCheckIcon, XIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useCheck, useSession } from "@/components/auth/session";
import { ListCard, Panel } from "@/components/blocks/cards";
import { ResponsiveSheet } from "@/components/blocks/overlays";
import { ReasonChips } from "@/components/blocks/mobile";
import { Banner } from "@/components/ui/feedback";
import { useOnline } from "@/hooks/use-online";
import { approvalLimit } from "@/domain/rules";
import { EmptyState } from "@/components/blocks/states";
import { VerticalPath, type Step } from "@/components/blocks/timeline";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { http, newKey } from "@/data/http/client";
import type { Response } from "@/data/http/api-types";
import { useQuery } from "@tanstack/react-query";
import { PersonAvatar } from "@/components/ui/identity";
import { Money, MonoRef } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { kigaliDate, today } from "@/data/clock";
import { dueState } from "@/lib/due";
import { operationsApi, useMutation } from "@/data/api";
import { Checkbox } from "@/components/ui/checkbox";
import { accountBalance } from "@/data/selectors/finance";
import { can } from "@/domain/permissions";
import type { DB } from "@/data/schema";
import type { User } from "@/domain/people";
import { nextStep, onBehalfFor, openApprovals } from "@/data/selectors/operations";
import type { Approval } from "@/domain/operations";
import { ROLE_LABELS, type RoleSlug } from "@/domain/people";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PanelBoundary, type AsyncProps } from "../scaffold/overview-page";

/** Short approver names for button labels: "Send for approval (Finance)". */
export const APPROVER_SHORT: Partial<Record<RoleSlug, string>> = {
  "department-manager": "Manager",
  "finance-manager": "Finance",
  ceo: "CEO",
};

/** Disabled control with the reason in a tooltip (plan §8.9: disabled buttons explain why). */
function WhyDisabled({
  reason,
  children,
}: {
  reason: string;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className="inline-flex rounded-control">
          {children}
        </span>
      </TooltipTrigger>
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}

/**
 * One pending approval with inline Approve / Reject. Threshold-aware: above the user's
 * limit (with a later step) the button reads "Send for approval (Finance)"; the requester
 * sees a disabled button ("You can't approve your own request"). Reject asks for a reason.
 * Used by DecisionQueue (S07 S08 S19 S26 S36 S38, My work).
 */
export function ApprovalRow({
  approval: a,
  compact,
  stacked,
}: {
  approval: Approval;
  compact?: boolean;
  /** Always stack (narrow containers like a SidePanel). */
  stacked?: boolean;
}) {
  const db = useOpsDb();
  const { user } = useSession();
  const next = nextStep(db, a);
  const ctx = { department: a.departmentId, requesterId: a.requesterId };
  const withAmount = useCheck("approvals", "approve", {
    ...ctx,
    amount: a.amount,
  });
  const endorse = useCheck("approvals", "approve", ctx);
  const [rejecting, setRejecting] = useState(false);
  const delegated = user ? onBehalfFor(db, user, a) : undefined;
  const decide = useMutation(operationsApi.decideApproval);
  const requester =
    db.users.find((u) => u.id === a.requesterId)?.name ?? "Someone";
  const due = dueState(kigaliDate(a.dueAt), today(), 2);
  const myTurn = user?.role === a.approverRole || !!delegated?.ok;
  const forward =
    !withAmount.ok && withAmount.reason === "over-limit" && next && endorse.ok;
  const label = forward
    ? `Send for approval (${APPROVER_SHORT[next.approverRole] ?? ROLE_LABELS[next.approverRole]})`
    : "Approve";

  const run = async () => {
    try {
      const r = await decide.run(a.id, "approved");
      notify.success(
        r.last
          ? `${a.subject.ref} approved: ${formatRWF(a.amount, true)}`
          : `${a.subject.ref} sent to ${next ? ROLE_LABELS[next.approverRole] : "the next approver"}`,
      );
    } catch (e) {
      notify.error("Couldn't approve.", { description: errorText(e), retry: () => run() });
    }
  };

  let actions: ReactNode = null;
  if (myTurn && (withAmount.ok || forward || delegated?.ok)) {
    actions = (
      <>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setRejecting(true)}
          disabled={decide.pending}
        >
          <XIcon /> Reject
        </Button>
        {forward ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                loading={decide.pending}
                onClick={() => run()}
              >
                {label}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              Above your{" "}
              {formatRWF(withAmount.ok ? 0 : (withAmount.limit ?? 0))} RWF
              limit: {ROLE_LABELS[next!.approverRole]} decides next
            </TooltipContent>
          </Tooltip>
        ) : (
          <Button
            size="sm"
            loading={decide.pending}
            onClick={() => run()}
          >
            <CheckIcon /> Approve
          </Button>
        )}
      </>
    );
  } else if (
    myTurn &&
    !withAmount.ok &&
    withAmount.reason === "self-approval"
  ) {
    actions = (
      <WhyDisabled reason="You can't approve your own request. It goes to the next approver.">
        <Button size="sm" disabled>
          Approve
        </Button>
      </WhyDisabled>
    );
  } else if (!myTurn) {
    actions = (
      <Chip tone="neutral">
        Waiting for{" "}
        {APPROVER_SHORT[a.approverRole] ?? ROLE_LABELS[a.approverRole]}
      </Chip>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col gap-3 py-3",
        !stacked && "sm:flex-row sm:items-center",
        compact && "py-2.5",
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <PersonAvatar name={requester} size="sm" className="mt-0.5" />
        <div className="min-w-0">
          <div className="truncate text-sm font-medium text-ink">{a.title}</div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-4">
            <MonoRef value={a.subject.ref} />
            <span>{requester}</span>
            {"details" in db && db.details.get(a.subject.id)?.counterparty ? (
              <span>{db.details.get(a.subject.id)!.counterparty}</span>
            ) : null}
            <span
              className={cn(
                "inline-flex items-center gap-1",
                due.tone === "danger" && "font-medium text-danger",
                due.tone === "warning" && "text-warning",
              )}
            >
              <ClockIcon className="size-3" aria-hidden />
              {due.label}
            </span>
          </div>
        </div>
      </div>
      <div className={cn("flex items-center justify-between gap-3", !stacked && "sm:justify-end")}>
        <Money amount={a.amount} unit className="text-sm font-semibold" />
        <div className="flex items-center gap-2">{actions}</div>
      </div>
      <ApprovalDecisionSheet
        approval={a}
        mode={rejecting ? "reject" : null}
        onOpenChange={setRejecting}
      />
    </div>
  );
}

/**
 * "Needs your decision": the user's open approvals, oldest due first, each an ApprovalRow.
 * Used by S07 S08 S19 S26 S36 S38 and My work.
 */
export function DecisionQueue({
  approvals,
  title = "Needs your decision",
  limit = 5,
  viewAllHref = "/approvals",
  className,
  ...state
}: AsyncProps & {
  approvals: Approval[] | undefined;
  title?: string;
  limit?: number;
  viewAllHref?: string;
  className?: string;
}) {
  const list = [...(approvals ?? [])].sort((x, y) =>
    x.dueAt.localeCompare(y.dueAt),
  );
  return (
    <ListCard
      title={title}
      icon={<ShieldCheckIcon />}
      count={approvals?.length}
      viewAllHref={list.length > limit ? viewAllHref : undefined}
      className={className}
    >
      <PanelBoundary
        {...state}
        isEmpty={list.length === 0}
        empty={
          <EmptyState
            className="py-6"
            icon={<CheckIcon />}
            title="You're all caught up"
            description="Nothing is waiting for your decision."
          />
        }
      >
        {list.slice(0, limit).map((a) => (
          <ApprovalRow key={a.id} approval={a} />
        ))}
      </PanelBoundary>
    </ListCard>
  );
}

export type PathStep = {
  id: string;
  /** Role or person ("Finance manager", "Diane Kamanzi"). */
  who: string;
  state: "done" | "current" | "upcoming" | "skipped" | "rejected" | "changes";
  at?: string;
  comment?: string;
  /** Chip text; defaults to the state's word, null hides the chip (e.g. "Submitted" is not an approval). */
  word?: string | null;
};

/** Path steps from the stored approvals of one subject. */
export function pathFromApprovals(
  approvals: Approval[],
  nameOf: (id: string) => string | undefined,
): PathStep[] {
  const sorted = [...approvals].sort((x, y) => x.step - y.step);
  const firstPending = sorted.find((a) => a.decision === "pending");
  return sorted.map((a) => ({
    id: a.id,
    who: (a.approverId && nameOf(a.approverId)) || ROLE_LABELS[a.approverRole],
    state:
      a.decision === "approved"
        ? "done"
        : a.decision === "rejected"
          ? "rejected"
          : a.decision === "changes-requested"
            ? "changes"
            : a.decision === "skipped"
              ? "skipped"
              : a === firstPending
                ? "current"
                : "upcoming",
    at: a.decidedAt,
    comment: a.comment,
  }));
}

/** Preview of a route before submitting ("This goes to Manager → Finance"). */
export const pathFromRoute = (roles: RoleSlug[]): PathStep[] =>
  roles.map((r, i) => ({
    id: `${r}-${i}`,
    who: ROLE_LABELS[r],
    state: "upcoming",
  }));

const STATE_WORD: Record<PathStep["state"], string> = {
  done: "Approved",
  current: "Waiting",
  upcoming: "Next",
  skipped: "Skipped",
  rejected: "Rejected",
  changes: "Asked for changes",
};

/**
 * Vertical approval path: approved, current, upcoming, skipped and rejected steps, each with
 * an icon + word (never colour alone) and the approver's comment. Used by S33–S37.
 */
export function ApprovalPathTimeline({
  steps,
  emptyText = "No approval needed for this amount.",
  ...state
}: AsyncProps & { steps: PathStep[] | undefined; emptyText?: string }) {
  const toStep = (s: PathStep): Step => ({
    state:
      s.state === "done"
        ? "done"
        : s.state === "current"
          ? "current"
          : s.state === "rejected" || s.state === "changes"
            ? "blocked"
            : s.state === "skipped"
              ? "optional"
              : "upcoming",
    label: (
      <span className="flex flex-wrap items-center gap-2">
        {s.who}
        {s.word === null ? null : <Chip
          tone={
            s.state === "done"
              ? "success"
              : s.state === "rejected"
                ? "danger"
                : s.state === "changes"
                  ? "warning"
                  : s.state === "current"
                    ? "brand"
                    : "neutral"
          }
        >
          {s.word ?? STATE_WORD[s.state]}
        </Chip>}
      </span>
    ),
    meta: (
      <>
        {s.at ? formatDate(s.at, "datetime") : null}
        {s.comment ? (
          <span className="mt-1 block border-l-2 border-line pl-2 text-[13px] text-ink-3 italic">
            “{s.comment}”
          </span>
        ) : null}
      </>
    ),
  });
  return (
    <PanelBoundary
      {...state}
      isEmpty={!steps?.length}
      empty={<p className="text-sm text-ink-4">{emptyText}</p>}
    >
      <VerticalPath steps={(steps ?? []).map(toStep)} />
    </PanelBoundary>
  );
}

/**
 * Budget before and after this request: spent · committed · this request on one bar, with the
 * remainder or overrun in words. Used by S33–S36 S44.
 */
export function BudgetImpactBar({
  label,
  budget,
  spent,
  committed = 0,
  request,
  className,
}: {
  label: string;
  budget: number;
  spent: number;
  committed?: number;
  request: number;
  className?: string;
}) {
  const after = spent + committed + request;
  const left = budget - after;
  const over = left < 0;
  const share = (n: number) => (budget > 0 ? n / budget : 0);
  const pct = budget > 0 ? Math.round((after / budget) * 100) : 100;
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-ink-2">{label}</span>
        <span className="text-xs text-ink-4 tabular-nums">
          Budget <Money amount={budget} />
        </span>
      </div>
      <ProgressBar
        label={`${label}: ${pct}% used after this request`}
        segments={[
          { value: share(spent), tone: "neutral", label: "Spent" },
          { value: share(committed), tone: "info", label: "Committed" },
          {
            value: Math.max(
              0,
              Math.min(share(request), 1 - share(spent + committed)),
            ),
            tone: over ? "danger" : "brand",
            label: "This request",
          },
        ]}
      />
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-4">
        <span>Spent {formatRWF(spent)}</span>
        {committed ? <span>Committed {formatRWF(committed)}</span> : null}
        <span className="text-brand-ink">
          This request {formatRWF(request)}
        </span>
      </div>
      <p
        className={cn(
          "text-[13px] font-medium",
          over ? "text-danger" : pct >= 80 ? "text-warning" : "text-ink-3",
        )}
      >
        {over
          ? `Over budget by ${formatRWF(-left, true)} after this request`
          : `${pct}% used after this request · ${formatRWF(left, true)} left`}
      </p>
    </div>
  );
}

/**
 * Sign-off block: who must sign, the statement, and either the signature or a Sign off button
 * (disabled with the reason). Used by S36 S47 S49 S51.
 */
export function SignOffCard({
  title = "Sign-off",
  statement,
  signedBy,
  signerRole,
  blockedReason,
  onSign,
  signing,
}: {
  title?: string;
  statement: ReactNode;
  signedBy?: { name: string; at: string };
  /** Who is expected to sign ("Finance manager"). */
  signerRole: string;
  /** Why the current user can't sign yet; undefined = can sign. */
  blockedReason?: string;
  onSign?: () => void;
  signing?: boolean;
}) {
  return (
    <Panel title={title} icon={<ShieldCheckIcon />}>
      <p className="text-sm text-ink-3">{statement}</p>
      {signedBy ? (
        <div className="mt-4 flex items-center gap-3 rounded-[12px] bg-success-tint px-3 py-2.5 text-sm text-success">
          <CheckIcon className="size-4" aria-hidden />
          <span>
            Signed by <strong>{signedBy.name}</strong> ·{" "}
            {formatDate(signedBy.at, "datetime")}
          </span>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-ink-4">Signs: {signerRole}</span>
          {blockedReason ? (
            <WhyDisabled reason={blockedReason}>
              <Button disabled>Sign off</Button>
            </WhyDisabled>
          ) : (
            <Button onClick={onSign} loading={signing}>
              Sign off
            </Button>
          )}
        </div>
      )}
    </Panel>
  );
}

/* ───────────────────── ApprovalDecisionSheet (S63 · one decision UI) ───────────────────── */

export type DecisionMode = "approve" | "reject" | "ask";
export const REJECT_REASONS = [
  "Over budget",
  "Missing quotes",
  "Wrong supplier",
  "Not needed now",
];
const firstOf = (n?: string) => n?.split(" ")[0] ?? "The requester";

/**
 * Who may decide this step: their own role (within limit, or endorsing over-limit while a later
 * step remains), or a stand-in for an absent approver (lower limit, never own requests).
 */
export function useDecisionRights(a: Approval) {
  const db = useOpsDb();
  const { user } = useSession();
  const later = nextStep(db, a);
  const ctx = { department: a.departmentId, requesterId: a.requesterId };
  const withAmount = useCheck("approvals", "approve", { ...ctx, amount: a.amount });
  const endorse = useCheck("approvals", "approve", ctx);
  const open = openApprovals(db).some((x) => x.id === a.id);
  const delegated = user ? onBehalfFor(db, user, a) : undefined;
  const ownRole = open && user?.role === a.approverRole;
  const forward =
    ownRole && !withAmount.ok && withAmount.reason === "over-limit" && !!later && endorse.ok;
  const canDecide = (ownRole && (withAmount.ok || forward)) || !!delegated?.ok;
  const limit = delegated?.ok
    ? delegated.limit
    : withAmount.ok
      ? (user?.approvalLimit ?? (user ? approvalLimit(user.role) : undefined))
      : withAmount.limit;
  const nextRole = later
    ? (APPROVER_SHORT[later.approverRole] ?? ROLE_LABELS[later.approverRole])
    : undefined;
  return {
    open,
    myTurn: ownRole || !!delegated,
    canDecide,
    forward,
    self: ownRole && !withAmount.ok && withAmount.reason === "self-approval",
    delegated: delegated?.ok ? delegated.absent : undefined,
    limit,
    later,
    nextRole,
    approveLabel: forward
      ? later?.approverRole === "ceo"
        ? "Approve & send to CEO"
        : `Send for approval (${nextRole})`
      : `Approve ${formatRWF(a.amount)}`,
  };
}

/**
 * S63-c "Pay now from <account>": only on the final approve step of something payable
 * (requisition, landlord payout) when the approver may also move money. Default off: no
 * approval rule auto-pays yet. Pays from the first account of the request's method that covers
 * the amount. MoMo is sent to the provider; bank and cash are prepared and wait for the reference.
 */
export function payNowOption(
  db: DB,
  user: User | null,
  a: Approval,
): { label: string; method: string; needsPhone: boolean; path: string; run: (phone?: string, methodId?: string) => Promise<unknown> } | undefined {
  if (!user || nextStep(db, a)) return undefined;
  const pick = (kind: "bank" | "momo" | "cash" | undefined, amount: number) => {
    const ok = db.accounts.filter((x) => accountBalance(db, x.id) >= amount);
    return ok.find((x) => x.kind === (kind ?? "bank")) ?? ok.find((x) => x.kind === "bank");
  };
  const run = (path: string, ref: string, method: string, accountId: string) => (phone?: string, methodId?: string) =>
    http.post(`/${path}/${encodeURIComponent(ref)}/pay-now`, { method, accountId, phone, methodId }, { idempotencyKey: newKey() });
  if (a.subject.type === "requisition" && can(user, "transactions", "edit")) {
    const r = db.requisitions.find((x) => x.id === a.subject.id);
    const acc = r && pick(r.payMethod, a.amount);
    if (!r || !acc) return undefined;
    return { label: `${acc.institution} – ${acc.name}`, method: acc.kind, needsPhone: acc.kind === "momo", path: `/requisitions/${encodeURIComponent(r.ref)}`, run: run("requisitions", r.ref, acc.kind, acc.id) };
  }
  if (a.subject.type === "payout" && can(user, "transactions", "create")) {
    const p = db.payouts.find((x) => x.id === a.subject.id);
    const acc = p && pick(p.method === "momo" ? "momo" : "bank", 0);
    if (!p || !acc) return undefined;
    const method = p.method === "momo" ? "momo" : "bank";
    return { label: `${acc.institution} – ${acc.name}`, method, needsPhone: false, path: `/payouts/${encodeURIComponent(p.ref)}`, run: run("payouts", p.ref, method, acc.id) };
  }
  return undefined;
}

/**
 * The one approve / reject / ask UI (S63-a). Bottom sheet on phone, modal from md. Used by the
 * approvals inbox (phone `?act=` and desktop Reject / Ask), notifications and DecisionQueue rows.
 * Reject needs a reason chip ("Other" needs 10+ characters); Ask needs a question.
 */
export function ApprovalDecisionSheet({
  approval: a,
  mode,
  onOpenChange,
  onDone,
  initialNote = "",
}: {
  approval: Approval;
  mode: DecisionMode | null;
  onOpenChange: (open: boolean) => void;
  /** After a successful decision (e.g. go to the next item, mark a notification read). */
  onDone?: (decision: "approved" | "rejected" | "changes-requested") => void;
  initialNote?: string;
}) {
  const db = useOpsDb();
  const online = useOnline();
  const rights = useDecisionRights(a);
  const decide = useMutation(operationsApi.decideApproval);
  const undo = useMutation(operationsApi.undoDecision);
  const [note, setNote] = useState(initialNote);
  const [reason, setReason] = useState<string>();
  const [tried, setTried] = useState(false);
  const { user } = useSession();
  const payOption =
    mode === "approve" && !rights.forward ? payNowOption(db, user, a) : undefined;
  const [payNow, setPayNow] = useState(false);
  const [phone, setPhone] = useState("");
  // The payee's saved numbers and accounts, so nothing has to be typed.
  const saved = useQuery({
    queryKey: ["server", "pay-methods", payOption?.path],
    queryFn: async () => (await http.get<Response<"/api/v1/requisitions/{ref}/pay-methods", "get">>(`${payOption!.path}/pay-methods`)).data.items,
    enabled: payNow && !!payOption && payOption.method !== "cash",
  });
  const methods = (saved.data ?? []).filter((m) => (payOption?.method === "bank") === (m.kind === "bank"));
  const [picked, setPicked] = useState<string>();
  const methodId = picked ?? methods[0]?.id ?? "";
  const requester = db.users.find((u) => u.id === a.requesterId)?.name;
  const payee =
    a.subject.type === "requisition"
      ? db.requisitions.find((r) => r.id === a.subject.id)?.payee?.name
      : undefined;
  const other = reason === "Other";
  const rejectError = !reason
    ? "Pick a reason."
    : other && note.trim().length < 10
      ? "Say why in at least 10 characters."
      : undefined;
  const askError = !note.trim() ? "Write your question." : undefined;
  const error = mode === "reject" ? rejectError : mode === "ask" ? askError : undefined;

  const submit = async () => {
    if (!mode) return;
    setTried(true);
    if (error) return;
    if (payNow && payOption?.needsPhone && !methodId && !phone.trim()) return;
    const decision =
      mode === "approve" ? "approved" : mode === "reject" ? "rejected" : "changes-requested";
    const comment =
      mode === "reject"
        ? other
          ? note.trim()
          : `${reason}${note.trim() ? `: ${note.trim()}` : ""}`
        : note.trim() || undefined;
    try {
      const res = await decide.run(a.id, decision, comment);
      let paid = false;
      if (decision === "approved" && payNow && payOption && !res.next) {
        try {
          await payOption.run(methodId ? undefined : phone.trim() || undefined, methodId || undefined);
          paid = true;
        } catch (e) {
          notify.error("Approved, but the payment didn't go through. Pay it from the payment step.", {
            description: errorText(e),
          });
        }
      }
      onOpenChange(false);
      const back = () =>
        void undo.run(res.undo).then(
          () => notify.info(`${a.subject.ref} is back in your inbox`),
          (e: unknown) => notify.error("Couldn't undo.", { description: errorText(e) }),
        );
      const who = firstOf(requester);
      toastUndo(
        decision === "approved"
          ? res.next
            ? `Approved · sent on to ${APPROVER_SHORT[res.next] ?? ROLE_LABELS[res.next]}`
            : paid
              ? payOption!.method === "momo"
                ? `Approved · MoMo payment sent from ${payOption!.label}`
                : `Approved · payment prepared from ${payOption!.label}, record the reference once paid`
              : payee
              ? `Approved · payment queued to ${payee}`
              : `Approved ${a.subject.ref}`
          : decision === "rejected"
            ? `Rejected — ${who} told`
            : `Question sent to ${who}`,
        back,
      );
      onDone?.(decision);
      setNote("");
      setReason(undefined);
      setTried(false);
      setPayNow(false);
      setPhone("");
      setPicked(undefined);
    } catch (e) {
      notify.error(
        decision === "approved" ? "Couldn't approve. Nothing changed — try again." : "Couldn't save your decision. Try again.",
        { description: errorText(e) },
      );
    }
  };

  const title =
    mode === "approve"
      ? rights.forward
        ? `Send ${formatRWF(a.amount, true)} on?`
        : `Approve ${formatRWF(a.amount, true)}?`
      : mode === "reject"
        ? `Reject ${a.subject.ref}?`
        : `Ask ${firstOf(requester)} a question`;
  const consequence =
    mode === "approve"
      ? rights.later
        ? `${rights.nextRole} decides next. ${firstOf(requester)} will be told.`
        : payee
          ? `Payment will be queued to ${payee}. ${firstOf(requester)} will be told.`
          : `This completes the approval. ${firstOf(requester)} will be told.`
      : mode === "reject"
        ? `${firstOf(requester)} will see your reason and can change the request.`
        : `${a.subject.ref} waits as "Asked for info" until ${firstOf(requester)} answers.`;
  const footnote =
    mode !== "approve"
      ? undefined
      : rights.delegated
        ? `On behalf of ${rights.delegated.name} · limit ${rights.limit === null ? "none" : formatRWF(rights.limit ?? 0, true)}`
        : rights.forward
          ? `Above your limit of ${formatRWF(rights.limit ?? 0, true)}`
          : rights.limit === null
            ? "No limit on your approvals"
            : rights.limit !== undefined
              ? `Within your limit of ${formatRWF(rights.limit, true)}`
              : undefined;
  const blockedOffline = mode === "approve" && !online;

  return (
    <ResponsiveSheet
      open={!!mode}
      onOpenChange={onOpenChange}
      title={title}
      description={consequence}
      dismissible={!decide.pending}
      footnote={footnote}
      footer={
        <>
          <Button
            variant={mode === "reject" ? "danger" : "default"}
            loading={decide.pending}
            disabled={blockedOffline}
            onClick={() => void submit()}
          >
            {mode === "approve" ? (
              <>
                <CheckIcon /> {rights.forward ? rights.approveLabel : "Approve"}
              </>
            ) : mode === "reject" ? (
              "Reject"
            ) : (
              "Send question"
            )}
          </Button>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={decide.pending}>
            Cancel
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {blockedOffline ? (
          <Banner tone="warning">Connect to approve — money decisions aren&apos;t queued.</Banner>
        ) : null}
        {mode === "reject" ? (
          <>
            <ReasonChips
              options={REJECT_REASONS}
              value={reason}
              onChange={(r) => {
                setReason(r);
                setTried(false);
              }}
              note={note}
              onNoteChange={setNote}
            />
            {!other ? (
              <FormField label="Add detail (optional)" htmlFor={`dec-note-${a.id}`}>
                <Textarea
                  id={`dec-note-${a.id}`}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  maxLength={500}
                  rows={2}
                />
              </FormField>
            ) : null}
            {tried && rejectError ? (
              <p role="alert" className="text-sm text-danger">
                {rejectError}
              </p>
            ) : null}
          </>
        ) : (
          <FormField
            label={mode === "ask" ? "Your question" : "Add a note (optional)"}
            htmlFor={`dec-note-${a.id}`}
            required={mode === "ask"}
            error={tried && mode === "ask" ? askError : undefined}
          >
            <Textarea
              id={`dec-note-${a.id}`}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder={mode === "ask" ? "e.g. Can you attach the third quote?" : undefined}
            />
          </FormField>
        )}
        {payOption ? (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
            <Checkbox
              checked={payNow}
              onCheckedChange={(v) => setPayNow(v === true)}
            />
            <span>Pay now from {payOption.label}</span>
          </label>
        ) : null}
        {payNow && methods.length ? (
          <FormField label="Pay to" htmlFor={`dec-method-${a.id}`}>
            <select id={`dec-method-${a.id}`} className="h-11 rounded-control border border-input bg-surface px-3 text-sm" value={methodId} onChange={(e) => setPicked(e.target.value)}>
              {methods.map((m) => (
                <option key={m.id} value={m.id}>
                  {`${m.partyName}: ${m.bank ?? (m.kind === "airtel" ? "Airtel Money" : "MoMo")} ··${m.last4}`}
                </option>
              ))}
              <option value="">Another number</option>
            </select>
          </FormField>
        ) : null}
        {payNow && payOption?.needsPhone && !methodId ? (
          <FormField label="Payee MoMo number" htmlFor={`dec-phone-${a.id}`} required error={tried && !phone.trim() ? "Enter the number to pay." : undefined}>
            <Input id={`dec-phone-${a.id}`} inputMode="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </FormField>
        ) : null}
      </div>
    </ResponsiveSheet>
  );
}
