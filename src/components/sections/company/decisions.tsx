"use client";

import {
  ArrowRightIcon,
  TagIcon,
  LandmarkIcon,
  FileSignatureIcon,
  GavelIcon,
  PackageIcon,
  ReceiptIcon,
  RotateCcwIcon,
  TruckIcon,
  WalletIcon,
  type LucideIcon,
  HandCoinsIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useSession } from "@/components/auth/session";
import { DetailGrid, ListCard } from "@/components/blocks/cards";
import { SidePanel } from "@/components/blocks/overlays";
import { EmptyState } from "@/components/blocks/states";
import {
  LinesSkeleton,
  PanelBoundary,
} from "@/components/sections/scaffold/overview-page";
import {
  ApprovalPathTimeline,
  ApprovalRow,
  pathFromApprovals,
} from "@/components/sections/shared/approvals";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Banner } from "@/components/ui/feedback";
import { Money, MonoRef } from "@/components/ui/money";
import { KeyValueRow } from "@/components/ui/rows";
import { homeApi, useQuery } from "@/data/api";
import { useOpsDb } from "@/data/api/ops-db";
import { daysBetween, kigaliDate, today } from "@/data/clock";
import { approvalHref } from "@/data/selectors/home";
import {
  approvalsFor,
  openApprovals,
  requisitionTotal,
} from "@/data/selectors/operations";
import type { Approval, ApprovalSubject } from "@/domain/operations";
import { ROLE_LABELS } from "@/domain/people";
import { formatDate } from "@/lib/format";
import { departments } from "@/lib/tones";
import { usePanelParam } from "@/lib/url-state";
import { cn } from "@/lib/utils";

const ICON: Record<ApprovalSubject, LucideIcon> = {
  requisition: WalletIcon,
  bill: ReceiptIcon,
  payout: WalletIcon,
  "purchase-order": TruckIcon,
  refund: RotateCcwIcon,
  "stock-write-off": PackageIcon,
  contract: FileSignatureIcon,
  "price-change": TagIcon,
  "tax-return": LandmarkIcon,
  "commission-adjustment": HandCoinsIcon,
};
const deptLabel = (d: string) =>
  d in departments ? departments[d as keyof typeof departments].label : d;

/** "Waiting 4 days" from submission; tone by SLA (2+ days amber, 4+ red). */
function waiting(a: Approval) {
  const days = daysBetween(kigaliDate(a.createdAt), today());
  return {
    days,
    label: days <= 0 ? "Today" : `Waiting ${days} day${days === 1 ? "" : "s"}`,
    tone:
      days >= 4
        ? ("danger" as const)
        : days >= 2
          ? ("warning" as const)
          : ("neutral" as const),
  };
}

/**
 * S07 "Needs your decision": the open approvals, mine first. A row opens the approval in a
 * SidePanel (`?approval=`); approving there goes through the approvals API with limits.
 */
