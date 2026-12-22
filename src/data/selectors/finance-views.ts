import type {
  Account,
  Bill,
  DepartmentId,
  Invoice,
  MonthClose,
  Transaction,
} from "../../domain/index.ts";
import { invoiceTotals } from "../../domain/rules.ts";
import {
  addDays,
  daysBetween,
  lastPeriods,
  periodEnd,
  periodOf,
  periodStart,
  today,
} from "../clock.ts";
import type { DB } from "../schema.ts";
import {
  accountBalance,
  billTotal,
  budgetVsActual,
  cashPosition,
  invoiceState,
  monthlySeries,
  profitAndLoss,
  receivables,
} from "./finance.ts";
import { requisitionTotal } from "./operations.ts";

const signed = (t: Pick<Transaction, "direction" | "amount">) =>
  t.direction === "in" ? t.amount : -t.amount;
const live = (t: Transaction) => t.status !== "void";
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
const inView = (t: Transaction, v: TxView) =>
  v === "all" ||
  (v === "income" && t.direction === "in" && !isTransfer(t)) ||
  (v === "expense" && t.direction === "out" && !isTransfer(t)) ||
  (v === "needs-category" && needsCategory(t)) ||
  (v === "unmatched" && isUnmatched(t));

/** Filtered ledger rows, view counts over the same date/account/department scope, and in/out/net of the shown rows. */
export function transactionRows(
  db: Pick<DB, "transactions">,
  f: TxFilter,
  scopeDept?: DepartmentId,
) {
  const q = f.q?.trim().toLowerCase();
  const scoped = db.transactions.filter(
    (t) =>
      live(t) &&
      t.date >= f.from &&
      t.date <= f.to &&
      (!f.account || t.accountId === f.account) &&
      (!f.dept || t.departmentId === f.dept) &&
      (!scopeDept || t.departmentId === scopeDept) &&
      (!f.category || t.ledgerCode === f.category) &&
      (!q ||
        `${t.description} ${t.counterparty} ${t.ref} ${t.reference}`
          .toLowerCase()
          .includes(q)),
  );
  const views: TxView[] = [
    "all",
    "income",
    "expense",
    "needs-category",
    "unmatched",
  ];
  const counts = Object.fromEntries(
    views.map((v) => [v, scoped.filter((t) => inView(t, v)).length]),
  ) as Record<TxView, number>;
  const rows = scoped
    .filter((t) => inView(t, f.view))
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.createdAt.localeCompare(a.createdAt) ||
        b.ref.localeCompare(a.ref),
    );
  const flows = rows.filter((t) => !isTransfer(t));
  const inSum = flows
    .filter((t) => t.direction === "in")
    .reduce((s, t) => s + t.amount, 0);
  const outSum = flows
    .filter((t) => t.direction === "out")
    .reduce((s, t) => s + t.amount, 0);
  return {
    rows,
    counts,
    totals: { in: inSum, out: outSum, net: inSum - outSum },
  };
}

export type MatchCandidate = {
  invoice: Invoice;
  total: number;
  confidence: number;
  reasons: { label: string; ok: boolean }[];
};
const words = (s: string) =>
  new Set(
    s
      .toLowerCase()
      .split(/[^a-z]+/)
      .filter(
        (w) => w.length > 2 && !["ltd", "the", "deposit", "momo"].includes(w),
      ),
  );
/** Open invoices that could explain a money-in line, best first. Amount equality dominates; a name or ref match adds confidence. */
export function matchCandidates(
  db: Pick<DB, "invoices">,
  tx: Transaction,
): MatchCandidate[] {
  if (tx.direction !== "in") return [];
  const cp = words(`${tx.counterparty} ${tx.description}`);
  return db.invoices
    .filter((i) => i.status === "issued")
    .map((invoice) => {
      const total = invoiceTotals(invoice.lines).total;
      const sameAmount = total === tx.amount;
      const nameHit = [...words(invoice.customer.name)].some((w) => cp.has(w));
      const refHit = `${tx.reference} ${tx.description}`.includes(invoice.ref);
      const before = invoice.issueDate <= tx.date;
      const confidence = Math.min(
        99,
        (sameAmount ? 60 : 0) +
          (nameHit ? 25 : 0) +
          (refHit ? 10 : 0) +
          (before ? 5 : 0) +
          (sameAmount && nameHit ? 6 : 0),
      );
      return {
        invoice,
        total,
        confidence,
        reasons: [
          {
            label: sameAmount
              ? "Same amount"
              : `Amount differs by ${Math.abs(total - tx.amount).toLocaleString("en-US")}`,
            ok: sameAmount,
          },
          { label: nameHit ? "Name matches" : "Different name", ok: nameHit },
          {
            label: before ? "Issued before payment" : "Issued after payment",
            ok: before,
          },
        ],
      };
    })
    .filter((c) => c.confidence >= 30)
    .sort(
      (a, b) =>
        b.confidence - a.confidence ||
        a.invoice.dueDate.localeCompare(b.invoice.dueDate),
    )
    .slice(0, 4);
}

