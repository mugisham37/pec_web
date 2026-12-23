import type { Contract,TaxReturn } from "../../domain/index.ts";
import { addDays,daysBetween,today } from "../clock.ts";
import type { DB } from "../schema.ts";
import { vatReturn,whtForPeriod } from "./finance.ts";
import { payeLines } from "./payroll-tax.ts";

/** Amount of a tax return: the filed amount once filed, otherwise computed from records. */
export function taxReturnAmount(db: Pick<DB, "orders" | "ticketSales" | "invoices" | "bills" | "returns"> & Partial<Pick<DB, "payrollLines" | "taxRates" | "users">>, r: TaxReturn): number | undefined {
  if (r.filedAmount !== undefined) return r.filedAmount;
  if (r.type === "vat") return vatReturn(db, r.period).payable;
  if (r.type === "wht") return whtForPeriod(db, r.period);
  // Q3: PAYE and RSSB come from the payroll lines (S61), when the month has any.
  if ((r.type === "paye" || r.type === "rssb") && db.payrollLines?.some((l) => l.period === r.period) && db.taxRates?.length) {
    const t = payeLines({ payrollLines: db.payrollLines, taxRates: db.taxRates, users: db.users ?? [] }, r.period).totals;
    return r.type === "paye" ? t.paye : t.rssbTotal;
  }
  return undefined;
}

/** Page of a return: VAT/PAYE (+RSSB)/WHT have their own; the rest open the register. */
export function taxReturnHref(r: Pick<TaxReturn, "type" | "period">): string {
  if (r.type === "vat") return `/taxes/vat/${r.period}`;
  if (r.type === "paye" || r.type === "rssb") return `/taxes/paye/${r.period}`;
  if (r.type === "wht") return `/taxes/wht/${r.period}`;
  return `/taxes?type=cit`;
}

export type TaxState = "paid" | "filed" | "overdue" | "due-soon" | "upcoming";
export function taxState(r: TaxReturn, asOf = today()): TaxState {
  if (r.status === "paid") return "paid";
  if (r.dueDate < asOf) return "overdue";
  if (r.status === "filed") return "filed";
  return daysBetween(asOf, r.dueDate) <= 14 ? "due-soon" : "upcoming";
}

/** Design: a contract is "Expiring" in its last 90 days. */
export const CONTRACT_EXPIRING_DAYS = 90;
export type ContractState = "draft" | "pending-approval" | "active" | "expiring" | "expired" | "terminated";
export function contractState(c: Contract, asOf = today()): ContractState {
  if (c.status !== "active") return c.status;
  if (c.end && c.end < asOf) return "expired";
  if (c.end && c.end <= addDays(asOf, CONTRACT_EXPIRING_DAYS)) return "expiring";
  return "active";
}

// ── P7: taxes hub, VAT worksheet, contracts register ─────────────────────────

export const TAX_LABEL: Record<TaxReturn["type"], string> = { vat: "VAT", paye: "PAYE", wht: "Withholding 15%", rssb: "RSSB", "cit-prepayment": "CIT prepayment", cit: "Corporate income tax" };
/** Register tab each tax type belongs to. */
export const TAX_GROUP: Record<TaxReturn["type"], "vat" | "paye" | "wht" | "cit"> = { vat: "vat", paye: "paye", rssb: "paye", wht: "wht", "cit-prepayment": "cit", cit: "cit" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "2026-12" → "Dec 2026", "2026-Q4" → "Q4 2026", "2026" → "FY 2026". */
export function taxPeriodLabel(p: string): string {
  if (/^\d{4}-\d{2}$/.test(p)) return `${MONTHS[Number(p.slice(5)) - 1]} ${p.slice(0, 4)}`;
  if (p.includes("-Q")) return `${p.slice(5)} ${p.slice(0, 4)}`;
  return `FY ${p}`;
}

export type TaxRow = { taxReturn: TaxReturn; state: TaxState; amount: number | undefined; estimate: boolean; label: string; period: string };

/** KPI strip of the taxes hub for a calendar year. */
export function taxKpis(rows: TaxRow[], year: number, asOf = today()) {
  const horizon = addDays(asOf, 30);
  const due = rows.filter((r) => r.taxReturn.status !== "paid" && r.taxReturn.dueDate <= horizon);
  const paid = rows.filter((r) => r.taxReturn.paidAt?.startsWith(String(year)));
  return {
    dueSoon: { amount: due.reduce((s, r) => s + (r.amount ?? 0), 0), count: due.length },
    paidYtd: paid.reduce((s, r) => s + (r.amount ?? 0), 0),
    late: rows.filter((r) => r.state === "overdue").length,
  };
}

export type VatDoc = { id: string; ref: string; label: string; base: number; vat: number; href?: string; ebm?: boolean };
export type VatLine = { id: string; label: string; base: number; vat: number; rate: "18%" | "Exempt"; docs: VatDoc[]; noun: string };


// Contracts ------------------------------------------------------------------

export const CONTRACT_TYPE_LABEL: Record<Contract["category"], string> = { lease: "Lease", "landlord-management": "Landlord agreement", supplier: "Supplier", "event-venue": "Venue", employment: "Employment", service: "Service", sponsorship: "Sponsorship" };
/** Register tabs; services sit with suppliers. */
export const CONTRACT_TAB: Record<Contract["category"], "leases" | "landlords" | "suppliers" | "venues" | "sponsorships" | "other"> = { lease: "leases", "landlord-management": "landlords", supplier: "suppliers", service: "suppliers", "event-venue": "venues", sponsorship: "sponsorships", employment: "other" };

/** Whole months between start and end (inclusive end), at least 1. */
export function contractMonths(c: Pick<Contract, "start" | "end">): number | undefined {
  if (!c.end) return undefined;
  const [y1, m1, d1] = c.start.split("-").map(Number);
  const [y2, m2, d2] = c.end.split("-").map(Number);
  return Math.max(1, (y2 - y1) * 12 + (m2 - m1) + (d2 >= d1 - 1 ? 1 : 0));
}

export type ContractPayment = { id: string; ref: string; label: string; date: string; amount: number; status: "paid" | "in-review" | "upcoming" | "overdue"; href?: string };

/** Register KPIs (archived contracts excluded by the caller). */
export function contractKpis(states: ContractState[]) {
  return {
    active: states.filter((s) => s === "active" || s === "expiring").length,
    expiring: states.filter((s) => s === "expiring").length,
    awaiting: states.filter((s) => s === "draft" || s === "pending-approval").length,
    expired: states.filter((s) => s === "expired").length,
  };
}
