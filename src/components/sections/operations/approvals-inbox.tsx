"use client";

import { useOpsDb } from "@/data/api/ops-db";
import {
  ArrowLeftIcon,
  CheckCheckIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  FileSignatureIcon,
  HomeIcon,
  InfoIcon,
  MessageSquareIcon,
  PackageIcon,
  ReceiptIcon,
  RotateCcwIcon,
  TagIcon,
  LandmarkIcon,
  TruckIcon,
  WalletIcon,
  XCircleIcon,
  AlertTriangleIcon,
  type LucideIcon,
  HandCoinsIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
  useState,
} from "react";
import { useCheck, useSession } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { BulkActionBar } from "@/components/blocks/bars";
import { ConfirmDialog } from "@/components/blocks/overlays";
import {
  ApprovalCard,
  MobileActionBar,
  SwipeAction,
} from "@/components/blocks/mobile";
import { VerticalPath } from "@/components/blocks/timeline";
import {
  ApprovalDecisionSheet,
  useDecisionRights,
  type DecisionMode,
} from "@/components/sections/shared/approvals";
import { quickApproveFor } from "@/data/selectors/quick-approve";
import { useOnline } from "@/hooks/use-online";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { Tracker } from "@/components/blocks/timeline";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chip, DepartmentChip } from "@/components/ui/chip";
import { ActionMenu } from "@/components/ui/action-menu";
import { Banner } from "@/components/ui/feedback";
import { PersonAvatar } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Money, MonoRef } from "@/components/ui/money";
import { ProgressBar } from "@/components/ui/progress-bar";
import { FileRow, StatTile } from "@/components/ui/rows";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { operationsApi, useMutation, useQuery } from "@/data/api";
import { daysBetween, kigaliDate, today } from "@/data/clock";
import { nextStep, openApprovals } from "@/data/selectors/operations";
import {
  BATCH_APPROVE_MAX,
  inboxItem,
  inboxSummary,
  INBOX_TYPES,
  SHORT_ROLE,
  SUBJECT_LABEL,
  type InboxType,
} from "@/data/selectors/requisitions";
import type { Approval, ApprovalSubject } from "@/domain/operations";
import { ROLE_LABELS } from "@/domain/people";
import { dueState } from "@/lib/due";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { parseAsEnum, useQueryState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { copyLink } from "./requisition-parts";

const ICON: Record<ApprovalSubject, LucideIcon> = {
  requisition: WalletIcon,
  bill: ReceiptIcon,
  payout: HomeIcon,
  "purchase-order": TruckIcon,
  refund: RotateCcwIcon,
  "stock-write-off": PackageIcon,
  contract: FileSignatureIcon,
  "price-change": TagIcon,
  "tax-return": LandmarkIcon,
  "commission-adjustment": HandCoinsIcon,
};
const TYPE_IDS = INBOX_TYPES.map((t) => t.id) as unknown as readonly [
  InboxType,
  ...InboxType[],
];
const firstName = (n?: string) => n?.split(" ")[0] ?? "the requester";
const short = (n?: string) =>
  n ? `${n.split(" ")[0]} ${n.split(" ")[1]?.[0] ?? ""}.` : "—";
const hrefOf = (a: Approval, type: InboxType) =>
  `/approvals/${a.subject.type}/${encodeURIComponent(a.subject.ref)}${type !== "for-me" ? `?type=${type}` : ""}`;
const ACTS = ["approve", "reject", "ask"] as const;
const actHref = (a: Approval, act: DecisionMode) =>
  `/approvals/${a.subject.type}/${encodeURIComponent(a.subject.ref)}?act=${act}`;
const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement &&
  (el.isContentEditable ||
    ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));

/**
 * S36 approvals inbox: list + detail side by side (`/approvals?type=` and `/approvals/[type]/[ref]`).
 * R/I/A decide with Undo and auto-advance; J/K move; batch approve only for small items.
 */