/* ───────────── Overview (S38) ───────────── */

import type { Span } from "./company.ts";
export type { Span };
/** Payables still to pay (captured, waiting approval or approved), split by due within 7 days of `asOf`. */
export function billsOwed(db: Pick<DB, "bills">, asOf = today()) {
  const open = db.bills.filter(
    (b) =>
      b.status === "draft" ||
      b.status === "pending-approval" ||
      b.status === "approved",
  );
  const week = addDays(asOf, 7);
  const thisWeek = open.filter((b) => b.dueDate <= week);
  const sum = (bs: Bill[]) => bs.reduce((s, b) => s + billTotal(b), 0);
  return {
    total: sum(open),
    thisWeek: sum(thisWeek),
    later: sum(open) - sum(thisWeek),
    countThisWeek: thisWeek.length,
    toReview: open.filter((b) => b.status === "draft").length,
  };
}

/** Month-end balance per account for the last n months (sparklines). */
export function balanceSeries(
  db: Pick<DB, "accounts" | "transactions">,
  accountId: string,
  n = 6,
  asOf = today(),
) {
  return lastPeriods(n, asOf).map((p) =>
    accountBalance(db, accountId, p === periodOf(asOf) ? asOf : periodEnd(p)),
  );
}

/** The last locked month, e.g. "2026-11"; undefined when nothing is locked. */
export const closedTo = (db: Pick<DB, "monthCloses">) =>
  db.monthCloses
    .filter((m) => m.status === "locked")
    .map((m) => m.period)
    .sort()
    .at(-1);
export const isLocked = (db: Pick<DB, "monthCloses">, date: string) =>
  db.monthCloses.some(
    (m) => m.period === periodOf(date) && m.status === "locked",
  );

export function financeOverview(db: DB, cur: Span, prev: Span) {
  const to = cur.to > today() ? today() : cur.to;
  const pnl = profitAndLoss(db, cur.from, to);
  const before = profitAndLoss(db, prev.from, prev.to);
  const cash = cashPosition(db);
  const cashPrevMonth = cashPosition(db, periodEnd(lastPeriods(2)[0]!)).total;
  const periods = lastPeriods(6, to);
  const series = monthlySeries(db, periods);
  const byDept = OPERATING.map((d) => ({
    dept: d,
    amount: profitAndLoss(db, cur.from, to, d).income,
  }));
  const ar = receivables(db);
  const overdue = db.invoices.filter(
    (i) => invoiceState(i) === "overdue",
  ).length;
  const ap = billsOwed(db);
  const receiptsDue = db.requisitions.filter((r) => r.status === "paid");
  return {
    cash: {
      ...cash,
      rows: cash.rows.map((r) => ({
        ...r,
        trend: balanceSeries(db, r.account.id),
      })),
      deltaVsLastMonth: cashPrevMonth
        ? (cash.total - cashPrevMonth) / cashPrevMonth
        : 0,
    },
    pnl,
    prev: before,
    series: series.map((s) => ({
      ...s,
      partial: s.period === periodOf(today()),
    })),
    byDept,
    receivables: ar,
    overdue,
    payables: ap,
    receipts: {
      count: receiptsDue.length,
      amount: receiptsDue.reduce(
        (s, r) => s + (r.approvedAmount ?? requisitionTotal(r)),
        0,
      ),
    },
    closedTo: closedTo(db),
  };
}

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
export function billRows(db: Pick<DB, "bills">, view: BillView) {
  const views: BillView[] = [
    "to-review",
    "awaiting",
    "approved",
    "scheduled",
    "paid",
    "all",
  ];
  const counts = Object.fromEntries(
    views.map((v) => [
      v,
      v === "all"
        ? db.bills.length
        : db.bills.filter((b) => billView(b) === v).length,
    ]),
  ) as Record<BillView, number>;
  const rows = db.bills
    .filter((b) => view === "all" || billView(b) === view)
    .sort(
      (a, b) =>
        (view === "paid" || view === "all"
          ? b.billDate.localeCompare(a.billDate)
          : a.dueDate.localeCompare(b.dueDate)) || a.ref.localeCompare(b.ref),
    );
  return { rows, counts };
}
/** Another live bill from the same supplier with the same supplier number or the same total in 45 days, plus that supplier's previous bill. */
export function duplicateCheck(db: Pick<DB, "bills">, bill: Bill) {
  const same = db.bills.filter(
    (b) =>
      b.id !== bill.id &&
      b.status !== "void" &&
      b.supplierName === bill.supplierName,
  );
  const dup = same.find(
    (b) =>
      (bill.supplierRef && b.supplierRef === bill.supplierRef) ||
      (billTotal(b) === billTotal(bill) &&
        Math.abs(daysBetween(b.billDate, bill.billDate)) <= 45 &&
        b.description === bill.description),
  );
  const last = same
    .filter((b) => b.billDate <= bill.billDate)
    .sort((a, b) => b.billDate.localeCompare(a.billDate))[0];
  return { duplicate: dup, last };
}
/** "0219-2026-114380": 4 digits, year, 6 digits. */
export const EBM_PATTERN = /^\d{4}-\d{4}-\d{6}$/;

