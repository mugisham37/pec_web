/**
 * S61 PAYE & RSSB and WHT return views, computed from payroll lines and the tax rates in force
 * (domain/payroll.ts). Never from the image's numbers. Pure.
 */
import {
  lineGross,
  payrollLine,
  ratesAt,
  type PayrollCalc
} from "../../domain/payroll.ts";
import { departments } from "../../lib/tones.ts";
import type { DB } from "../schema.ts";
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

export type TaxApprovalState = "none" | "pending" | "approved" | "rejected";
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
