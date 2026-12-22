import type { Contract, TaxReturn } from "../../domain/index.ts";
import { addDays, daysBetween, periodOf, today } from "../clock.ts";
import { inclusiveTotals, invoiceTotals, netFromGross, orderTotal, orderVat } from "../../domain/rules.ts";
import type { DB } from "../schema.ts";
import { vatReturn, whtForPeriod } from "./finance.ts";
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

type TaxAmountDb = Parameters<typeof taxReturnAmount>[0] & Pick<DB, "taxReturns">;
/** Amount to show: computed or filed; otherwise the last filed return of the same type as an estimate. */
export function taxEstimate(db: TaxAmountDb, r: TaxReturn): { amount: number | undefined; estimate: boolean } {
  const exact = taxReturnAmount(db, r);
  if (exact !== undefined) return { amount: exact, estimate: r.status === "draft" };
  const prev = db.taxReturns.filter((x) => x.type === r.type && x.filedAmount !== undefined && x.dueDate < r.dueDate).sort((a, b) => b.dueDate.localeCompare(a.dueDate))[0];
  return { amount: prev?.filedAmount, estimate: true };
}

export type TaxRow = { taxReturn: TaxReturn; state: TaxState; amount: number | undefined; estimate: boolean; label: string; period: string };
export function taxRows(db: TaxAmountDb, asOf = today()): TaxRow[] {
  return db.taxReturns
    .map((r) => ({ taxReturn: r, state: taxState(r, asOf), ...taxEstimate(db, r), label: TAX_LABEL[r.type], period: taxPeriodLabel(r.period) }))
    .sort((a, b) => b.taxReturn.dueDate.localeCompare(a.taxReturn.dueDate) || a.taxReturn.ref.localeCompare(b.taxReturn.ref));
}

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
type VatDb = Pick<DB, "orders" | "ticketSales" | "invoices" | "bills" | "returns" | "rentPayments" | "ledgerAccounts" | "events" | "receipts" | "requisitions">;
const INVOICE_LINE: Record<string, string> = { "real-estate": "Commercial rent & service charge", events: "Sponsorship & event services", ecommerce: "Wholesale invoices", finance: "Other invoiced services", admin: "Other invoiced services" };

/**
 * S49 worksheet: output lines (invoices by department, tickets, shop orders, refunds, exempt rent),
 * input lines (bills by ledger account) and receipts without EBM that can't be claimed.
 * Totals match `vatReturn` exactly (tested).
 */
export function vatWorksheet(db: VatDb, period: string) {
  const inP = (d: string | undefined) => !!d && periodOf(d.slice(0, 10)) === period;
  const out = new Map<string, VatLine>();
  const line = (m: Map<string, VatLine>, id: string, label: string, noun: string, rate: VatLine["rate"] = "18%") => {
    if (!m.has(id)) m.set(id, { id, label, base: 0, vat: 0, rate, docs: [], noun });
    return m.get(id)!;
  };
  const add = (l: VatLine, d: VatDoc) => ((l.base += d.base), (l.vat += d.vat), l.docs.push(d));
  for (const inv of db.invoices) {
    if ((inv.status !== "issued" && inv.status !== "paid") || !inP(inv.issueDate)) continue;
    const t = invoiceTotals(inv.lines);
    add(line(out, `inv-${INVOICE_LINE[inv.departmentId] === INVOICE_LINE.finance ? "other" : inv.departmentId}`, INVOICE_LINE[inv.departmentId], "invoice"), { id: inv.id, ref: inv.ref, label: inv.customer.name, base: t.subtotal, vat: t.vat, href: `/finance/invoices/${inv.ref}`, ebm: !!inv.ebmNumber });
  }
  const tickets = line(out, "tickets", "Ticket sales", "event");
  const byEvent = new Map<string, VatDoc>();
  for (const s of db.ticketSales) {
    if (s.status !== "paid" || !inP(s.soldAt)) continue;
    const t = inclusiveTotals([{ quantity: s.qty, unitPrice: s.total / s.qty, vat: "standard" }]);
    const ev = db.events.find((e) => e.id === s.eventId);
    const d = byEvent.get(s.eventId) ?? { id: s.eventId, ref: ev?.name ?? s.eventId, label: "", base: 0, vat: 0, href: ev ? `/events/${ev.slug}/sales` : undefined };
    d.base += t.net;
    d.vat += t.vat;
    byEvent.set(s.eventId, d);
    tickets.base += t.net;
    tickets.vat += t.vat;
  }
  tickets.docs = [...byEvent.values()];
  const shop = line(out, "orders", "Product sales (e-commerce)", "order");
  for (const o of db.orders) {
    if (!inP(o.paidAt)) continue;
    const vat = orderVat(o);
    add(shop, { id: o.id, ref: o.ref, label: "", base: orderTotal(o) - vat, vat, href: `/ecommerce/orders/${o.ref}` });
  }
  const refunds = line(out, "refunds", "Refunds (credit notes)", "refund");
  for (const r of db.returns) {
    if (!inP(r.refundedAt)) continue;
    const t = netFromGross(r.refundAmount);
    add(refunds, { id: r.id, ref: r.ref, label: "Customer refund", base: -t.net, vat: -t.vat, href: `/ecommerce/returns/${r.ref}` });
  }
  const rent = line(out, "residential-rent", "Residential rent", "payment", "Exempt");
  for (const p of db.rentPayments) if (inP(p.paidAt)) add(rent, { id: p.id, ref: p.ref, label: "Rent payment", base: p.amount, vat: 0, href: `/real-estate/rent/payments/${p.ref}` });

  const inp = new Map<string, VatLine>();
  for (const b of db.bills) {
    if (b.status === "draft" || b.status === "void" || !inP(b.billDate)) continue;
    const name = db.ledgerAccounts.find((a) => a.code === b.ledgerCode)?.name ?? b.ledgerCode;
    add(line(inp, `bill-${b.ledgerCode}`, name, "bill", b.vat ? "18%" : "Exempt"), { id: b.id, ref: b.ref, label: b.supplierName, base: b.net, vat: b.vat, href: `/finance/bills?bill=${b.id}`, ebm: !!b.ebmNumber });
  }
  // Paid-out requisition receipts without an EBM number: VAT inside them can't be claimed.
  const excluded: VatDoc[] = db.receipts
    .filter((r) => !r.ebmNumber && r.status !== "rejected" && inP(r.date))
    .map((r) => {
      const req = db.requisitions.find((q) => q.id === r.requisitionId);
      return { id: r.id, ref: req?.ref ?? r.id, label: r.vendor, base: netFromGross(r.amount).net, vat: netFromGross(r.amount).vat, href: req ? `/requisitions/${req.ref}/reconcile` : undefined };
    });
  const output = [...out.values()].filter((l) => l.docs.length);
  const input = [...inp.values()].sort((a, b) => a.id.localeCompare(b.id));
  const sum = (ls: VatLine[], k: "base" | "vat") => ls.reduce((s, l) => s + l[k], 0);
  const outVat = sum(output, "vat");
  const inVat = sum(input, "vat");
  return {
    output, input, excluded,
    totals: { outputBase: sum(output, "base"), output: outVat, inputBase: sum(input, "base"), input: inVat, excludedVat: excluded.reduce((s, d) => s + d.vat, 0), payable: outVat - inVat },
  };
}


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
/** Monthly value when the contract runs on a monthly price; undefined for commission-only. */
export function contractMonthly(c: Pick<Contract, "start" | "end" | "value">): number | undefined {
  const m = contractMonths(c);
  return m && c.value ? Math.round(c.value / m) : undefined;
}

