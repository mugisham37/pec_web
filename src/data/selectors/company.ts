import type { OperatingDepartment } from "../../domain/index.ts";

export type Span = { from: string; to: string };

export type UnitResult = {
  department: OperatingDepartment;
  revenue: number;
  expenses: number;
  profit: number;
  margin: number;
  marginDelta?: number;
  footnote: { text: string; alert?: { text: string; href: string } };
};

export type ReqGroup = {
  id: "pending" | "approved" | "paid" | "rejected";
  label: string;
  count: number;
  amount: number;
};

export type CompanyAlert = {
  id: string;
  tone: "danger" | "warning" | "info";
  title: string;
  href: string;
};

const TAX_NAME: Record<string, string> = { vat: "VAT", paye: "PAYE", rssb: "RSSB", wht: "Withholding tax", cit: "Corporate income tax", "cit-prepayment": "CIT prepayment" };
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "VAT – December", "CIT prepayment – Q4 2026", "Corporate income tax – 2026". */
export function taxLabel(t: { type: string; period: string }): string {
  const p = /^\d{4}-\d{2}$/.test(t.period) ? MONTH[Number(t.period.slice(5)) - 1] : t.period.replace(/^(\d{4})-(Q\d)$/, "$2 $1");
  return `${TAX_NAME[t.type] ?? t.type.toUpperCase()} – ${p}`;
}
/** Where a tax return lives: VAT has its own worksheet, the rest are designed next. */
export const taxHref = (t: { type: string; period: string }) => (t.type === "vat" ? `/taxes/vat/${t.period}` : "/taxes");