/* ───────────── Reconciliation (S43) ───────────── */

/**
 * Statement vs books for one account and month. Adjusted bank = statement closing + books lines not yet on the
 * statement (deposits in transit +, unpresented payments −). Difference = adjusted − books; 0 means reconciled.
 */
export function reconWorkspace(
  db: Pick<
    DB,
    "accounts" | "transactions" | "statementLines" | "reconciliations"
  >,
  accountId: string,
  period: string,
) {
  const account = db.accounts.find((a) => a.id === accountId);
  const rec = db.reconciliations.find(
    (r) => r.accountId === accountId && r.period === period,
  );
  const lines = db.statementLines
    .filter((l) => l.accountId === accountId && periodOf(l.date) === period)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  if (!account || !lines.length)
    return { account, rec, lines, empty: true as const };
  const start = periodStart(period);
  const end = lines.at(-1)!.date;
  const books = db.transactions
    .filter(
      (t) =>
        t.accountId === accountId &&
        live(t) &&
        t.date >= start &&
        t.date <= end,
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.ref.localeCompare(b.ref));
  const matchedTx = new Set(
    lines.map((l) => l.matchedTransactionId).filter(Boolean),
  );
  const unmatchedBank = lines.filter((l) => !l.matchedTransactionId);
  const outstanding = books.filter((t) => !matchedTx.has(t.id));
  const closing = rec?.statementClosing ?? 0;
  const outstandingSum = outstanding.reduce((s, t) => s + signed(t), 0);
  const adjusted = closing + outstandingSum;
  const booksBalance = accountBalance(db, accountId, end);
  return {
    account,
    rec,
    lines,
    empty: false as const,
    start,
    end,
    books,
    unmatchedBank,
    outstanding,
    matched: lines.length - unmatchedBank.length,
    closing,
    outstandingSum,
    adjusted,
    booksBalance,
    difference: adjusted - booksBalance,
  };
}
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
const colOf = (d: DepartmentId): PnlColumn =>
  d === "real-estate" || d === "events" || d === "ecommerce" ? d : "shared";
/** Cost of sales: what is bought to resell or to run an event, and landlords' share of rent. */
export const COST_OF_SALES = new Set(["5000", "5100", "5300"]);
export type PnlLine = {
  code: string;
  name: string;
  section: "revenue" | "cost" | "opex";
  values: Record<PnlColumn, number>;
  total: number;
  compare: number;
};

