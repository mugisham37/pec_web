/** Requisitions (S33–S35), approval inbox items (S36) and rule previews (S34, S37). Pure: (db, …) → view. */
import type {
  Approval,
  ApprovalSubject,
  DepartmentId,
  Receipt,
  Requisition,
  RoleSlug,
  User,
} from "../../domain/index.ts";
import { ROLE_LABELS } from "../../domain/people.ts";
import {
  APPROVER_LADDER,
  matchRule,
  quotesRequired,
  resolveApprovalRoute,
  withinLimit,
  type ApprovalRouteInput,
} from "../../domain/rules.ts";
import { addDays, daysBetween, today } from "../clock.ts";
import type { DB } from "../schema.ts";
import { budgetVsActual } from "./finance.ts";
import { openApprovals, requisitionTotal } from "./operations.ts";

export const DEPT_LABEL: Record<DepartmentId, string> = {
  "real-estate": "Real Estate",
  events: "Events & Ticketing",
  ecommerce: "E-commerce",
  finance: "Finance",
  admin: "Admin",
};

/** Expense ledger codes a requisition can be filed under, grouped for the S34 category picker. */
export const REQUISITION_CATEGORIES: {
  code: string;
  group: string;
  label: string;
}[] = [
  { code: "5300", group: "Event costs", label: "Production & sound" },
  { code: "5600", group: "Marketing", label: "Ads, print & campaigns" },
  { code: "5200", group: "Property", label: "Repairs & maintenance" },
  { code: "5950", group: "Equipment", label: "Equipment & devices" },
  { code: "5700", group: "Operations", label: "Transport & logistics" },
  { code: "5800", group: "Operations", label: "Supplies" },
  { code: "5510", group: "Operations", label: "Utilities & internet" },
];
export const categoryLabel = (code: string) => {
  const c = REQUISITION_CATEGORIES.find((x) => x.code === code);
  return c ? `${c.group} › ${c.label}` : code;
};

export const SHORT_ROLE: Partial<Record<RoleSlug, string>> = {
  "department-manager": "Manager",
  "finance-manager": "Finance",
  ceo: "CEO",
};

/** Who holds a role for a department (the manager of that department; Finance and CEO are company-wide). */
export function approverFor(
  db: Pick<DB, "users">,
  role: RoleSlug,
  department: DepartmentId,
): User | undefined {
  return db.users.find(
    (u) =>
      u.role === role &&
      u.status === "active" &&
      (role !== "department-manager" || u.department === department),
  );
}

export const routeFor = (
  db: Pick<DB, "approvalRules">,
  input: ApprovalRouteInput,
) => resolveApprovalRoute(input, db.approvalRules);

export type RoutePreview = {
  route: RoleSlug[];
  ruleName?: string;
  ruleId?: string;
  skipped: { name: string; reason: string }[];
  quotes: number;
  /** Ladder roles left out and why ("Not needed · under 5,000,000 RWF"). */
  notNeeded: { role: RoleSlug; reason: string }[];
  people: { role: RoleSlug; user?: User }[];
};

/** S34 / S37: the path a request would follow now, with the matching rule and the people. */
export function routePreview(
  db: Pick<DB, "approvalRules" | "users">,
  input: ApprovalRouteInput,
): RoutePreview {
  const m = matchRule(db.approvalRules, input);
  const route = routeFor(db, input);
  const notNeeded: RoutePreview["notNeeded"] = [];
  for (const role of APPROVER_LADDER) {
    if (route.includes(role)) continue;
    if (role === input.requesterRole)
      notNeeded.push({
        role,
        reason: "Skipped · you can't approve your own request",
      });
    else if (
      role === "department-manager" &&
      !["real-estate", "events", "ecommerce"].includes(input.department)
    )
      notNeeded.push({
        role,
        reason: "Skipped · no department manager for this department",
      });
    else if (
      route.length &&
      withinLimit(route[route.length - 1]!, input.amount)
    )
      notNeeded.push({
        role,
        reason: `Not needed · within ${SHORT_ROLE[route[route.length - 1]!] ?? "the"} limit`,
      });
  }
  return {
    route,
    ruleId: m.rule?.id,
    ruleName: m.rule?.name,
    skipped: m.skipped.map((s) => ({ name: s.rule.name, reason: s.reason })),
    quotes: quotesRequired(db.approvalRules, input),
    notNeeded,
    people: route.map((role) => ({
      role,
      user: approverFor(db, role, input.department),
    })),
  };
}

