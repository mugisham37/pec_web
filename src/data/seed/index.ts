import type { ApprovalSubject, Bill, DepartmentId } from "../../domain/index.ts";
import { REFUND_THRESHOLD } from "../../domain/rules.ts";
import type { DB } from "../schema.ts";
import { seedTaxReturns, seedContracts, seedDocuments, taxObligations } from "./compliance.ts";
import { seedEcommerce } from "./ecommerce.ts";
import { seedEvents } from "./events.ts";
import { seedBudgets, seedClose, seedFinanceInbox, seedInvoices, seedRunningCosts } from "./finance.ts";
import { accounts, createLedger, ledgerAccounts } from "./ledger.ts";
import { seedOperations } from "./operations.ts";
import { buildLogins, buildUsers, company, delegations, departments, roles, userId } from "./people.ts";
import { seedRealEstate } from "./real-estate.ts";
import { seedAudit, seedNotifications } from "./records.ts";
import { createRng, pad } from "./rng.ts";
import { companyProfile, seedAuditLog, seedImportJobs, seedPreferences, seedSessions, withDepartmentExtras } from "./admin.ts";
import { seedPayrollLines, taxRateVersions } from "./payroll.ts";
import { DEFAULT_NUMBER_FORMATS } from "../../domain/settings.ts";

/** Bump when the seed's shape or content changes; stored demo data with another version is discarded. */
export const SEED_VERSION = 12;
/** `scripts/check-no-demo.mjs` fails an api build whose output contains this. */
export const DEMO_MARKER = "pec-demo-seed-marker-4f1c";

/** Builds the whole demo dataset. Deterministic: same output on every call. */
export function buildSeed(): DB {
  const rng = createRng(20261221);
  const ledger = createLedger();
  const users = buildUsers(rng);
  const loginEvents = buildLogins(rng, users);
  const re = seedRealEstate(rng, ledger);
  const ev = seedEvents(rng, ledger);
  const ec = seedEcommerce(rng, ledger);
  const running = seedRunningCosts(rng, ledger);
  const invoices = seedInvoices(rng, ledger);

  const bills: Bill[] = [...re.bills, ...ev.bills, ...ec.bills, ...running.bills].sort((a, b) => a.billDate.localeCompare(b.billDate) || a.id.localeCompare(b.id));
  bills.forEach((b, i) => (b.ref = `BILL-2026-${pad(i + 1)}`));

  type Extra = { subject: ApprovalSubject; id: string; ref: string; title: string; amount: number; department: DepartmentId; requesterId: string; createdAt: string };
  const extra: Extra[] = [
    ...bills.filter((b) => b.status === "pending-approval").map((b): Extra => ({ subject: "bill", id: b.id, ref: b.ref, title: `${b.supplierName} – ${b.description}`, amount: b.net + b.vat - b.withholding, department: b.departmentId, requesterId: b.createdBy ?? userId("Jeanne Uwamahoro"), createdAt: b.createdAt })),
    ...re.payouts.filter((p) => p.status === "pending-approval").map((p): Extra => ({ subject: "payout", id: p.id, ref: p.ref, title: `Landlord payout – ${re.landlords.find((l) => l.id === p.landlordId)!.name} (${p.period})`, amount: p.net, department: "real-estate", requesterId: p.createdBy!, createdAt: p.createdAt })),
    ...ec.purchaseOrders.filter((p) => p.status === "pending-approval").map((p): Extra => ({ subject: "purchase-order", id: p.id, ref: p.ref, title: `Restock – ${p.lines.reduce((s, l) => s + l.qty, 0)} pcs`, amount: p.lines.reduce((s, l) => s + l.qty * l.unitCost, 0), department: "ecommerce", requesterId: p.createdBy!, createdAt: p.createdAt })),
    ...ec.returns.filter((r) => r.status === "awaiting-approval" && r.refundAmount > REFUND_THRESHOLD).map((r): Extra => ({ subject: "refund", id: r.id, ref: r.ref, title: `Customer refund – ${ec.orders.find((o) => o.id === r.orderId)!.ref}`, amount: r.refundAmount, department: "ecommerce", requesterId: r.createdBy!, createdAt: r.createdAt })),
  ];
  const ops = seedOperations(rng, ledger, users, extra);

  const taxDb = { orders: ec.orders, ticketSales: ev.ticketSales, invoices, bills, returns: ec.returns };
  const taxReturns = seedTaxReturns(ledger, taxDb);
  const budgets = seedBudgets(ledger);
  seedFinanceInbox(ledger, invoices, bills);
  const close = seedClose(ledger);
  const transactions = ledger.finish();

  const contracts = seedContracts(rng, { ...re, ...ec, events: ev.events });
  for (const c of contracts) if (c.category === "lease") { const l = re.leases.find((x) => x.id === c.parties[1].link?.id); if (l) l.contractId = c.id; }
  const documents = [...seedDocuments(rng, contracts, ops.receipts, taxReturns, ev.events), ...ev.documents];

  const base = {
    users, approvals: ops.approvals, requisitions: ops.requisitions, rentInvoices: re.rentInvoices, rentPayments: re.rentPayments, leases: re.leases, tenants: re.tenants,
    products: ec.products, variants: ec.variants, stockMovements: ec.stockMovements, taxReturns, loginEvents,
  };
  const notifications = seedNotifications(rng, base);
  // Q0 (seed v11): separate RNG so everything above is unchanged.
  const q0 = createRng(20261222);
  const sessions = seedSessions(q0, users);
  const auditEvents = seedAuditLog(q0, seedAudit(rng, base, users), { transactions, requisitions: ops.requisitions, taxReturns, users, bills, documents, accounts }, sessions);
  const receipts = ops.receipts.map((r) => ({ ...r, source: "upload" as const, proofKind: r.ebmNumber ? ("ebm" as const) : ("other" as const), ...(r.ebmNumber && { ebm: r.ebmNumber }) }));

  return Object.assign({
    version: SEED_VERSION,
    company: companyProfile(company), departments: withDepartmentExtras(departments), users, roles, loginEvents, delegations, notifications, auditEvents,
    landlords: re.landlords, properties: re.properties, units: re.units, tenants: re.tenants, leases: re.leases, rentInvoices: re.rentInvoices, rentPayments: re.rentPayments,
    commissions: re.commissions, payouts: re.payouts, maintenance: re.maintenance, deals: re.deals,
    events: ev.events, ticketTypes: ev.ticketTypes, ticketSales: ev.ticketSales, tickets: ev.tickets, checkIns: ev.checkIns, eventBudgetLines: ev.eventBudgetLines, eventTasks: ev.eventTasks,
    suppliers: ec.suppliers, products: ec.products, variants: ec.variants, stockMovements: ec.stockMovements, customers: ec.customers, orders: ec.orders, returns: ec.returns, purchaseOrders: ec.purchaseOrders, stockAdjustments: ec.stockAdjustments,
    accounts, ledgerAccounts, transactions, invoices, bills, budgets, statementLines: close.statementLines, reconciliations: close.reconciliations, monthCloses: close.monthCloses,
    requisitions: ops.requisitions, receipts, approvalRules: ops.approvalRules, approvalRuleVersions: ops.approvalRuleVersions, approvals: ops.approvals,
    taxObligations, taxReturns, contracts, documents,
    sessions, preferences: seedPreferences(users, delegations), numberFormats: DEFAULT_NUMBER_FORMATS, payrollLines: seedPayrollLines(users),
    taxRates: taxRateVersions, importJobs: seedImportJobs(re.tenants),
  } satisfies DB, { demoMarker: DEMO_MARKER });
}