/** P&L by ledger line × department column for [from, to], with the same lines for a comparison span. */
export function pnlByDepartment(
  db: Pick<DB, "transactions" | "ledgerAccounts">,
  cur: Span,
  cmp: Span,
) {
  const zero = (): Record<PnlColumn, number> => ({
    "real-estate": 0,
    events: 0,
    ecommerce: 0,
    shared: 0,
  });
  const acc = new Map<
    string,
    { cur: Record<PnlColumn, number>; cmp: number }
  >();
  for (const t of db.transactions) {
    if (!live(t) || !t.ledgerCode) continue;
    const inCur = t.date >= cur.from && t.date <= cur.to;
    const inCmp = t.date >= cmp.from && t.date <= cmp.to;
    if (!inCur && !inCmp) continue;
    const e = acc.get(t.ledgerCode) ?? { cur: zero(), cmp: 0 };
    if (inCur) e.cur[colOf(t.departmentId)] += signed(t);
    if (inCmp) e.cmp += signed(t);
    acc.set(t.ledgerCode, e);
  }
  const lines: PnlLine[] = [];
  for (const la of db.ledgerAccounts) {
    if (la.type !== "income" && la.type !== "expense") continue;
    const e = acc.get(la.code);
    if (!e) continue;
    const k = la.type === "income" ? 1 : -1;
    const values = Object.fromEntries(
      PNL_COLUMNS.map((c) => [c, e.cur[c] * k]),
    ) as Record<PnlColumn, number>;
    const total = PNL_COLUMNS.reduce((s, c) => s + values[c], 0);
    if (!total && !e.cmp) continue;
    lines.push({
      code: la.code,
      name: la.name,
      section:
        la.type === "income"
          ? "revenue"
          : COST_OF_SALES.has(la.code)
            ? "cost"
            : "opex",
      values,
      total,
      compare: e.cmp * k,
    });
  }
  const totalOf = (sec: PnlLine["section"]) => {
    const ls = lines.filter((l) => l.section === sec);
    return {
      values: Object.fromEntries(
        PNL_COLUMNS.map((c) => [c, ls.reduce((s, l) => s + l.values[c], 0)]),
      ) as Record<PnlColumn, number>,
      total: ls.reduce((s, l) => s + l.total, 0),
      compare: ls.reduce((s, l) => s + l.compare, 0),
    };
  };
  const revenue = totalOf("revenue");
  const cost = totalOf("cost");
  const opex = totalOf("opex");
  const combine = (f: (r: number, c: number, o: number) => number) => ({
    values: Object.fromEntries(
      PNL_COLUMNS.map((c) => [
        c,
        f(revenue.values[c], cost.values[c], opex.values[c]),
      ]),
    ) as Record<PnlColumn, number>,
    total: f(revenue.total, cost.total, opex.total),
    compare: f(revenue.compare, cost.compare, opex.compare),
  });
  return {
    lines,
    revenue,
    cost,
    opex,
    gross: combine((r, c) => r - c),
    costs: combine((_, c, o) => c + o),
    net: combine((r, c, o) => r - c - o),
  };
}
/** Transactions behind one P&L cell (line × column, or every column when col is "total"). */
export function pnlDrill(
  db: Pick<DB, "transactions">,
  code: string,
  col: PnlColumn | "total",
  span: Span,
) {
  return db.transactions
    .filter(
      (t) =>
        live(t) &&
        t.ledgerCode === code &&
        t.date >= span.from &&
        t.date <= span.to &&
        (col === "total" || colOf(t.departmentId) === col),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.ref.localeCompare(a.ref));
}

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
/** Manual tasks a person ticks; the rest are checked from the data. */
export const MANUAL_CLOSE_TASKS = [
  { id: "petty-cash", section: "Cash & bank", title: "Count petty cash" },
  { id: "accruals", section: "Adjustments", title: "Accruals & prepayments" },
  {
    id: "inventory",
    section: "Adjustments",
    title: "Inventory count & valuation",
  },
  {
    id: "vat-paye",
    section: "Tax & review",
    title: "Prepare VAT & PAYE figures",
  },
  { id: "review-pnl", section: "Tax & review", title: "Review P&L" },
] as const;