export type BudgetImpact = {
  label: string;
  code: string;
  budget: number;
  spent: number;
  committed: number;
};
/** Budget line (department × ledger code, this fiscal year): spent from the ledger, committed = approved or pending requests not yet paid. */
export function requisitionBudget(
  db: Pick<DB, "budgets" | "transactions" | "requisitions">,
  departmentId: DepartmentId,
  category: string,
  excludeId?: string,
): BudgetImpact | undefined {
  const year = Number(today().slice(0, 4));
  const line = budgetVsActual(db, departmentId, year).find(
    (l) => l.ledgerCode === category,
  );
  if (!line) return undefined;
  const committed = db.requisitions
    .filter(
      (r) =>
        r.id !== excludeId &&
        r.departmentId === departmentId &&
        r.category === category &&
        (r.status === "pending-approval" || r.status === "approved"),
    )
    .reduce((s, r) => s + requisitionTotal(r), 0);
  const prefix = {
    "real-estate": "RE",
    events: "EV",
    ecommerce: "EC",
    finance: "FIN",
    admin: "ADM",
  }[departmentId];
  return {
    label: `${prefix}-${category}-${year}`,
    code: category,
    budget: line.budget,
    spent: line.actual,
    committed,
  };
}

export type ReqStage =
  | "draft"
  | "in-approval"
  | "to-pay"
  | "receipts-due"
  | "to-check"
  | "completed"
  | "rejected";
export const REQ_STAGES: { id: ReqStage; label: string }[] = [
  { id: "draft", label: "Draft" },
  { id: "in-approval", label: "In approval" },
  { id: "to-pay", label: "To pay" },
  { id: "receipts-due", label: "Paid – receipts due" },
  { id: "to-check", label: "Receipts to check" },
  { id: "completed", label: "Completed" },
  { id: "rejected", label: "Rejected" },
];
export function reqStage(r: Pick<Requisition, "status">): ReqStage {
  switch (r.status) {
    case "draft":
      return "draft";
    case "pending-approval":
    case "changes-requested":
      return "in-approval";
    case "approved":
      return "to-pay";
    case "paid":
      return "receipts-due";
    case "receipts-submitted":
      return "to-check";
    case "reconciled":
      return "completed";
    default:
      return "rejected";
  }
}

/** Receipts are due 7 days after payment. */
export const receiptsDueOn = (r: Pick<Requisition, "payment">) =>
  r.payment ? addDays(r.payment.paidAt.slice(0, 10), 7) : undefined;

export type ReqDot = {
  label: string;
  state: "done" | "current" | "upcoming" | "blocked" | "skipped";
};
/** Lifecycle: Submitted → each approver → Paid → Receipts → Complete. */
export function requisitionTrack(
  db: Pick<DB, "approvals" | "users">,
  r: Requisition,
): (ReqDot & { at?: string; who?: string })[] {
  const steps = db.approvals
    .filter((a) => a.subject.id === r.id && a.subject.type === "requisition")
    .sort((a, b) => a.step - b.step);
  const nameOf = (id?: string) =>
    id ? db.users.find((u) => u.id === id)?.name : undefined;
  const out: (ReqDot & { at?: string; who?: string })[] = [
    {
      label: "Submitted",
      state: r.status === "draft" ? "current" : "done",
      at: r.submittedAt,
      who: nameOf(r.requesterId),
    },
  ];
  let blocked = false;
  for (const a of steps) {
    const state: ReqDot["state"] =
      a.decision === "approved"
        ? "done"
        : a.decision === "rejected" || a.decision === "changes-requested"
          ? "blocked"
          : a.decision === "skipped"
            ? "skipped"
            : blocked
              ? "upcoming"
              : "current";
    if (state === "current" || state === "blocked") blocked = true;
    out.push({
      label: SHORT_ROLE[a.approverRole] ?? ROLE_LABELS[a.approverRole],
      state,
      at: a.decidedAt,
      who: nameOf(a.approverId),
    });
  }
  const paid = !!r.payment;
  const closed = r.status === "rejected" || r.status === "cancelled";
  out.push({
    label: "Paid",
    state: paid ? "done" : r.status === "approved" ? "current" : "upcoming",
    at: r.payment?.paidAt,
  });
  out.push({
    label: "Receipts",
    state:
      r.status === "receipts-submitted" || r.status === "reconciled"
        ? "done"
        : r.status === "paid"
          ? "current"
          : "upcoming",
  });
  out.push({
    label: "Complete",
    state:
      r.status === "reconciled"
        ? "done"
        : r.status === "receipts-submitted"
          ? "current"
          : "upcoming",
    at: r.reconcile?.completedAt,
  });
  return closed
    ? out.map((d) =>
        d.state === "current" ? { ...d, state: "upcoming" as const } : d,
      )
    : out;
}