export function ApprovalsInbox({
  selType,
  selRef,
}: {
  selType?: string;
  selRef?: string;
}) {
  const router = useRouter();
  const db = useOpsDb("inbox");
  const [type, setType] = useQueryState("type", {
    ...parseAsEnum(TYPE_IDS),
    default: "for-me" as InboxType,
  });
  const q = useQuery(() => operationsApi.listInbox(), []);
  const canDecideAny =
    useCheck("approvals", "approve").ok || (q.data?.mine.length ?? 0) > 0;
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [confirmBatch, setConfirmBatch] = useState(false);
  const batch = useMutation(operationsApi.batchApprove);
  const undo = useMutation(operationsApi.undoDecision);
  const quick = useMutation(operationsApi.quickApprove);
  const { user } = useSession();
  const swipeApprove = async (a: Approval) => {
    if (!quickApproveFor(db, user, a)) {
      router.push(actHref(a, "approve"));
      return;
    }
    try {
      const res = await quick.run(a.id);
      toastUndo(
        `Approved ${a.subject.ref} · Undo`,
        () =>
          void undo.run(res.undo).then(
            () => notify.info(`${a.subject.ref} is back in your inbox`),
            (e: unknown) =>
              notify.error("Couldn't undo.", { description: errorText(e) }),
          ),
        6_000,
      );
    } catch (e) {
      notify.error("Couldn't approve. Nothing changed — try again.", {
        description: errorText(e),
      });
    }
  };

  const base = useMemo(() => {
    const d = q.data;
    if (!d) return [];
    const src =
      type === "decided"
        ? d.decided
        : type === "asked"
          ? d.asked
          : type === "all" || !canDecideAny
          ? d.visible
          : d.mine;
    const t = INBOX_TYPES.find((x) => x.id === type);
    const subjects =
      t && "subjects" in t
        ? (t.subjects as readonly ApprovalSubject[])
        : undefined;
    return [...src]
      .filter((a) => !subjects || subjects.includes(a.subject.type))
      .sort((x, y) =>
        type === "decided" || type === "asked"
          ? (y.decidedAt ?? "").localeCompare(x.decidedAt ?? "")
          : x.dueAt.localeCompare(y.dueAt),
      );
  }, [q.data, type, canDecideAny]);
  /** History views (no decisions possible): decided by me, or sent back with a question. */
  const past = type === "decided" || type === "asked";
  const countFor = (id: InboxType) => {
    const d = q.data;
    if (!d) return undefined;
    if (id === "decided") return d.decided.length;
    if (id === "asked") return d.asked.length;
    if (id === "all") return d.visible.length;
    const src = canDecideAny ? d.mine : d.visible;
    const t = INBOX_TYPES.find((x) => x.id === id);
    return "subjects" in t!
      ? src.filter((a) =>
          (t.subjects as readonly ApprovalSubject[]).includes(a.subject.type),
        ).length
      : src.length;
  };
  const summary = inboxSummary(
    q.data ? (canDecideAny ? q.data.mine : q.data.visible) : [],
  );

  // Selected item from the route; on desktop with nothing selected, open the first one.
  const selected = selRef
    ? (db.approvals
        .filter((a) => a.subject.type === selType && a.subject.ref === selRef)
        .sort(
          (x, y) =>
            Number(y.decision === "pending") -
              Number(x.decision === "pending") || y.step - x.step,
        )
        .find((a) => openApprovals(db).some((o) => o.id === a.id)) ??
      db.approvals
        .filter((a) => a.subject.type === selType && a.subject.ref === selRef)
        .sort((x, y) => y.step - x.step)[0])
    : undefined;
  const index = selected ? base.findIndex((a) => a.id === selected.id) : -1;
  const go = useCallback(
    (a?: Approval) =>
      a
        ? router.push(hrefOf(a, type), { scroll: false })
        : router.push(`/approvals${type !== "for-me" ? `?type=${type}` : ""}`, {
            scroll: false,
          }),
    [router, type],
  );
  useEffect(() => {
    if (!selRef && base[0] && window.matchMedia("(min-width: 1024px)").matches)
      router.replace(hrefOf(base[0], type), { scroll: false });
  }, [selRef, base, router, type]);

  const smallMine = (q.data?.mine ?? []).filter(
    (a) => a.amount <= BATCH_APPROVE_MAX && !nextStep(db, a),
  );
  const pickedItems = smallMine.filter((a) => picked.includes(a.id));

  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load approvals"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );

  const list = (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-3">
          <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">
            Approvals
          </h1>
          {q.data ? (
            <span className="rounded-full bg-brand-tint px-2.5 py-0.5 text-sm font-semibold text-brand-ink tabular-nums">
              {summary.count}
            </span>
          ) : null}
        </div>
        <p className="text-sm text-ink-4" aria-live="polite">
          {q.data
            ? canDecideAny
              ? `${summary.count} waiting for you · ${summary.dueToday} due today · ${formatRWF(summary.total, true)} total`
              : `${summary.count} open · read-only`
            : "Loading…"}
        </p>
      </div>
      {canDecideAny ? (
        <div
          role="tablist"
          aria-label="Approval status"
          className="grid grid-cols-3 gap-1 rounded-full bg-sunken p-1 md:hidden"
        >
          {(
            [
              ["for-me", "Waiting"],
              ["asked", "Asked for info"],
              ["decided", "Done"],
            ] as const
          ).map(([id, label]) => {
            const on =
              type === id || (id === "for-me" && !["asked", "decided"].includes(type));
            const n = id === "decided" ? undefined : countFor(id);
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => {
                  setType(id);
                  setPicking(false);
                  setPicked([]);
                }}
                className={cn(
                  "flex min-h-10 min-w-0 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] whitespace-nowrap",
                  on ? "bg-brand font-medium text-white" : "text-ink-3",
                )}
              >
                <span className="truncate">{label}</span>
                {n ? (
                  <span
                    className={cn(
                      "min-w-5 rounded-full px-1.5 text-[11px] leading-5 font-semibold tabular-nums",
                      on ? "bg-white text-brand-ink" : "bg-surface text-ink-3",
                    )}
                  >
                    {n}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : null}
      <nav
        aria-label="Approval types"
        className={cn(
          "-mx-1 flex gap-1 overflow-x-auto px-1 pb-1",
          canDecideAny && "max-md:hidden",
        )}
      >
        {INBOX_TYPES.filter(
          (t) =>
            canDecideAny ||
            (t.id !== "for-me" && t.id !== "decided" && t.id !== "asked"),
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={type === t.id}
            onClick={() => {
              setType(t.id);
              setPicking(false);
              setPicked([]);
            }}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm whitespace-nowrap",
              type === t.id
                ? "border-brand bg-brand-tint font-medium text-brand-ink"
                : "border-line text-ink-3 hover:bg-subtle",
            )}
          >
            {t.label}
            {countFor(t.id) !== undefined ? (
              <span className="text-xs tabular-nums opacity-70">
                {countFor(t.id)}
              </span>
            ) : null}
          </button>
        ))}
      </nav>
      {canDecideAny && !past && smallMine.length > 1 ? (
        <div className="flex items-center justify-between gap-2 text-sm">
          <span className="text-ink-4">
            {picking
              ? `Pick items up to ${formatRWF(BATCH_APPROVE_MAX, true)}`
              : `${smallMine.length} small items can be approved together`}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setPicking(!picking);
              setPicked([]);
            }}
          >
            {picking ? "Done" : "Select small items"}
          </Button>
        </div>
      ) : null}
      <Panel
        className="p-0! max-md:border-0 max-md:bg-transparent max-md:shadow-none"
        bodyClassName="max-md:p-0"
      >
        {q.loading && !q.data ? (
          <div className="p-4">
            <LinesSkeleton rows={6} />
          </div>
        ) : base.length === 0 ? (
          <EmptyState
            className="py-10"
            icon={<CheckCheckIcon />}
            title={
              type === "asked"
                ? "Nothing is waiting on an answer."
                : type === "decided"
                ? "You haven't decided anything yet."
                : canDecideAny
                  ? "You're all caught up."
                  : "Nothing is waiting."
            }
            description={
              type === "asked"
                ? "Requests you send back with a question wait here until they're resubmitted."
                : type === "decided"
                ? "Your approvals and rejections appear here."
                : "New requests will appear here."
            }
            action={
              type === "for-me" && q.data?.decided.length ? (
                <Button variant="link" onClick={() => setType("decided")}>
                  See decided by me
                </Button>
              ) : undefined
            }
          />
        ) : (
          <>
          <ul className="flex flex-col gap-3 md:hidden" aria-label="Approvals">
            {base.map((a) => {
              const Icon = ICON[a.subject.type];
              const decidable =
                !past &&
                (q.data?.mine ?? []).some((x) => x.id === a.id);
              const prior = db.approvals
                .filter(
                  (x) =>
                    x.subject.id === a.subject.id &&
                    x.step < a.step &&
                    x.decision === "approved",
                )
                .sort((x, y) => y.step - x.step)[0];
              const requester = db.users.find(
                (u) => u.id === a.requesterId,
              )?.name;
              return (
                <li key={a.id}>
                  <SwipeAction
                    disabled={!decidable}
                    onSwipeRight={
                      decidable ? () => void swipeApprove(a) : undefined
                    }
                    onSwipeLeft={
                      decidable
                        ? () => router.push(actHref(a, "reject"))
                        : undefined
                    }
                    rightLabel={
                      quickApproveFor(db, user, a) ? "Approve" : "Review…"
                    }
                    menuLabel={`Actions for ${a.subject.ref}`}
                    actions={[
                      { label: "Open", onSelect: () => go(a) },
                      ...(decidable
                        ? ([
                            "separator",
                            {
                              label: "Approve…",
                              onSelect: () =>
                                router.push(actHref(a, "approve")),
                            },
                            {
                              label: "Ask for info…",
                              onSelect: () => router.push(actHref(a, "ask")),
                            },
                            {
                              label: "Reject…",
                              danger: true,
                              onSelect: () =>
                                router.push(actHref(a, "reject")),
                            },
                          ] as const)
                        : []),
                    ]}
                  >
                    <ApprovalCard
                      title={a.title}
                      department={`${a.subject.type === "requisition" && requester ? `${requester} · ` : ""}${DEPT[a.departmentId] ?? ""}`}
                      amount={a.amount}
                      waitingDays={Math.max(
                        0,
                        daysBetween(kigaliDate(a.createdAt), today()),
                      )}
                      status={
                        past
                          ? {
                              label:
                                a.decision === "approved"
                                  ? "Approved"
                                  : a.decision === "rejected"
                                    ? "Rejected"
                                    : "Info asked",
                              tone:
                                a.decision === "approved"
                                  ? "success"
                                  : a.decision === "rejected"
                                    ? "danger"
                                    : "warning",
                            }
                          : prior
                            ? {
                                label: `${SHORT_ROLE[prior.approverRole] ?? ROLE_LABELS[prior.approverRole]} approved`,
                                tone: "success",
                              }
                            : undefined
                      }
                      icon={<Icon />}
                      onOpen={() => go(a)}
                      className="pb-9"
                    />
                  </SwipeAction>
                </li>
              );
            })}
          </ul>
          <ul className="divide-y divide-divider max-md:hidden">
            {base.map((a) => {
              const Icon = ICON[a.subject.type];
              const requester = db.users.find(
                (u) => u.id === a.requesterId,
              )?.name;
              const due = dueState(kigaliDate(a.dueAt), today(), 2);
              const on = selected?.id === a.id;
              const pickable = picking && smallMine.some((x) => x.id === a.id);
              return (
                <li
                  key={a.id}
                  className={cn(
                    "relative flex items-start gap-3 px-4 py-3",
                    on &&
                      "bg-brand-tint/50 before:absolute before:inset-y-0 before:left-0 before:w-1 before:bg-brand",
                  )}
                >
                  {pickable ? (
                    <Checkbox
                      className="mt-2.5"
                      aria-label={`Select ${a.subject.ref}`}
                      checked={picked.includes(a.id)}
                      onCheckedChange={(c) =>
                        setPicked(
                          c
                            ? [...picked, a.id]
                            : picked.filter((x) => x !== a.id),
                        )
                      }
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={() => go(a)}
                    aria-current={on || undefined}
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                  >
                    <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-sunken text-ink-3">
                      <Icon className="size-5" aria-hidden />
                      <span className="sr-only">
                        {SUBJECT_LABEL[a.subject.type]}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-sm font-medium text-ink">
                        {a.title}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-ink-4">
                        {a.subject.ref} · {short(requester)} ·{" "}
                        {DEPT[a.departmentId]}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <Money
                        amount={a.amount}
                        className="text-sm font-semibold"
                      />
                      {past ? (
                        <Chip
                          tone={
                            a.decision === "approved"
                              ? "success"
                              : a.decision === "rejected"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {a.decision === "approved"
                            ? "Approved"
                            : a.decision === "rejected"
                              ? "Rejected"
                              : "Info asked"}
                        </Chip>
                      ) : (
                        <Chip
                          tone={
                            due.tone === "danger"
                              ? "danger"
                              : due.tone === "warning"
                                ? "warning"
                                : "neutral"
                          }
                        >
                          {due.label}
                        </Chip>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          </>
        )}
        {base.length && !past ? (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 font-semibold max-md:mt-3 max-md:rounded-card max-md:border max-md:bg-surface">
            <span>Total waiting</span>
            <Money amount={base.reduce((s, a) => s + a.amount, 0)} unit />
          </div>
        ) : null}
      </Panel>
    </div>
  );

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(320px,5fr)_7fr] lg:items-start">
      <div
        className={cn(
          "min-w-0 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto lg:pr-1",
          selRef && "max-lg:hidden",
        )}
      >
        {list}
      </div>
      <div className={cn("min-w-0", !selRef && "max-lg:hidden")}>
        {selRef && !selected ? (
          <EmptyState
            title="This approval wasn't found."
            description="It may have been withdrawn."
            action={
              <Button variant="outline" onClick={() => go()}>
                Back to approvals
              </Button>
            }
          />
        ) : selected ? (
          <ApprovalDetail
            key={selected.id}
            a={selected}
            position={index >= 0 ? { index, total: base.length } : undefined}
            prev={index > 0 ? base[index - 1] : undefined}
            next={index >= 0 ? base[index + 1] : base[0]}
            onGo={go}
            onBack={() => go()}
          />
        ) : q.data ? (
          <EmptyState
            className="py-16"
            icon={<CheckCheckIcon />}
            title="Pick an item to review"
            description="Its details, checks and the decision bar open here."
          />
        ) : (
          <LinesSkeleton rows={10} />
        )}
      </div>
      <BulkActionBar count={pickedItems.length} onClear={() => setPicked([])}>
        <Button size="sm" onClick={() => setConfirmBatch(true)}>
          Approve {pickedItems.length} ·{" "}
          {formatRWF(pickedItems.reduce((s, a) => s + a.amount, 0))}
        </Button>
      </BulkActionBar>
      <ConfirmDialog
        open={confirmBatch}
        onOpenChange={setConfirmBatch}
        title={`Approve ${pickedItems.length} items?`}
        description={`${pickedItems.map((a) => a.subject.ref).join(", ")} · ${formatRWF(
          pickedItems.reduce((s, a) => s + a.amount, 0),
          true,
        )} in total. Each is under ${formatRWF(BATCH_APPROVE_MAX, true)}.`}
        confirmLabel={`Approve ${pickedItems.length}`}
        loading={batch.pending}
        onConfirm={async () => {
          try {
            const res = await batch.run(pickedItems.map((a) => a.id));
            setConfirmBatch(false);
            setPicked([]);
            setPicking(false);
            toastUndo(
              `Approved ${res.count} items · ${formatRWF(res.total, true)}`,
              () =>
                void undo.run(res.undo).then(
                  () => notify.info("Batch approval undone"),
                  (e: unknown) =>
                    notify.error("Couldn't undo.", {
                      description: errorText(e),
                    }),
                ),
            );
          } catch (e) {
            setConfirmBatch(false);
            notify.error("Couldn't save your decision. Try again.", {
              description: errorText(e),
            });
          }
        }}
      />
    </div>
  );
}

const DEPT: Record<string, string> = {
  "real-estate": "Real Estate",
  events: "Events",
  ecommerce: "E-commerce",
  finance: "Finance",
  admin: "Admin",
};

function ApprovalDetail({
  a,
  position,
  prev,
  next,
  onGo,
  onBack,
}: {
  a: Approval;
  position?: { index: number; total: number };
  prev?: Approval;
  next?: Approval;
  onGo: (a?: Approval) => void;
  onBack: () => void;
}) {
  const db = useOpsDb();
  const { user } = useSession();
  const router = useRouter();
  const item = inboxItem(db, a);
  const open = openApprovals(db).some((x) => x.id === a.id);
  const rights = useDecisionRights(a);
  const { myTurn, self, forward, nextRole, approveLabel } = rights;
  const online = useOnline();
  const readOnly = user?.role === "auditor";
  const canDecide = rights.canDecide && !readOnly && !item.withdrawn;
  const [actRaw, setActRaw] = useQueryState("act", {
    ...parseAsEnum([...ACTS, "none"] as const),
    default: "none",
    history: "push",
  });
  const act: DecisionMode | null = actRaw === "none" ? null : actRaw;
  const setAct = (m: DecisionMode | null) => setActRaw(m ?? "none");
  const [note, setNote] = useState("");
  const noteRef = useRef<HTMLInputElement>(null);
  const decide = useMutation(operationsApi.decideApproval);
  const undo = useMutation(operationsApi.undoDecision);
  const requester = item.requester?.name;
  const after = next && next.id !== a.id ? next : undefined;

  const run = async (
    decision: "approved" | "rejected" | "changes-requested",
  ) => {
    const comment = note.trim() || undefined;
    if (decision !== "approved") {
      setAct(decision === "rejected" ? "reject" : "ask");
      return;
    }
    try {
      const res = await decide.run(a.id, decision, comment);
      const back = () =>
        void undo.run(res.undo).then(
          () => {
            notify.info(`${a.subject.ref} is back in your inbox`);
            onGo(a);
          },
          (e: unknown) =>
            notify.error("Couldn't undo.", { description: errorText(e) }),
        );
      if (decision === "approved")
        toastUndo(
          `Approved ${a.subject.ref} · ${formatRWF(a.amount, true)} — ${res.next ? `sent to ${SHORT_ROLE[res.next] ?? ROLE_LABELS[res.next]}` : a.subject.type === "requisition" ? "sent to Accounts payable" : "done"}`,
          back,
        );
      else if (decision === "rejected")
        toastUndo(
          `Rejected ${a.subject.ref} · ${firstName(requester)} notified`,
          back,
        );
      else toastUndo(`Asked ${firstName(requester)} for more info`, back);
      setNote("");
      onGo(after);
    } catch (e) {
      notify.error("Couldn't save your decision. Try again.", {
        description: errorText(e),
        retry: () => void run(decision),
      });
    }
  };

  // R / I / A decide, J / K move; ignored while typing (Ctrl+Enter in the note approves).
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.metaKey || e.altKey || act) return;
    if (isTyping(e.target)) {
      if (
        e.ctrlKey &&
        e.key === "Enter" &&
        e.target === noteRef.current &&
        canDecide
      ) {
        e.preventDefault();
        void run("approved");
      }
      return;
    }
    if (e.ctrlKey) return;
    const k = e.key.toLowerCase();
    if (k === "j" && next) onGo(next);
    else if (k === "k" && prev) onGo(prev);
    else if (!canDecide || decide.pending) return;
    else if (k === "a") void run("approved");
    else if (k === "i") void run("changes-requested");
    else if (k === "r") setAct("reject");
    else return;
    e.preventDefault();
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const status = !open
    ? a.decision === "approved"
      ? { tone: "success" as const, label: "Approved" }
      : a.decision === "rejected"
        ? { tone: "danger" as const, label: "Rejected" }
        : a.decision === "changes-requested"
          ? { tone: "warning" as const, label: "Info requested" }
          : a.decision === "skipped"
            ? { tone: "neutral" as const, label: "Skipped" }
            : {
                tone: "neutral" as const,
                label: `Waiting for ${SHORT_ROLE[a.approverRole] ?? ROLE_LABELS[a.approverRole]}`,
              }
    : {
        tone: "warning" as const,
        label: `Waiting for ${myTurn ? "you" : (SHORT_ROLE[a.approverRole] ?? ROLE_LABELS[a.approverRole])}`,
      };

  return (
    <div className="flex flex-col gap-5 max-md:gap-3">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 self-start text-sm text-ink-3 hover:text-ink max-md:hidden lg:hidden"
      >
        <ArrowLeftIcon className="size-4" /> Approvals
      </button>
      <div className="-mx-4 -mt-4 flex flex-col gap-1 border-b border-line bg-surface px-4 pt-1 pb-4 md:hidden">
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="icon"
            className="size-12"
            aria-label="Back to approvals"
            onClick={onBack}
          >
            <ArrowLeftIcon />
          </Button>
          <MonoRef value={a.subject.ref} className="text-[15px] font-semibold" />
          <ActionMenu
            items={[
              ...(item.href
                ? [
                    {
                      label: "Open full page",
                      onSelect: () => router.push(item.href!),
                    },
                  ]
                : []),
              {
                label: "Copy link",
                onSelect: () =>
                  copyLink(`/approvals/${a.subject.type}/${a.subject.ref}`),
              },
            ]}
          />
        </div>
        <Money
          amount={a.amount}
          unit
          className="mt-2 text-[28px] leading-tight font-semibold tracking-tight"
        />
        <h1 className="text-base leading-snug font-medium text-balance text-ink">
          {item.title}
        </h1>
        <p className="text-[13px] text-ink-4">
          {[requester, DEPT[a.departmentId], formatDate(a.createdAt, "short")]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <Chip tone={status.tone} dot className="mt-1 self-start">
          {status.label}
        </Chip>
      </div>
      <Panel className="max-md:hidden">
        <div className="flex flex-wrap items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs text-ink-4">{item.typeLabel}</div>
            <div className="mt-0.5 flex flex-wrap items-center gap-2">
              <MonoRef
                value={a.subject.ref}
                copy
                className="text-lg font-semibold"
              />
              <Chip tone={status.tone} dot>
                {status.label}
              </Chip>
              <DepartmentChip department={a.departmentId} />
            </div>
          </div>
          <div className="flex items-center gap-1">
            {position ? (
              <>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Previous (K)"
                      aria-keyshortcuts="K"
                      disabled={!prev}
                      onClick={() => onGo(prev)}
                    >
                      <ChevronLeftIcon />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Previous · K</TooltipContent>
                </Tooltip>
                <span className="text-sm text-ink-3 tabular-nums">
                  {position.index + 1} of {position.total}
                </span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      size="icon-sm"
                      variant="ghost"
                      aria-label="Next (J)"
                      aria-keyshortcuts="J"
                      disabled={!next}
                      onClick={() => onGo(next)}
                    >
                      <ChevronRightIcon />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Next · J</TooltipContent>
                </Tooltip>
              </>
            ) : null}
            {item.href ? (
              <Button asChild variant="link" size="sm">
                <Link href={item.href}>
                  Open full page <ExternalLinkIcon data-icon="inline-end" />
                </Link>
              </Button>
            ) : null}
            <ActionMenu
              items={[
                {
                  label: "Copy link",
                  onSelect: () =>
                    copyLink(`/approvals/${a.subject.type}/${a.subject.ref}`),
                },
                {
                  label: "View audit log",
                  onSelect: () =>
                    router.push(`/audit-log?entity=${a.subject.ref}`),
                },
              ]}
            />
          </div>
        </div>
        <Tracker
          className="mt-4"
          steps={item.track
            .filter((s) => s.state !== "skipped")
            .map((s) => ({
              label: s.label,
              meta:
                s.state === "current" && myTurn
                  ? "You"
                  : s.at
                    ? `${s.who ? `${short(s.who)} · ` : ""}${formatDate(s.at, "short")}`
                    : undefined,
              state: s.state === "skipped" ? "optional" : s.state,
            }))}
        />
        <h2 className="mt-4 text-xl leading-tight font-semibold text-balance md:text-2xl">
          {item.title}
        </h2>
        <p className="mt-1 text-sm text-ink-4">
          Requested by {requester ?? "—"}
          {item.meta.length ? ` · ${item.meta.join(" · ")}` : ""}
        </p>
      </Panel>

      {item.withdrawn ? (
        <Banner tone="warning">
          Withdrawn by the requester. Nothing to decide.
        </Banner>
      ) : null}
      {readOnly ? (
        <Banner tone="info">
          Read-only. Auditors see decisions but can&apos;t make them.
        </Banner>
      ) : null}
      {rights.delegated ? (
        <Banner tone="info">
          You&apos;re standing in for {rights.delegated.name} (out of office).
          Your limit here is{" "}
          {rights.limit === null ? "unlimited" : formatRWF(rights.limit ?? 0, true)}
          ; the audit log records &ldquo;on behalf of&rdquo;.
        </Banner>
      ) : null}
      {myTurn && self ? (
        <Banner tone="info">
          You can&apos;t approve your own request. It goes to the next approver.
        </Banner>
      ) : null}

      <div className="grid divide-line rounded-card border border-line bg-surface max-md:hidden sm:grid-cols-3 sm:divide-x">
        {item.metrics.map((m) => (
          <div key={m.label} className="p-4">
            <StatTile label={m.label} value={m.value} sub={m.sub} />
            {m.pct !== undefined ? (
              <div className="mt-2 flex items-center gap-2">
                <ProgressBar
                  value={Math.min(1, m.pct / 100)}
                  autoTone
                  label={`${m.pct}% of budget used after this`}
                  className="flex-1"
                />
                <Chip
                  tone={
                    m.pct > 100 ? "danger" : m.pct >= 80 ? "warning" : "neutral"
                  }
                >
                  {m.pct}%
                </Chip>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-w-0 flex-col gap-5">
          {item.lines.length ? (
            <Panel
              title="Items"
              className="p-0! [&>header]:px-5 [&>header]:pt-4"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Items</caption>
                  <thead className="text-xs text-ink-4">
                    <tr className="border-b border-line">
                      <th className="px-5 py-2 text-left font-medium">
                        Description
                      </th>
                      <th className="px-3 py-2 text-right font-medium max-sm:hidden">Qty</th>
                      <th className="px-3 py-2 text-right font-medium max-sm:hidden">
                        Unit price
                      </th>
                      <th className="px-5 py-2 text-right font-medium">
                        Total
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider">
                    {item.lines.map((l, i) => (
                      <tr key={i}>
                        <td className="px-5 py-2.5">
                          {l.description}
                          {l.qty !== undefined && l.unitPrice !== undefined ? (
                            <span className="block text-xs text-ink-4 tabular-nums sm:hidden">
                              {l.qty} × {formatRWF(l.unitPrice)}
                            </span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums max-sm:hidden">
                          {l.qty ?? ""}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums max-sm:hidden">
                          {l.unitPrice !== undefined
                            ? formatRWF(l.unitPrice)
                            : ""}
                        </td>
                        <td className="px-5 py-2.5 text-right tabular-nums">
                          {formatRWF(l.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-line font-semibold">
                      <td className="px-5 py-3 sm:hidden">Total</td>
                      <td className="px-5 py-3 max-sm:hidden" colSpan={3}>
                        Total
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Money amount={a.amount} unit />
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </Panel>
          ) : null}
          {item.purpose ? (
            <Panel title="Purpose">
              <blockquote className="border-l-2 border-line pl-3 text-sm text-ink-2 italic">
                “{item.purpose}”
              </blockquote>
            </Panel>
          ) : null}
        </div>
        <div className="flex flex-col gap-5 max-md:order-first max-md:gap-3">
          {item.checks.length ? (
            <Panel title="Checks">
              <ul className="flex flex-col gap-2">
                {item.checks.map((c) => (
                  <li
                    key={c.text}
                    className={cn(
                      "flex items-start gap-2 text-sm",
                      c.state === "warn" &&
                        "rounded-[8px] bg-warning-tint px-2 py-1",
                    )}
                  >
                    {c.state === "ok" ? (
                      <CheckCircle2Icon
                        className="mt-px size-4 shrink-0 text-success"
                        aria-hidden
                      />
                    ) : c.state === "warn" ? (
                      <AlertTriangleIcon
                        className="mt-px size-4 shrink-0 text-warning"
                        aria-hidden
                      />
                    ) : (
                      <XCircleIcon
                        className="mt-px size-4 shrink-0 text-danger"
                        aria-hidden
                      />
                    )}
                    <span>
                      <span className="sr-only">
                        {c.state === "ok"
                          ? "Passed: "
                          : c.state === "warn"
                            ? "Warning: "
                            : "Failed: "}
                      </span>
                      {c.text}
                    </span>
                    <Chip
                      tone={
                        c.state === "ok"
                          ? "success"
                          : c.state === "warn"
                            ? "warning"
                            : "danger"
                      }
                      className="ml-auto shrink-0"
                    >
                      {c.state === "ok"
                        ? "OK"
                        : c.state === "warn"
                          ? "Check"
                          : "Failed"}
                    </Chip>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}
          {item.attachments.length ? (
            <Panel title="Attachments">
              <div className="divide-y divide-divider">
                {item.attachments.map((f) => (
                  <FileRow key={f.id} name={f.name} size={f.sizeBytes} />
                ))}
              </div>
            </Panel>
          ) : null}
          <Panel title="Approval path" className="md:hidden">
            <VerticalPath
              steps={item.track
                .filter((s) => s.state !== "skipped")
                .map((s) => ({
                  label:
                    s.state === "current" && myTurn ? (
                      <span className="inline-flex items-center gap-2">
                        {s.label} · You <Chip tone="brand">Your step</Chip>
                      </span>
                    ) : (
                      s.label
                    ),
                  meta: s.at
                    ? `${s.who ? `${s.who} · ` : ""}${formatDate(s.at, "datetime")}`
                    : s.state === "current"
                      ? "Waiting"
                      : undefined,
                  state: s.state === "skipped" ? "optional" : s.state,
                }))}
            />
          </Panel>
          <Panel title="Approval trail" className="max-md:hidden">
            {item.trail.length ? (
              <ul className="flex flex-col gap-3">
                {item.trail.map((t) => (
                  <li key={t.id} className="flex gap-2.5 text-sm">
                    <PersonAvatar name={t.who} size="sm" />
                    <div className="min-w-0">
                      <div className="font-medium">
                        {t.who}{" "}
                        {t.decision === "approved"
                          ? "approved"
                          : t.decision === "rejected"
                            ? "rejected"
                            : t.decision === "changes-requested"
                              ? "asked for info"
                              : "was skipped"}
                      </div>
                      {t.at ? (
                        <div className="text-xs text-ink-4">
                          {formatDate(t.at, "datetime")}
                        </div>
                      ) : null}
                      {t.comment ? (
                        <p className="mt-0.5 text-[13px] text-ink-3 italic">
                          “{t.comment}”
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-4">
                No decisions yet. You&apos;re the first approver.
              </p>
            )}
          </Panel>
        </div>
      </div>

      {canDecide ? (
        <>
          <MobileActionBar
            className="-mx-4 md:hidden"
            hint={
              !online
                ? "Connect to approve — money decisions aren't queued."
                : forward
                  ? `Above your limit · ${nextRole} decides next`
                  : undefined
            }
          >
            <Button
              variant="outline"
              className="border-danger/40 text-danger"
              onClick={() => setAct("reject")}
            >
              Reject
            </Button>
            <Button variant="outline" onClick={() => setAct("ask")}>
              Ask
            </Button>
            <Button disabled={!online} onClick={() => setAct("approve")}>
              {forward ? approveLabel : `Approve ${formatRWF(a.amount)}`}
            </Button>
          </MobileActionBar>
        <div className="sticky bottom-0 z-20 rounded-card border border-line bg-surface/95 px-4 py-3 backdrop-blur max-md:hidden">
          <div className="flex flex-row items-start gap-2">
            <div className="flex-1">
              <label htmlFor={`note-${a.id}`} className="sr-only">
                Note to {requester ?? "the requester"} (optional; used when
                you reject or ask)
              </label>
              <div className="relative">
                <MessageSquareIcon
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-4"
                  aria-hidden
                />
                <Input
                  ref={noteRef}
                  id={`note-${a.id}`}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Add a note…"
                  className="pl-9"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="border-danger/40 text-danger hover:bg-danger-tint"
                aria-keyshortcuts="R"
                disabled={decide.pending}
                onClick={() => setAct("reject")}
              >
                Reject <Kbd>R</Kbd>
              </Button>
              <Button
                variant="outline"
                aria-keyshortcuts="I"
                disabled={decide.pending}
                onClick={() => setAct("ask")}
              >
                Ask for info <Kbd>I</Kbd>
              </Button>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    aria-keyshortcuts="A"
                    loading={decide.pending}
                    disabled={!online}
                    onClick={() => void run("approved")}
                  >
                    <CheckIcon /> {approveLabel}{" "}
                    <Kbd className="bg-white/20 text-white">A</Kbd>
                  </Button>
                </TooltipTrigger>
                {forward || !online ? (
                  <TooltipContent>
                    {!online
                      ? "Connect to approve — money decisions aren't queued."
                      : `Above your ${formatRWF(rights.limit ?? 0)} RWF limit: ${nextRole} decides next`}
                  </TooltipContent>
                ) : null}
              </Tooltip>
            </div>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-4">
            <InfoIcon className="size-3.5" aria-hidden />
            {after ? (
              <>
                Next:{" "}
                <strong className="font-medium text-ink-3">
                  {after.title}
                </strong>{" "}
                loads after you decide.
              </>
            ) : (
              "This is the last item. Undo is available for 10 seconds."
            )}
          </p>
        </div>
        </>
      ) : open && !readOnly && !myTurn ? (
        <Banner tone="info">
          Waiting for{" "}
          {SHORT_ROLE[a.approverRole] ?? ROLE_LABELS[a.approverRole]}. You can
          view it, but it&apos;s not your step.
        </Banner>
      ) : null}

      {canDecide ? (
        <ApprovalDecisionSheet
          key={`${a.id}-${act ?? ""}`}
          approval={a}
          mode={act}
          initialNote={act === "approve" ? "" : note}
          onOpenChange={(o) => !o && setAct(null)}
          onDone={() => {
            setNote("");
            onGo(after);
          }}
        />
      ) : null}
    </div>
  );
}