export function closeView(db: DB, period: string) {
  const mc: MonthClose | undefined = db.monthCloses.find(
    (m) => m.period === period,
  );
  const locked = mc?.status === "locked";
  const end = periodEnd(period);
  const tasks: CloseTaskView[] = [];
  const bankAccounts = db.accounts.filter((a) => a.kind !== "cash");
  const recs = bankAccounts.map((a) => ({
    a,
    r: db.reconciliations.find(
      (r) => r.accountId === a.id && r.period === period,
    ),
    lines: db.statementLines.filter(
      (l) => l.accountId === a.id && periodOf(l.date) === period,
    ),
  }));
  const recDone = recs.filter((x) => x.r?.status === "reconciled").length;
  tasks.push({
    id: "reconcile",
    section: "Cash & bank",
    title: `Reconcile bank & MoMo accounts (${locked ? recs.length : recDone} of ${recs.length})`,
    status:
      locked || recDone === recs.length
        ? "done"
        : recDone || recs.some((x) => x.lines.length)
          ? "in-progress"
          : "not-started",
    auto: true,
    children: recs.map((x) => ({
      label: `${x.a.name} ${x.a.numberMasked}`,
      ok: locked || x.r?.status === "reconciled",
      detail:
        x.r?.status === "reconciled" || locked
          ? "difference 0"
          : x.lines.length
            ? `${x.lines.filter((l) => !l.matchedTransactionId).length} unmatched lines`
            : "no statement yet",
      href: `/finance/reconciliation/${x.a.slug}/${period}`,
    })),
    href: `/finance/reconciliation`,
  });
  const drafts = db.bills.filter(
    (b) => b.status === "draft" && b.billDate <= end,
  );
  tasks.push({
    id: "bills",
    section: "Operations",
    title: `Supplier bills entered for ${monthOfPeriod(period)}`,
    status: locked || !drafts.length ? "done" : "in-progress",
    detail: drafts.length ? `${drafts.length} to review` : undefined,
    auto: true,
    href: "/finance/bills?status=to-review",
  });
  const uncategorised = db.transactions.filter(
    (t) =>
      live(t) &&
      needsCategory(t) &&
      t.date <= end &&
      t.date >= periodStart(period),
  );
  tasks.push({
    id: "categorise",
    section: "Operations",
    title: "Bank & MoMo lines categorised and matched",
    status: locked || !uncategorised.length ? "done" : "in-progress",
    detail: uncategorised.length
      ? `${uncategorised.length} need a category`
      : undefined,
    auto: true,
    href: "/finance/transactions?view=needs-category",
  });
  const receiptsDue = db.requisitions.filter(
    (r) =>
      r.status === "paid" && r.payment && r.payment.paidAt.slice(0, 10) <= end,
  );
  tasks.push({
    id: "receipts",
    section: "Operations",
    title: "Receipts for paid requisitions",
    status: locked || !receiptsDue.length ? "done" : "blocked",
    detail: receiptsDue.length ? `${receiptsDue.length} open` : undefined,
    refs: receiptsDue.map((r) => r.ref),
    auto: true,
    href: "/requisitions?scope=all",
  });
  // shortcut: no fixed-asset register or journal model yet — equipment is expensed to 5950, so
  // there is nothing to depreciate. Add assets (cost, life, start) + a straight-line journal when
  // capitalisation is needed; this task then turns into "Post depreciation · n assets".
  const fixedAssets = db.ledgerAccounts.filter((l) => l.type === "asset" && /^1[5-8]\d\d$/.test(l.code));
  tasks.push({
    id: "depreciation",
    section: "Adjustments",
    title: "Depreciation",
    status: locked || !fixedAssets.length ? "done" : "not-started",
    detail: fixedAssets.length
      ? `${fixedAssets.length} fixed-asset accounts to depreciate`
      : "No fixed assets on the books · equipment is expensed (5950)",
    auto: true,
  });
  for (const m of MANUAL_CLOSE_TASKS) {
    const entry = mc?.checklist.find((c) => c.id === m.id);
    tasks.push({
      id: m.id,
      section: m.section,
      title: m.title,
      status: locked || entry?.doneAt ? "done" : "not-started",
      auto: false,
      // A count stores its result ("short 2,000 posted") in the label.
      detail: entry?.doneAt && entry.label !== m.id ? entry.label : undefined,
      ownerId: entry?.doneById,
      doneAt: entry?.doneAt,
    });
  }
  const count = (s: CloseStatus) => tasks.filter((t) => t.status === s).length;
  const counts = {
    done: count("done"),
    "in-progress": count("in-progress"),
    blocked: count("blocked"),
    "not-started": count("not-started"),
  };
  const open = tasks.length - counts.done;
  return {
    period,
    mc,
    status: mc?.status ?? "open",
    locked,
    tasks,
    counts,
    open,
    pnl: profitAndLoss(db, periodStart(period), end > today() ? today() : end),
  };
}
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
export const ACCOUNT_KIND_LABEL: Record<Account["kind"], string> = {
  bank: "Bank account",
  momo: "Mobile money wallet",
  cash: "Cash box",
};