/** Who the request waits on now (for the "With" column). */
export function waitingOn(
  db: Pick<DB, "approvals" | "users">,
  r: Requisition,
): { user?: User; label: string } | undefined {
  if (r.status === "pending-approval") {
    const a = openApprovals(db).find((x) => x.subject.id === r.id);
    if (!a) return undefined;
    const u = approverFor(db, a.approverRole, r.departmentId);
    return {
      user: u,
      label: SHORT_ROLE[a.approverRole] ?? ROLE_LABELS[a.approverRole],
    };
  }
  if (r.status === "approved" || r.status === "receipts-submitted")
    return {
      user: approverFor(db, "finance-manager", r.departmentId),
      label: "Finance",
    };
  if (
    r.status === "paid" ||
    r.status === "changes-requested" ||
    r.status === "draft"
  )
    return {
      user: db.users.find((u) => u.id === r.requesterId),
      label: "Requester",
    };
  return undefined;
}

/** Age or deadline chip: days waiting at this stage, or receipts due/overdue. */
export function requisitionAge(
  r: Requisition,
  asOf = today(),
):
  | {
      label: string;
      tone: "neutral" | "info" | "warning" | "danger" | "success";
    }
  | undefined {
  if (r.status === "paid") {
    const due = receiptsDueOn(r)!;
    const d = daysBetween(asOf, due);
    return d < 0
      ? { label: `Receipts overdue ${-d}d`, tone: "danger" }
      : {
          label: d === 0 ? "Receipts due today" : `Receipts due in ${d}d`,
          tone: d <= 2 ? "warning" : "neutral",
        };
  }
  const since =
    r.status === "pending-approval" || r.status === "changes-requested"
      ? r.submittedAt
      : r.status === "approved"
        ? undefined
        : undefined;
  if (since) {
    const d = daysBetween(since.slice(0, 10), asOf);
    return {
      label: d <= 0 ? "Today" : `${d} day${d === 1 ? "" : "s"}`,
      tone: d >= 4 ? "danger" : d >= 2 ? "warning" : "info",
    };
  }
  return undefined;
}

export type RequisitionRow = {
  requisition: Requisition;
  total: number;
  stage: ReqStage;
  requester?: User;
  with?: { user?: User; label: string };
  track: ReqDot[];
  age?: ReturnType<typeof requisitionAge>;
  needsMe: boolean;
};
export function requisitionRow(
  db: DB,
  r: Requisition,
  me?: User | null,
): RequisitionRow {
  const w = waitingOn(db, r);
  const finance =
    me?.role === "finance-manager" ||
    me?.role === "accountant" ||
    me?.role === "ceo";
  const needsMe =
    !!me &&
    (w?.user?.id === me.id ||
      (finance &&
        (r.status === "approved" || r.status === "receipts-submitted")) ||
      (r.requesterId === me.id &&
        (r.status === "paid" || r.status === "changes-requested")));
  return {
    requisition: r,
    total: requisitionTotal(r),
    stage: reqStage(r),
    requester: db.users.find((u) => u.id === r.requesterId),
    with: w,
    track: requisitionTrack(db, r),
    age: requisitionAge(r),
    needsMe,
  };
}

