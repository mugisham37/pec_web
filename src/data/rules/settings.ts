/** Pure settings rules shared by the demo and server implementations. No demo store. */
import type { DepartmentId } from "../../domain/index.ts";
import { type PayeBand } from "../../domain/payroll.ts";
import { lastRefNumber, type NumberFormat } from "../../domain/settings.ts";
import { today } from "../clock.ts";
import type { DB } from "../schema.ts";
import type { CompanyProfileInput, NumberFormatInput } from "../demo/settings.ts";

/** Field rules shared by the form and the API (S57 §7 wording). */
export function companyErrors(
  v: Partial<CompanyProfileInput>,
): Partial<Record<keyof CompanyProfileInput, string>> {
  const e: Partial<Record<keyof CompanyProfileInput, string>> = {};
  if (!v.legalName?.trim())
    e.legalName = "Enter the legal name as registered with RDB";
  if (!/^\d{9}$/.test((v.tin ?? "").replace(/\s/g, "")))
    e.tin = "TIN must be 9 digits";
  if (!v.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))
    e.email = "Enter an email like finance@pec.rw";
  if (!/^\+250 ?7\d{2} ?\d{3} ?\d{3}$/.test(v.phone ?? ""))
    e.phone = "Phone must be +250 7XX XXX XXX";
  if (!v.address?.trim()) e.address = "Enter the street address";
  if (v.logo && v.logo.length > 1.4 * 1024 * 1024)
    e.logo = "Logo must be under 1 MB";
  return e;
}

/* ------------------------------------------------------------------ departments (S57-a) */

/** Open records that block archiving a department. */
export function departmentUsage(
  db: Pick<DB, "users" | "requisitions" | "budgets">,
  id: DepartmentId,
) {
  const people = db.users.filter(
    (u) =>
      (u.department ??
        (u.role === "finance-manager" || u.role === "accountant"
          ? "finance"
          : u.role === "system-admin"
            ? "admin"
            : undefined)) === id && u.status !== "suspended",
  ).length;
  const openRequests = db.requisitions.filter(
    (r) =>
      r.departmentId === id &&
      !["reconciled", "rejected", "cancelled"].includes(r.status),
  ).length;
  return { people, openRequests };
}

/* ------------------------------------------------------------------ numbering (S57-b) */

/** Records each number format counts, so "next" can't go below what's already used. */
export const NUMBERED: Record<
  NumberFormat["docType"],
  (db: DB) => readonly { ref: string }[]
> = {
  requisition: (d) => d.requisitions,
  bill: (d) => d.bills,
  invoice: (d) => d.invoices,
  "rent-invoice": (d) => d.rentInvoices,
  "rent-payment": (d) => d.rentPayments,
  transaction: (d) => d.transactions,
  "purchase-order": (d) => d.purchaseOrders,
  order: (d) => d.orders,
  return: (d) => d.returns,
  contract: (d) => d.contracts,
  payout: (d) => d.payouts,
  ticket: (d) => d.ticketSales,
  lease: (d) => d.leases,
  sale: (d) => d.deals,
  commission: (d) => d.commissions,
  "stock-adjustment": (d) => d.stockAdjustments,
};

export const YEAR = () => today().slice(0, 4);

/** Last number used and the next one that will be issued, per format. */
export function numberingState(db: DB, f: NumberFormat) {
  // The server sends `last`; the demo derives it from the records.
  const last = (f as { last?: number }).last ?? lastRefNumber(NUMBERED[f.docType](db), f, YEAR());
  return { last, next: Math.max(last + 1, f.next ?? 1) };
}

export function numberFormatErrors(
  db: DB,
  id: string,
  v: NumberFormatInput,
): Partial<Record<keyof NumberFormatInput, string>> {
  const e: Partial<Record<keyof NumberFormatInput, string>> = {};
  const f = db.numberFormats.find((x) => x.id === id);
  if (!/^[A-Z]{2,4}$/.test(v.prefix))
    e.prefix = "Prefix must be 2–4 capital letters";
  else {
    const clash = db.numberFormats.find(
      (x) => x.id !== id && x.prefix === v.prefix && x.prefix !== f?.prefix,
    );
    if (clash) e.prefix = `Prefix already used by ${clash.label}`;
  }
  if (!Number.isInteger(v.pad) || v.pad < 1 || v.pad > 8)
    e.pad = "Digits must be 1 to 8";
  if (f && !e.prefix) {
    const last = Math.max(lastRefNumber(NUMBERED[f.docType](db), { ...f, ...v }, YEAR()), (f as { last?: number }).last ?? 0);
    if (!Number.isInteger(v.next) || v.next < 1)
      e.next = "Next number must be 1 or more";
    else if (v.next <= last)
      e.next = `Already used up to ${last}. Next must be ${last + 1} or more`;
  }
  return e;
}

/** PAYE bands: start at 0, contiguous, only the last open, rates 0–100%. */
export function bandsError(bands: readonly PayeBand[]): string | undefined {
  if (!bands.length) return "Add at least one band";
  let floor = 0;
  for (const [i, b] of bands.entries()) {
    if (b.rate < 0 || b.rate > 1)
      return `Band ${i + 1}: rate must be between 0% and 100%`;
    if (b.upTo === null && i < bands.length - 1)
      return "Only the last band can be open-ended";
    if (b.upTo !== null && b.upTo <= floor)
      return `Band ${i + 1} must end above ${floor.toLocaleString("en-US")}`;
    floor = b.upTo ?? floor;
  }
  return bands.at(-1)!.upTo === null
    ? undefined
    : "The last band must be open-ended";
}
