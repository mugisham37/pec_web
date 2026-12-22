import type { Contract, Document, TaxObligation, TaxReturn } from "../../domain/index.ts";
import { addDays, addMonths, at, lastPeriods, today } from "../clock.ts";
import { vatReturn, whtForPeriod } from "../selectors/finance.ts";
import type { DB } from "../schema.ts";
import { ACCOUNT, LEDGER, type Ledger } from "./ledger.ts";
import { PAYROLL } from "./finance.ts";
import { pad, slugify, type Rng } from "./rng.ts";
import { userId } from "./people.ts";

const ACC = userId("Jeanne Uwamahoro");
const FM = userId("Diane Kamanzi");

export const taxObligations: TaxObligation[] = [
  { id: "vat", name: "VAT", rateBps: 1800, frequency: "monthly", dueDay: 15, appliesTo: "Shop sales, tickets, invoices" },
  { id: "paye", name: "PAYE", rateBps: null, frequency: "monthly", dueDay: 15, appliesTo: "Salaries" },
  { id: "wht", name: "Withholding tax 15%", rateBps: 1500, frequency: "monthly", dueDay: 15, appliesTo: "Payments to service providers" },
  { id: "rssb", name: "RSSB pension & maternity", rateBps: 800, frequency: "monthly", dueDay: 15, appliesTo: "Salaries" },
  { id: "cit-prepayment", name: "CIT quarterly prepayment", rateBps: null, frequency: "quarterly", dueDay: 31, appliesTo: "Company profit" },
  { id: "cit", name: "Corporate income tax", rateBps: 3000, frequency: "yearly", dueDay: 31, appliesTo: "Company profit" },
];

type TaxDb = Pick<DB, "orders" | "ticketSales" | "invoices" | "bills" | "returns">;
/** Monthly returns Jul–Dec; past months filed and paid by the 15th, December still a draft. */
export function seedTaxReturns(ledger: Ledger, db: TaxDb): TaxReturn[] {
  const out: TaxReturn[] = [];
  const add = (r: Omit<TaxReturn, "id" | "ref" | "createdAt">, amount: number) => {
    const id = `tax-${r.type}-${r.period}`;
    const row: TaxReturn = { id, ref: `TAX-2026-${pad(out.length + 1)}`, createdAt: at(addDays(r.dueDate, -10)), createdBy: ACC, ...r };
    if (r.status !== "draft") {
      row.filedAmount = amount;
      row.acknowledgement = `RRA-${r.type.toUpperCase()}-${r.period.replace("-", "")}-${pad(out.length + 17, 5)}`;
    }
    if (r.status === "paid" && r.paidAt && amount > 0) {
      row.transactionId = ledger.add({ date: r.paidAt, time: "11:30", amount, direction: "out", accountId: ACCOUNT.bk, ledgerCode: r.type === "vat" ? LEDGER.vat : r.type === "wht" ? LEDGER.wht : r.type === "rssb" ? LEDGER.rssb : r.type === "paye" ? LEDGER.paye : LEDGER.cit, departmentId: "finance", method: "bank", description: `${r.type.toUpperCase()} ${r.period} payment`, counterparty: r.type === "rssb" ? "RSSB" : "Rwanda Revenue Authority", source: { type: "tax-return", id } });
    }
    out.push(row);
  };
  for (const p of lastPeriods(6)) {
    const due = addMonths(`${p}-15`, 1);
    const done = due <= today();
    const filed = addDays(due, -3);
    const st = done ? ("paid" as const) : ("draft" as const);
    const dates = done ? { filedAt: filed, paidAt: filed } : {};
    add({ type: "vat", period: p, dueDate: due, status: st, ...dates }, vatReturn(db, p).payable);
    add({ type: "paye", period: p, dueDate: due, status: st, ...dates }, PAYROLL.paye);
    add({ type: "rssb", period: p, dueDate: due, status: st, ...dates }, PAYROLL.rssbTotal);
    add({ type: "wht", period: p, dueDate: due, status: st, ...dates }, whtForPeriod(db, p));
  }
  add({ type: "cit-prepayment", period: "2026-Q3", dueDate: "2026-09-30", status: "paid", filedAt: "2026-09-28", paidAt: "2026-09-28" }, 4_500_000);
  add({ type: "cit-prepayment", period: "2026-Q4", dueDate: "2026-12-31", status: "draft" }, 4_500_000);
  add({ type: "cit", period: "2026", dueDate: "2027-03-31", status: "draft" }, 0);
  return out;
}