/** KPIs for the S33 header (from the same rows as the list, so they always agree). */
export function requisitionKpis(rows: RequisitionRow[]) {
  const sum = (f: (r: RequisitionRow) => boolean) => {
    const xs = rows.filter(f);
    return { amount: xs.reduce((s, r) => s + r.total, 0), count: xs.length };
  };
  return {
    requested: sum((r) => r.stage !== "draft"),
    pending: sum((r) => r.stage === "in-approval"),
    toPay: sum((r) => r.stage === "to-pay"),
    paid: sum((r) => !!r.requisition.payment),
    receiptsMissing: sum((r) => r.stage === "receipts-due"),
    overdue: rows.filter(
      (r) => r.age?.tone === "danger" && r.stage === "receipts-due",
    ).length,
  };
}

export const linkLabel = (
  db: Pick<DB, "events" | "properties" | "maintenance" | "orders">,
  link?: { type: string; id: string },
) => {
  if (!link) return undefined;
  if (link.type === "event") {
    const e = db.events.find((x) => x.id === link.id);
    return e && { label: e.name, href: `/events/${e.slug}`, date: e.startsAt };
  }
  if (link.type === "property") {
    const p = db.properties.find((x) => x.id === link.id);
    return p && { label: p.name, href: `/real-estate/properties/${p.slug}` };
  }
  if (link.type === "maintenance") {
    const m = db.maintenance.find((x) => x.id === link.id);
    return (
      m && {
        label: `${m.ref} · ${m.title}`,
        href: `/real-estate/maintenance/${m.ref}`,
      }
    );
  }
  return undefined;
};

// ── Reconciliation (S35) ──────────────────────────────────────────────────
export type CheckState = "ok" | "warn" | "fail";
export type ReconcileLine = {
  index: number;
  description: string;
  paid: number;
  actual: number;
  receipt?: Receipt;
  tag?: string;
  check: { state: CheckState; text: string };
  accepted?: { reason: string; byId: string };
};

/** Lines vs receipts, computed (never decorative): default actual = the receipt total. */
export function reconcileView(db: Pick<DB, "receipts">, r: Requisition) {
  const receipts = db.receipts
    .filter((x) => x.requisitionId === r.id && x.status !== "rejected")
    .sort((a, b) => a.id.localeCompare(b.id));
  const tagOf = (rc: Receipt) => `R${receipts.indexOf(rc) + 1}`;
  const paidAt = r.payment?.paidAt.slice(0, 10);
  const lines: ReconcileLine[] = r.items.map((it, index) => {
    const paid = it.qty * it.unitPrice;
    const receipt =
      receipts.find((x) => x.line === index) ??
      (r.items.length === 1 ? receipts[0] : undefined);
    const override = r.reconcile?.actuals[index];
    const actual = override ?? receipt?.amount ?? paid;
    const accepted = receipt
      ? r.reconcile?.accepted.find((a) => a.receiptId === receipt.id)
      : undefined;
    let check: ReconcileLine["check"];
    if (!receipt) check = { state: "fail", text: "No receipt" };
    else if (!receipt.ebmNumber && !accepted)
      check = { state: "warn", text: "Handwritten receipt" };
    else if (receipt.amount !== actual)
      check = {
        state: "warn",
        text: `Receipt says ${receipt.amount.toLocaleString("en-US")}`,
      };
    else if (accepted) check = { state: "ok", text: "Accepted without EBM" };
    else
      check = {
        state: "ok",
        text: actual < paid ? "Matches · under budget" : "Matches",
      };
    return {
      index,
      description: it.description,
      paid,
      actual,
      receipt,
      tag: receipt && tagOf(receipt),
      check,
      accepted: accepted && { reason: accepted.reason, byId: accepted.byId },
    };
  });
  const paid = lines.reduce((s, l) => s + l.paid, 0);
  const actual = lines.reduce((s, l) => s + l.actual, 0);
  const unspent = paid - actual;
  const returned = r.reconcile?.returned;
  const receiptTotal = receipts.reduce((s, x) => s + x.amount, 0);
  const noEbm = receipts.filter(
    (x) =>
      !x.ebmNumber && !r.reconcile?.accepted.some((a) => a.receiptId === x.id),
  );
  const early = receipts.filter((x) => paidAt && x.date < paidAt);
  const checks: { state: CheckState; text: string }[] = [
    {
      state: receiptTotal === actual ? "ok" : "warn",
      text:
        receiptTotal === actual
          ? "Amounts match the receipts"
          : `Receipts total ${receiptTotal.toLocaleString("en-US")} vs actual ${actual.toLocaleString("en-US")}`,
    },
    {
      state: early.length ? "warn" : "ok",
      text: early.length
        ? `Receipt ${early.map(tagOf).join(", ")} is dated before the payment (${paidAt})`
        : "Dated after payment",
    },
    {
      state: noEbm.length ? "warn" : "ok",
      text: noEbm.length
        ? `No EBM number (${noEbm.map(tagOf).join(", ")})`
        : "EBM receipts",
    },
    {
      state: lines.every((l) => l.receipt) ? "ok" : "fail",
      text: lines.every((l) => l.receipt)
        ? "Every line has a receipt"
        : `${lines.filter((l) => !l.receipt).length} line(s) without a receipt`,
    },
  ];
  const blockers: string[] = [];
  if (!receipts.length) blockers.push("No receipts uploaded yet.");
  else if (
    lines.some(
      (l) =>
        !l.receipt ||
        (l.check.state !== "ok" &&
          !l.accepted &&
          l.check.text === "Handwritten receipt"),
    )
  )
    blockers.push("Every line needs a receipt or an accepted reason.");
  if (unspent > 0 && (!returned || returned.amount !== unspent))
    blockers.push(
      `Unspent ${unspent.toLocaleString("en-US")} RWF must be returned or recorded before completing.`,
    );
  if (unspent < 0)
    blockers.push(
      `Actual is ${(-unspent).toLocaleString("en-US")} RWF above what was paid. Lower it or raise a top-up request.`,
    );
  return {
    receipts,
    lines,
    paid,
    actual,
    unspent,
    returned,
    checks,
    passed: checks.filter((c) => c.state === "ok").length,
    blockers,
    tagOf,
  };
}

