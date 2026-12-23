import type {
Account,
Bill,
DepartmentId,
Invoice,Transaction
} from "../../domain/index.ts";
import {
daysBetween,periodOf,today
} from "../clock.ts";
import type { DB } from "../schema.ts";
import {
accountBalance,budgetVsActual
} from "./finance.ts";
import { requisitionTotal } from "./operations.ts";
export const OPERATING: DepartmentId[] = ["real-estate", "events", "ecommerce"];
export const ledgerName = (db: Pick<DB, "ledgerAccounts">, code: string) =>
  db.ledgerAccounts.find((l) => l.code === code)?.name ??
  (code ? code : "Needs category");

/* ───────────── Transactions (S39) ───────────── */

export type TxView =
  "all" | "income" | "expense" | "needs-category" | "unmatched";
export const isTransfer = (t: Transaction) =>
  !!t.transferId || t.ledgerCode === "1900";
export const needsCategory = (t: Transaction) => !t.ledgerCode;
export const isUnmatched = (t: Transaction) => t.status === "pending";
export type TxStatus = "matched" | "open" | "transfer" | "booked";
export const txStatus = (t: Transaction): TxStatus =>
  isTransfer(t)
    ? "transfer"
    : isUnmatched(t)
      ? "open"
      : t.source
        ? "matched"
        : "booked";

export type TxFilter = {
  view: TxView;
  from: string;
  to: string;
  account?: string;
  dept?: string;
  category?: string;
  q?: string;
};

export type MatchCandidate = {
  invoice: Invoice;
  total: number;
  confidence: number;
  reasons: { label: string; ok: boolean }[];
};

/* ───────────── Overview (S38) ───────────── */

import type { Span } from "./company.ts";
export type { Span };

/** The last locked month, e.g. "2026-11"; undefined when nothing is locked. */
export const closedTo = (db: Pick<DB, "monthCloses">) =>
  db.monthCloses
    .filter((m) => m.status === "locked")
    .map((m) => m.period)
    .sort()
    .at(-1);

/* ───────────── Bills (S41) ───────────── */

export type BillView =
  "to-review" | "awaiting" | "approved" | "scheduled" | "paid" | "all";
export const billView = (b: Bill): Exclude<BillView, "all"> | "rejected" =>
  b.status === "draft"
    ? "to-review"
    : b.status === "pending-approval"
      ? "awaiting"
      : b.status === "approved"
        ? b.scheduledFor
          ? "scheduled"
          : "approved"
        : b.status === "paid"
          ? "paid"
          : "rejected";
/** "0219-2026-114380": 4 digits, year, 6 digits. */
export const EBM_PATTERN = /^\d{4}-\d{4}-\d{6}$/;
export function reconList(db: DB, period = periodOf(today())) {
  return db.accounts
    .filter((a) => a.kind !== "cash")
    .map((account) => {
      const rec = db.reconciliations.find(
        (r) => r.accountId === account.id && r.period === period,
      );
      const last = db.reconciliations
        .filter((r) => r.accountId === account.id && r.status === "reconciled")
        .sort((a, b) => b.period.localeCompare(a.period))[0];
      const lines = db.statementLines.filter(
        (l) => l.accountId === account.id && periodOf(l.date) === period,
      );
      return {
        account,
        rec,
        last,
        lines: lines.length,
        unmatched: lines.filter((l) => !l.matchedTransactionId).length,
        balance: accountBalance(db, account.id),
      };
    });
}

/* ───────────── Budgets (S44) ───────────── */

export type BudgetStatus = "on-track" | "warning" | "over";
/** Used = (spent + committed) / budget everywhere; <80% on track, 80–99% warning, ≥100% over. */
export const budgetStatus = (used: number): BudgetStatus =>
  used >= 1 ? "over" : used >= 0.8 ? "warning" : "on-track";
export const yearElapsed = (fy: number, asOf = today()) =>
  Math.min(
    1,
    Math.max(
      0,
      (daysBetween(`${fy}-01-01`, asOf) + 1) /
        (daysBetween(`${fy}-01-01`, `${fy}-12-31`) + 1),
    ),
  );

