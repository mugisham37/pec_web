/**
 * S61 PAYE & RSSB and WHT return views, computed from payroll lines and the tax rates in force
 * (domain/payroll.ts). Never from the image's numbers. Pure.
 */
import {
  lineGross,
  payrollLine,
  ratesAt,
  latePenaltyEstimate,
  type PayrollCalc,
} from "../../domain/payroll.ts";
import type { Approval, Bill, TaxReturn } from "../../domain/index.ts";
import { departments } from "../../lib/tones.ts";
import { periodOf, today } from "../clock.ts";
import { SERVICE_SUPPLIER_TIN } from "../seed/finance.ts";
import { LEDGER } from "../seed/ledger.ts";
import type { DB } from "../schema.ts";

type PayeDb = Pick<
  DB,
  | "payrollLines"
  | "taxRates"
  | "users"
  | "transactions"
  | "taxReturns"
  | "approvals"
>;

export type PayeRow = PayrollCalc & {
  id: string;
  userId: string;
  name: string;
  departmentId: string;
  rssbNumber?: string;
};
export type PayeGroup = {
  departmentId: string;
  label: string;
  rows: PayeRow[];
};

const DEPT_ORDER = ["real-estate", "events", "ecommerce", "finance", "admin"];
export const deptLabel = (id: string) =>
  departments[id as keyof typeof departments]?.label ?? id;

/** Rows by department, in payroll order. */
export function groupPayeRows(rows: PayeRow[]): PayeGroup[] {
  return [...new Set(rows.map((r) => r.departmentId))]
    .sort((a, b) => DEPT_ORDER.indexOf(a) - DEPT_ORDER.indexOf(b))
    .map((d) => ({
      departmentId: d,
      label: d === "admin" ? "Administration" : deptLabel(d),
      rows: rows.filter((r) => r.departmentId === d),
    }));
}

/** Employees of one month with every deduction, grouped by department (Finance and Administration separate). */
export function payeLines(
  db: Pick<DB, "payrollLines" | "taxRates" | "users">,
  period: string,
) {
  const rates = ratesAt(db.taxRates, `${period}-01`);
  const rows: PayeRow[] = db.payrollLines
    .filter((l) => l.period === period)
    .map((l) => ({
      ...payrollLine(lineGross(l), rates),
      id: l.id,
      userId: l.userId,
      name: db.users.find((u) => u.id === l.userId)?.name ?? "Former employee",
      departmentId: l.departmentId,
      rssbNumber: l.rssbNumber,
    }))
    .sort((a, b) => b.gross - a.gross || a.name.localeCompare(b.name));
  const groups = groupPayeRows(rows);
  const totals = rows.reduce(
    (t, r) => {
      for (const k of Object.keys(t) as (keyof PayrollCalc)[]) t[k] += r[k];
      return t;
    },
    {
      gross: 0,
      paye: 0,
      pensionEE: 0,
      pensionER: 0,
      maternityEE: 0,
      maternityER: 0,
      hazardsER: 0,
      cbhi: 0,
      rssbEmployee: 0,
      rssbTotal: 0,
      net: 0,
    } as PayrollCalc,
  );
  return { rates, rows, groups, totals };
}

/** Salaries posted to the ledger for the month and the PAYE/RSSB withheld, vs the payroll lines. */
export function payrollBooks(
  db: Pick<DB, "transactions">,
  period: string,
  totals: Pick<PayrollCalc, "gross" | "paye" | "rssbEmployee">,
) {
  const live = db.transactions.filter(
    (t) => t.status !== "void" && periodOf(t.date) === period,
  );
  const salaries = live
    .filter(
      (t) =>
        t.ledgerCode === LEDGER.salaries &&
        t.source?.type === "payroll" &&
        t.source.id === period,
    )
    .reduce((s, t) => s + t.amount, 0);
  const withheld = live
    .filter(
      (t) =>
        t.ledgerCode === LEDGER.paye &&
        t.direction === "in" &&
        t.counterparty === "Staff payroll",
    )
    .reduce((s, t) => s + t.amount, 0);
  const posted = salaries > 0;
  return {
    posted,
    salaries,
    withheld,
    matches:
      posted &&
      salaries === totals.gross &&
      withheld === totals.paye + totals.rssbEmployee,
  };
}