// ── Approval inbox (S36) ──────────────────────────────────────────────────
export const SUBJECT_LABEL: Record<ApprovalSubject, string> = {
  requisition: "Requisition",
  bill: "Supplier bill",
  payout: "Landlord payout",
  "purchase-order": "Purchase order",
  refund: "Refund",
  "stock-write-off": "Stock write-off",
  contract: "Contract",
  "price-change": "Price change",
  "tax-return": "Tax payment",
  "commission-adjustment": "Commission adjustment",
};
/** Inbox type tabs (`?type=`) and the subjects each covers. */
export const INBOX_TYPES = [
  { id: "for-me", label: "For me" },
  { id: "requisitions", label: "Requisitions", subjects: ["requisition"] },
  { id: "payouts", label: "Payouts & commissions", subjects: ["payout", "commission-adjustment"] },
  {
    id: "purchases",
    label: "Purchases & bills",
    subjects: ["purchase-order", "bill"],
  },
  { id: "refunds", label: "Refunds", subjects: ["refund"] },
  {
    id: "stock",
    label: "Stock & prices",
    subjects: ["stock-write-off", "price-change"],
  },
  { id: "taxes", label: "Tax payments", subjects: ["tax-return"] },
  { id: "contracts", label: "Contracts", subjects: ["contract"] },
  /** Items I sent back with a question; they return to "For me" when answered (S63 phone segment). */
  { id: "asked", label: "Asked for info" },
  { id: "decided", label: "Decided by me" },
  { id: "all", label: "All open" },
] as const satisfies {
  id: string;
  label: string;
  subjects?: ApprovalSubject[];
}[];
export type InboxType = (typeof INBOX_TYPES)[number]["id"];

/** Batch approve is allowed only for small items (≤ this amount). */
export const BATCH_APPROVE_MAX = 200_000;

export type InboxLine = {
  description: string;
  qty?: number;
  unitPrice?: number;
  total: number;
};
export type InboxItem = {
  approval: Approval;
  typeLabel: string;
  title: string;
  requester?: User;
  /** Canonical page of the thing being approved. */
  href?: string;
  meta: string[];
  lines: InboxLine[];
  purpose?: string;
  metrics: { label: string; value: string; sub?: string; pct?: number }[];
  checks: { state: CheckState; text: string }[];
  attachments: { id: string; name: string; sizeBytes: number }[];
  track: (ReqDot & { at?: string; who?: string })[];
  trail: {
    id: string;
    who: string;
    decision: Approval["decision"];
    at?: string;
    comment?: string;
  }[];
  budget?: BudgetImpact & { request: number };
  withdrawn?: boolean;
};