type K = [title: string, cat: Contract["category"], party: string, dept: Contract["departmentId"], start: string, months: number | null, value: number, status: Contract["status"], link?: { type: string; id: string }];
export function seedContracts(rng: Rng, db: Pick<DB, "landlords" | "leases" | "tenants" | "units" | "events" | "suppliers">): Contract[] {
  const rows: K[] = [
    // Staggered starts so renewals spread over the year instead of all ending together.
    ...db.landlords.map((l, i): K => [`Management agreement – ${l.name}`, "landlord-management", l.name, "real-estate", addMonths("2025-01-01", (i * 5) % 18 + 2), 24 + (i % 3) * 12, 0, "active", { type: "landlord", id: l.id }]),
    ...db.leases.slice(0, 8).map((l): K => {
      const t = db.tenants.find((x) => x.id === l.tenantId)!;
      const u = db.units.find((x) => x.id === l.unitId)!;
      return [`Lease – ${u.label} (${t.name})`, "lease", t.name, "real-estate", l.start, null, l.rent * 12, "active", { type: "lease", id: l.id }];
    }),
    ...db.events.filter((e) => e.status !== "closed").slice(0, 4).map((e): K => [`Venue hire – ${e.name}`, "event-venue", e.venue, "events", addDays(e.startsAt.slice(0, 10), -60), 3, rng.money(3_000_000, 8_000_000, 100_000), e.status === "planning" ? "pending-approval" : "active", { type: "event", id: e.id }]),
    ...db.suppliers.slice(0, 4).map((s, i): K => [`Supply agreement – ${s.name}`, "supplier", s.name, "ecommerce", addDays("2026-01-10", i * 30), 12 + i * 6, rng.money(10_000_000, 40_000_000, 500_000), i === 3 ? "draft" : "active", { type: "supplier", id: s.id }]),
    ["Office security services", "service", "KK Security Ltd", "admin", "2026-01-01", 12, 7_200_000, "active"],
    ["Fibre internet", "service", "Liquid Telecom Rwanda", "admin", "2024-11-01", 24, 10_800_000, "active"],
    ["Sponsorship – Kigali Jazz Night", "sponsorship", "MTN Rwanda", "events", "2026-10-01", 3, 8_000_000, "terminated"],
  ];
  return rows.map(([title, category, party, departmentId, start, months, value, status, link], i) => {
    const lease = link?.type === "lease" ? db.leases.find((l) => l.id === link.id) : undefined;
    const end = lease ? lease.end : months ? addDays(addMonths(start, months), -1) : undefined;
    return {
      id: `ctr-${pad(i + 1, 3)}`, ref: `CTR-2026-${pad(i + 1)}`, createdAt: at(addDays(start, -14)), createdBy: departmentId === "real-estate" ? userId("Jean Bosco Habimana") : departmentId === "events" ? userId("Eric Habimana") : departmentId === "ecommerce" ? userId("Olivier Mugenzi") : FM,
      title, category, parties: [{ name: "PEC Ltd" }, { name: party, ...(link && { link }) }], departmentId,
      ownerId: departmentId === "real-estate" ? userId("Jean Bosco Habimana") : departmentId === "events" ? userId("Eric Habimana") : departmentId === "ecommerce" ? userId("Olivier Mugenzi") : FM,
      start, ...(end && { end, renewalDate: addDays(end, -30) }), noticeDays: category === "lease" ? 60 : 30, value,
      paymentTerms: category === "lease" ? "Monthly in advance, due on the 5th" : category === "landlord-management" ? "Net rent paid on the 10th, less commission" : "30 days from invoice",
      status, confidential: category === "employment",
    } satisfies Contract;
  });
}

export function seedDocuments(rng: Rng, contracts: Contract[], receipts: { id: string; documentId?: string; requisitionId: string; vendor: string; createdAt: string; createdBy?: string }[], taxReturns: TaxReturn[], events: { id: string; slug: string; name: string; createdAt: string }[]): Document[] {
  const docs: Document[] = [];
  const pdf = "application/pdf" as const;
  for (const c of contracts) docs.push({ id: `doc-${c.id}`, createdAt: c.createdAt, createdBy: c.ownerId, name: `${c.title}.pdf`, folder: "contracts", mime: pdf, sizeBytes: rng.int(180_000, 2_400_000), version: c.status === "draft" ? 1 : rng.int(1, 3), uploaderId: c.ownerId, uploadedAt: c.createdAt, link: { type: "contract", id: c.id }, locked: c.status === "active", confidential: c.confidential });
  for (const r of receipts) docs.push({ id: r.documentId ?? `doc-${r.id}`, createdAt: r.createdAt, createdBy: r.createdBy, name: `Receipt – ${r.vendor}.jpg`, folder: "receipts", mime: "image/jpeg", sizeBytes: rng.int(300_000, 1_800_000), version: 1, uploaderId: r.createdBy ?? ACC, uploadedAt: r.createdAt, link: { type: "requisition", id: r.requisitionId }, locked: false, confidential: false });
  for (const t of taxReturns.filter((x) => x.acknowledgement).slice(-12)) docs.push({ id: `doc-${t.id}`, createdAt: at(t.filedAt!), createdBy: ACC, name: `${t.type.toUpperCase()} ${t.period} acknowledgement.pdf`, folder: "tax", mime: pdf, sizeBytes: rng.int(60_000, 200_000), version: 1, uploaderId: ACC, uploadedAt: at(t.filedAt!), link: { type: "tax-return", id: t.id }, locked: true, confidential: false });
  for (const e of events) docs.push({ id: `doc-poster-${e.slug}`, createdAt: e.createdAt, createdBy: userId("Moses Iradukunda"), name: `${e.name} poster.png`, folder: "events", mime: "image/png", sizeBytes: rng.int(900_000, 4_000_000), version: 1, uploaderId: userId("Moses Iradukunda"), uploadedAt: e.createdAt, link: { type: "event", id: e.id }, locked: false, confidential: false });
  const company: [string, Document["folder"], Document["mime"], boolean][] = [
    ["Certificate of incorporation.pdf", "company", pdf, true], ["RRA tax clearance 2026.pdf", "company", pdf, true], ["Staff handbook 2026.docx", "hr", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", false],
    ["Payroll December 2026.xlsx", "hr", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", false], ["FY2026 budget.xlsx", "company", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", false],
    ["Kacyiru Heights floor plans.pdf", "property", pdf, false], ["Insurance policy – properties.pdf", "property", pdf, false], ["Audit engagement letter.pdf", "company", pdf, true],
  ];
  company.forEach(([name, folder, mime, locked], i) => docs.push({ id: `doc-co-${slugify(name)}`, createdAt: at(addDays("2026-01-05", i * 40)), createdBy: FM, name, folder, mime, sizeBytes: rng.int(80_000, 3_000_000), version: 1, uploaderId: FM, uploadedAt: at(addDays("2026-01-05", i * 40)), locked, confidential: folder === "hr" }));
  return docs;
}