/** Approved-but-unpaid requisitions and approved/waiting bills, per department × ledger code. */
export function commitments(
  db: Pick<DB, "requisitions" | "bills">,
  departmentId: string,
  fy: number,
) {
  const out: {
    ledgerCode: string;
    ref: string;
    title: string;
    amount: number;
    href: string;
  }[] = [];
  for (const r of db.requisitions)
    if (
      r.departmentId === departmentId &&
      r.status === "approved" &&
      (r.submittedAt ?? r.createdAt).startsWith(String(fy))
    )
      out.push({
        ledgerCode: r.category,
        ref: r.ref,
        title: r.title,
        amount: r.approvedAmount ?? requisitionTotal(r),
        href: `/requisitions/${r.ref}`,
      });
  for (const b of db.bills)
    if (
      b.departmentId === departmentId &&
      (b.status === "approved" || b.status === "pending-approval") &&
      b.billDate.startsWith(String(fy))
    )
      out.push({
        ledgerCode: b.ledgerCode,
        ref: b.ref,
        title: `${b.supplierName} – ${b.description}`,
        amount: b.net,
        href: `/finance/bills?bill=${b.ref}`,
      });
  return out;
}

export function budgetOverview(db: DB, fy: number, asOf = today()) {
  const depts = db.budgets.filter((b) => b.fiscalYear === fy);
  const rows = depts.map((b) => {
    const actual = budgetVsActual(db, b.departmentId, fy);
    const commits = commitments(db, b.departmentId, fy);
    const lines = actual.map((l) => {
      const committed = commits
        .filter((c) => c.ledgerCode === l.ledgerCode)
        .reduce((s, c) => s + c.amount, 0);
      const used = l.budget ? (l.actual + committed) / l.budget : 0;
      return {
        ledgerCode: l.ledgerCode,
        name: ledgerName(db, l.ledgerCode),
        budget: l.budget,
        spent: l.actual,
        committed,
        left: l.budget - l.actual - committed,
        used,
        status: budgetStatus(used),
      };
    });
    const budget = lines.reduce((s, l) => s + l.budget, 0);
    const spent = lines.reduce((s, l) => s + l.spent, 0);
    const committed = lines.reduce((s, l) => s + l.committed, 0);
    const used = budget ? (spent + committed) / budget : 0;
    return {
      departmentId: b.departmentId,
      budget,
      spent,
      committed,
      remaining: budget - spent - committed,
      used,
      status: budgetStatus(used),
      lines,
      commits,
    };
  });
  const sum = (k: "budget" | "spent" | "committed" | "remaining") =>
    rows.reduce((s, r) => s + r[k], 0);
  return {
    fy,
    rows,
    total: {
      budget: sum("budget"),
      spent: sum("spent"),
      committed: sum("committed"),
      remaining: sum("remaining"),
    },
    elapsed: yearElapsed(fy, asOf),
    years: [...new Set(db.budgets.map((b) => b.fiscalYear))].sort(),
  };
}

/* ───────────── Profit & loss by department (S46) ───────────── */

export type PnlColumn = "real-estate" | "events" | "ecommerce" | "shared";
export const PNL_COLUMNS: PnlColumn[] = [
  "real-estate",
  "events",
  "ecommerce",
  "shared",
];
export type PnlLine = {
  code: string;
  name: string;
  section: "revenue" | "cost" | "opex";
  values: Record<PnlColumn, number>;
  total: number;
  compare: number;
};

/* ───────────── Month-end close (S47) ───────────── */

export type CloseStatus = "done" | "in-progress" | "blocked" | "not-started";
export type CloseTaskView = {
  id: string;
  section: "Cash & bank" | "Operations" | "Adjustments" | "Tax & review";
  title: string;
  status: CloseStatus;
  detail?: string;
  auto: boolean;
  href?: string;
  refs?: string[];
  ownerId?: string;
  doneAt?: string;
  children?: { label: string; ok: boolean; detail?: string; href?: string }[];
};
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const monthOfPeriod = (period: string) =>
  MONTHS[Number(period.slice(5)) - 1]!;
export const monthLabel = (period: string) =>
  `${monthOfPeriod(period)} ${period.slice(0, 4)}`;

/* ───────────── Accounts (S42) ───────────── */

/** Bank → mobile-money wallet costs a 1,500 RWF fee charged to the sender; every other move is free. */
export function transferFee(
  from: Pick<Account, "kind">,
  to: Pick<Account, "kind">,
): number {
  return from.kind === "bank" && to.kind === "momo" ? 1_500 : 0;
}