const fmt = (n: number) => n.toLocaleString("en-US");

/** Everything S36 shows for one approval, per subject type. */
export function inboxItem(db: DB, a: Approval): InboxItem {
  const steps = db.approvals
    .filter(
      (x) => x.subject.id === a.subject.id && x.subject.type === a.subject.type,
    )
    .sort((x, y) => x.step - y.step);
  const nameOf = (id?: string) =>
    id ? db.users.find((u) => u.id === id)?.name : undefined;
  const requester = db.users.find((u) => u.id === a.requesterId);
  const trail = steps
    .filter((s) => s.decision !== "pending")
    .map((s) => ({
      id: s.id,
      who: nameOf(s.approverId) ?? ROLE_LABELS[s.approverRole],
      decision: s.decision,
      at: s.decidedAt,
      comment: s.comment,
    }));
  const genericTrack = [
    {
      label: "Submitted",
      state: "done" as const,
      at: a.createdAt,
      who: requester?.name,
    },
    ...steps.map((s) => ({
      label: SHORT_ROLE[s.approverRole] ?? ROLE_LABELS[s.approverRole],
      state: (s.decision === "approved"
        ? "done"
        : s.decision === "pending"
          ? openApprovals(db).some((o) => o.id === s.id)
            ? "current"
            : "upcoming"
          : s.decision === "skipped"
            ? "skipped"
            : "blocked") as ReqDot["state"],
      at: s.decidedAt,
      who: nameOf(s.approverId),
    })),
  ];
  const base: InboxItem = {
    approval: a,
    typeLabel: SUBJECT_LABEL[a.subject.type],
    title: a.title,
    requester,
    meta: [],
    lines: [],
    metrics: [{ label: "Amount", value: `${fmt(a.amount)} RWF` }],
    checks: [],
    attachments: [],
    track: genericTrack,
    trail,
  };
  const dup = (payee: string, amount: number, id: string) =>
    db.requisitions.some(
      (r) =>
        r.id !== id &&
        r.payee.name === payee &&
        requisitionTotal(r) === amount &&
        r.status !== "rejected" &&
        r.status !== "cancelled" &&
        r.status !== "draft",
    );

  // There is no copy of other modules' records here: the server sends a summary, never "withdrawn".
  if (a.subject.type !== "requisition") {
    const detail = (db as DB & { details?: ReadonlyMap<string, { counterparty?: string; lines: InboxLine[] }> }).details?.get(a.subject.id);
    return detail ? { ...base, meta: detail.counterparty ? [detail.counterparty] : [], lines: detail.lines } : base;
  }

  switch (a.subject.type) {
    case "requisition": {
      const r = db.requisitions.find((x) => x.id === a.subject.id);
      if (!r) return { ...base, withdrawn: true };
      const total = requisitionTotal(r);
      const budget = requisitionBudget(db, r.departmentId, r.category, r.id);
      const link = linkLabel(db, r.link);
      const quotesNeeded = quotesRequired(db.approvalRules, {
        subject: "requisition",
        amount: total,
        department: r.departmentId,
        category: r.category,
      });
      const quotes = (r.attachments ?? []).filter((f) =>
        /quote/i.test(f.name),
      ).length;
      const after = budget ? budget.spent + budget.committed + total : 0;
      const pct =
        budget && budget.budget
          ? Math.round((after / budget.budget) * 100)
          : undefined;
      const checks: InboxItem["checks"] = [];
      if (budget && pct !== undefined && pct >= 90)
        checks.push({
          state: pct > 100 ? "fail" : "warn",
          text: `Budget ${pct}% used after this`,
        });
      if (quotesNeeded)
        checks.push({
          state: quotes >= quotesNeeded ? "ok" : "warn",
          text:
            quotes >= quotesNeeded
              ? `${quotes} quotes attached`
              : `Needs ${quotesNeeded} quotes · ${quotes} attached`,
        });
      checks.push({
        state: r.payee.tin && r.payee.accountMasked ? "ok" : "warn",
        text:
          r.payee.tin && r.payee.accountMasked
            ? `Payee verified · ${r.payee.bank ?? "Bank"} ${r.payee.accountMasked}`
            : "Payee not verified yet",
      });
      if (link) checks.push({ state: "ok", text: `Linked to ${link.label}` });
      // over budget is already the "Budget N% used" line above
      if (budget) {
        if (pct === undefined || pct <= 100)
          checks.push({ state: "ok", text: "Within budget" });
      } else
        checks.push({
          state: "warn",
          text: "No budget line · Finance assigns one",
        });
      checks.push(
        dup(r.payee.name, total, r.id)
          ? { state: "warn", text: "Same payee and amount on another request" }
          : { state: "ok", text: "No duplicate payment found" },
      );
      const metrics: InboxItem["metrics"] = [
        { label: "Amount", value: `${fmt(total)} RWF` },
      ];
      if (budget)
        metrics.push({
          label: "Budget left after",
          value: `${fmt(budget.budget - after)}`,
          sub: `of ${fmt(budget.budget)}`,
          pct,
        });
      return {
        ...base,
        title: r.title,
        href: `/requisitions/${r.ref}`,
        meta: [
          `needed by ${r.neededBy}`,
          `pay ${r.payee.name}${r.payMethod ? ` by ${r.payMethod === "bank" ? "bank transfer" : r.payMethod === "momo" ? "MoMo" : "cash advance"}` : ""}`,
        ],
        lines: r.items.map((i) => ({
          description: i.description,
          qty: i.qty,
          unitPrice: i.unitPrice,
          total: i.qty * i.unitPrice,
        })),
        purpose: r.purpose,
        metrics,
        checks: [
          ...checks.filter((c) => c.state !== "ok"),
          ...checks.filter((c) => c.state === "ok"),
        ],
        attachments: r.attachments ?? [],
        track: requisitionTrack(db, r).filter((d) => d.label !== "Complete"),
        budget: budget && { ...budget, request: total },
      };
    }
    default:
      return base;
  }
}