export type TaxApprovalState = "none" | "pending" | "approved" | "rejected";
/** Approval chain for a tax payment (subject = the PAYE return). Latest round only. */
export function taxApproval(
  db: Pick<DB, "approvals">,
  subjectId: string,
): { state: TaxApprovalState; steps: Approval[] } {
  const all = db.approvals.filter(
    (a) => a.subject.type === "tax-return" && a.subject.id === subjectId,
  );
  if (!all.length) return { state: "none", steps: [] };
  const latest = all.reduce((m, a) => (a.createdAt > m ? a.createdAt : m), "");
  const steps = all
    .filter((a) => a.createdAt === latest)
    .sort((a, b) => a.step - b.step);
  if (
    steps.some(
      (a) => a.decision === "rejected" || a.decision === "changes-requested",
    )
  )
    return { state: "rejected", steps };
  if (steps.every((a) => a.decision === "approved"))
    return { state: "approved", steps };
  return { state: "pending", steps };
}

/** Everything the PAYE & RSSB page shows, plus the amount Pay pays (penalty excluded). */
export function payeReturnView(db: PayeDb, period: string, asOf = today()) {
  const { rates, rows, groups, totals } = payeLines(db, period);
  const paye = db.taxReturns.find(
    (r) => r.type === "paye" && r.period === period,
  );
  const rssb = db.taxReturns.find(
    (r) => r.type === "rssb" && r.period === period,
  );
  const payeAmount = paye?.filedAmount ?? totals.paye;
  const rssbAmount = rssb?.filedAmount ?? totals.rssbTotal;
  const amount = payeAmount + rssbAmount;
  const due = paye?.dueDate ?? `${period}-15`;
  const open = paye?.status !== "paid";
  const status: TaxReturn["status"] =
    paye?.status === "paid" && rssb?.status === "paid"
      ? "paid"
      : paye?.status === "draft" || rssb?.status === "draft"
        ? "draft"
        : "filed";
  return {
    period,
    rates,
    rows,
    groups,
    totals,
    paye,
    rssb,
    status,
    payeAmount,
    rssbAmount,
    amount,
    dueDate: due,
    lateDays:
      open && due < asOf
        ? Math.round((Date.parse(asOf) - Date.parse(due)) / 86_400_000)
        : 0,
    penaltyEstimate: open ? latePenaltyEstimate(amount, due, asOf, rates) : 0,
    missingRssb: rows.filter((r) => !r.rssbNumber),
    books: payrollBooks(db, period, totals),
    approval: paye
      ? taxApproval(db, paye.id)
      : { state: "none" as const, steps: [] },
  };
}

export type WhtLine = {
  id: string;
  billRef: string;
  supplier: string;
  tin?: string;
  invoiceRef?: string;
  gross: number;
  rate: number;
  withheld: number;
  paidAt: string;
  certificateId?: string;
};
/** Supplier payments of the month with tax withheld (15%), grouped by rate. */
export function whtLines(
  db: Pick<DB, "bills" | "suppliers" | "documents">,
  period: string,
): WhtLine[] {
  return db.bills
    .filter(
      (b): b is Bill & { paidAt: string } =>
        !!b.paidAt && b.withholding > 0 && periodOf(b.paidAt) === period,
    )
    .map((b) => ({
      id: b.id,
      billRef: b.ref,
      supplier: b.supplierName,
      tin: (b.supplierId
        ? db.suppliers.find((s) => s.id === b.supplierId)
        : db.suppliers.find((s) => s.name === b.supplierName)
      )?.tin ?? SERVICE_SUPPLIER_TIN[b.supplierName],
      invoiceRef: b.supplierRef,
      gross: b.net,
      rate: b.net ? Math.round((b.withholding / b.net) * 100) / 100 : 0,
      withheld: b.withholding,
      paidAt: b.paidAt,
      certificateId: db.documents.find(
        (d) =>
          d.link?.type === "bill" &&
          d.link.id === b.id &&
          d.name.startsWith("WHT certificate"),
      )?.id,
    }))
    .sort((a, b) => a.paidAt.localeCompare(b.paidAt));
}