export function DecisionQueuePanel({ className }: { className?: string }) {
  const { user } = useSession();
  const db = useOpsDb("inbox");
  const q = useQuery(() => homeApi.listDecisionQueue(), []);
  const [openId, open, close] = usePanelParam("approval");
  const mine = new Set(approvalsFor(db, user).map((a) => a.id));
  const readOnly = user?.role === "auditor";
  const list = q.data?.approvals ?? [];
  const firstMine = list.find((a) => mine.has(a.id));
  return (
    <ListCard
      title={readOnly ? "Pending decisions" : "Needs your decision"}
      icon={<GavelIcon />}
      count={q.data ? (readOnly ? list.length : mine.size) : undefined}
      viewAllHref="/approvals"
      className={cn("flex flex-col", className)}
    >
      <PanelBoundary
        loading={q.loading && !q.data}
        error={q.error ? "Couldn't load the approval queue." : null}
        onRetry={q.retry}
        skeleton={<LinesSkeleton rows={4} />}
        isEmpty={list.length === 0}
        empty={
          <EmptyState
            className="py-6"
            title="You're all caught up. No decisions waiting."
          />
        }
      >
        <ul className="divide-y divide-divider">
          {list.slice(0, 5).map((a) => {
            const Icon = ICON[a.subject.type];
            const w = waiting(a);
            const requester =
              db.users.find((u) => u.id === a.requesterId)?.name ?? "Someone";
            const isMine = mine.has(a.id);
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => open(a.id)}
                  className="-mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-[10px] px-2 py-2.5 text-left hover:bg-subtle"
                >
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-[10px]",
                      isMine
                        ? "bg-brand-tint text-brand-ink"
                        : "bg-sunken text-ink-4",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">
                      {a.title}
                    </span>
                    <span className="block truncate text-xs text-ink-4">
                      <MonoRef value={a.subject.ref} /> ·{" "}
                      {deptLabel(a.departmentId)} · {requester.split(" ")[0]}{" "}
                      {requester.split(" ")[1]?.[0]}.
                      {!isMine
                        ? ` · Waiting for ${ROLE_LABELS[a.approverRole]}`
                        : ""}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <Money
                      amount={a.amount}
                      unit
                      className="text-sm font-semibold"
                    />
                    <Chip tone={w.tone}>{w.label}</Chip>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </PanelBoundary>
      {!readOnly && list.length ? (
        <div className="mt-auto grid grid-cols-2 gap-2 pt-3">
          <Button asChild variant="outline">
            <Link href="/approvals">Review all</Link>
          </Button>
          <Button
            disabled={!firstMine}
            onClick={() => firstMine && open(firstMine.id)}
          >
            Start approving <ArrowRightIcon data-icon="inline-end" />
          </Button>
        </div>
      ) : null}
      <ApprovalDetailPanel
        approvalId={openId}
        onClose={close}
        onNext={() => {
          const next = list.find((a) => mine.has(a.id) && a.id !== openId);
          if (next) open(next.id);
          else close();
        }}
      />
    </ListCard>
  );
}

/** One approval in a SidePanel: what it is, the approval path, and the decision (ApprovalRow keeps limits and self-approval rules). */
export function ApprovalDetailPanel({
  approvalId,
  onClose,
  onNext,
}: {
  approvalId?: string;
  onClose: () => void;
  onNext?: () => void;
}) {
  const db = useOpsDb("inbox", approvalId);
  const a = approvalId
    ? db.approvals.find((x) => x.id === approvalId)
    : undefined;
  const isOpen = !!a && openApprovals(db).some((x) => x.id === a.id);
  const wasOpen = useRef(false);
  // After a decision the step leaves the open list: move to the next one (or close).
  useEffect(() => {
    if (wasOpen.current && !isOpen) onNext?.();
    wasOpen.current = isOpen;
  }, [isOpen, onNext]);

  const req =
    a?.subject.type === "requisition"
      ? db.requisitions.find((r) => r.id === a.subject.id)
      : undefined;
  const steps = a
    ? db.approvals.filter((x) => x.subject.id === a.subject.id)
    : [];
  const nameOf = (id: string) => db.users.find((u) => u.id === id)?.name;
  return (
    <SidePanel
      open={!!approvalId}
      onOpenChange={(o) => !o && onClose()}
      size="md"
      fullPageOnMobile
      title={a ? a.title : "Approval"}
      description={a ? <MonoRef value={a.subject.ref} copy /> : undefined}
      footer={
        a ? (
          <Button asChild variant="ghost">
            <Link href={approvalHref(a)}>Open full page</Link>
          </Button>
        ) : undefined
      }
    >
      {!a ? (
        <EmptyState
          title="This approval wasn't found."
          description="It may have been withdrawn."
        />
      ) : (
        <div className="flex flex-col gap-6">
          {!isOpen ? (
            <Banner tone="success">
              This step has been decided. Nothing more is needed from you here.
            </Banner>
          ) : null}
          <DetailGrid>
            <KeyValueRow label="Amount">
              <Money amount={a.amount} unit className="font-semibold" />
            </KeyValueRow>
            <KeyValueRow label="Department">{deptLabel(a.departmentId)}</KeyValueRow>
            <KeyValueRow label="Requested by">{nameOf(a.requesterId) ?? "—"}</KeyValueRow>
            <KeyValueRow label="Submitted">{formatDate(a.createdAt)}</KeyValueRow>
            {req ? <KeyValueRow label="Needed by">{formatDate(req.neededBy)}</KeyValueRow> : null}
            {req ? <KeyValueRow label="Pay to">{req.payee.name}</KeyValueRow> : null}
          </DetailGrid>
          {req ? (
            <section>
              <h3 className="mb-2 text-sm font-semibold">What it&apos;s for</h3>
              <p className="mb-2 text-sm text-ink-3">{req.purpose}</p>
              <ul className="divide-y divide-divider rounded-card border border-line">
                {req.items.map((it, i) => (
                  <li
                    key={i}
                    className="flex items-center gap-3 px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 flex-1 truncate">
                      {it.description}
                    </span>
                    <span className="text-ink-4 tabular-nums">× {it.qty}</span>
                    <Money
                      amount={it.qty * it.unitPrice}
                      className="w-28 text-right"
                    />
                  </li>
                ))}
                <li className="flex justify-between px-3 py-2 text-sm font-semibold">
                  <span>Total</span>
                  <Money amount={requisitionTotal(req)} unit />
                </li>
              </ul>
            </section>
          ) : null}
          <section>
            <h3 className="mb-2 text-sm font-semibold">Approval path</h3>
            <ApprovalPathTimeline steps={pathFromApprovals(steps, nameOf)} />
          </section>
          {isOpen ? (
            <section
              aria-label="Decision"
              className="rounded-card border border-line bg-subtle px-4"
            >
              <ApprovalRow approval={a} stacked />
            </section>
          ) : null}
        </div>
      )}
    </SidePanel>
  );
}