/** Open items the user may decide, sorted by due date, plus the totals for the header. */
export function inboxSummary(items: Approval[], asOf = today()) {
  const dueToday = items.filter((a) => a.dueAt.slice(0, 10) <= asOf).length;
  return {
    count: items.length,
    dueToday,
    total: items.reduce((s, a) => s + a.amount, 0),
  };
}

export type RequisitionDraft = Pick<
  Requisition,
  "title" | "purpose" | "category" | "neededBy" | "items" | "payee"
> &
  Partial<Pick<Requisition, "attachments" | "payMethod">>;
/** S34 validation, exact wording. Keys: field names, `items.N.qty|unitPrice|description`. */
export function requisitionErrors(
  r: RequisitionDraft,
  quotesNeeded: number,
  quotesAbove: number | null = 1_000_000,
  asOf = today(),
): Record<string, string> {
  const e: Record<string, string> = {};
  if (!r.title.trim()) e.title = "Add a title.";
  else if (r.title.length > 80) e.title = "Keep the title under 80 characters.";
  if (!r.category) e.category = "Choose a category.";
  if (!r.neededBy) e.neededBy = "Pick the date you need the money by.";
  else if (r.neededBy < asOf)
    e.neededBy = "Needed-by date can't be in the past.";
  if (r.purpose.trim().length < 20)
    e.purpose = "Describe the purpose (at least 20 characters).";
  else if (r.purpose.length > 200)
    e.purpose = "Keep the purpose under 200 characters.";
  const lines = r.items.filter((i) => i.description.trim() || i.unitPrice);
  if (!lines.length) e.items = "Add at least one item.";
  r.items.forEach((it, i) => {
    if (!it.description.trim() && !it.unitPrice) return;
    if (!it.description.trim())
      e[`items.${i}.description`] = "Describe the item.";
    if (!Number.isInteger(it.qty) || it.qty < 1)
      e[`items.${i}.qty`] = "Quantity must be 1 or more.";
    if (!Number.isInteger(it.unitPrice) || it.unitPrice <= 0)
      e[`items.${i}.unitPrice`] = "Unit price must be a whole amount in RWF.";
  });
  if (!r.payee.name.trim()) e.payee = "Choose who gets paid.";
  const quotes = (r.attachments ?? []).length;
  if (quotesNeeded && quotes < quotesNeeded)
    e.quotes = `Requests over ${(quotesAbove ?? 0).toLocaleString("en-US")} RWF need ${quotesNeeded} quotes — ${quotes} attached.`;
  return e;
}