export type ContractPayment = { id: string; ref: string; label: string; date: string; amount: number; status: "paid" | "in-review" | "upcoming" | "overdue"; href?: string };
/** Money that moved under a contract: rent for leases, payouts for landlords, bills for suppliers and venues. */
export function contractPayments(db: Pick<DB, "rentPayments" | "rentInvoices" | "payouts" | "bills">, c: Contract, asOf = today()): ContractPayment[] {
  const link = c.parties.find((p) => p.link)?.link;
  const party = c.parties[c.parties.length - 1].name;
  if (link?.type === "lease") {
    const paid = db.rentPayments.filter((p) => p.leaseId === link.id).map((p): ContractPayment => ({ id: p.id, ref: p.ref, label: `Rent ${p.paidAt.slice(0, 7)}`, date: p.paidAt.slice(0, 10), amount: p.amount, status: "paid", href: `/real-estate/rent/payments/${p.ref}` }));
    const open = db.rentInvoices.filter((i) => i.leaseId === link.id && !db.rentPayments.some((p) => p.rentInvoiceId === i.id)).map((i): ContractPayment => ({ id: i.id, ref: i.ref, label: `Rent ${i.period}`, date: i.dueDate, amount: i.amount, status: i.dueDate < asOf ? "overdue" : "upcoming" }));
    return [...paid, ...open].sort((a, b) => b.date.localeCompare(a.date));
  }
  if (link?.type === "landlord")
    return db.payouts.filter((p) => p.landlordId === link.id && p.status !== "rejected").map((p): ContractPayment => ({ id: p.id, ref: p.ref, label: `Payout ${p.period}`, date: p.paidAt?.slice(0, 10) ?? p.createdAt.slice(0, 10), amount: p.net, status: p.status === "paid" ? "paid" : "in-review" })).sort((a, b) => b.date.localeCompare(a.date));
  return db.bills
    .filter((b) => b.status !== "void" && ((link?.type === "supplier" && b.supplierId === link.id) || b.supplierName === party))
    .map((b): ContractPayment => ({ id: b.id, ref: b.supplierRef ?? b.ref, label: b.description, date: b.billDate, amount: b.net + b.vat, status: b.status === "paid" ? "paid" : b.dueDate < asOf ? "overdue" : "in-review", href: `/finance/bills?bill=${b.id}` }))
    .sort((a, b) => b.date.localeCompare(a.date));
}

/** Register KPIs (archived contracts excluded by the caller). */
export function contractKpis(states: ContractState[]) {
  return {
    active: states.filter((s) => s === "active" || s === "expiring").length,
    expiring: states.filter((s) => s === "expiring").length,
    awaiting: states.filter((s) => s === "draft" || s === "pending-approval").length,
    expired: states.filter((s) => s === "expired").length,
  };
}
