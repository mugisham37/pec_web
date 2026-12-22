import { test } from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import * as D from "../../domain/index.ts";
import { buildSeed } from "./index.ts";
import type { DB } from "../schema.ts";

const db = buildSeed();

const SCHEMAS: { [K in Exclude<keyof DB, "version">]: z.ZodType } = {
  company: D.Company, departments: z.array(D.Department), users: z.array(D.User), roles: z.array(D.Role), loginEvents: z.array(D.LoginEvent),
  delegations: z.array(D.Delegation), notifications: z.array(D.Notification), auditEvents: z.array(D.AuditEvent), landlords: z.array(D.Landlord),
  properties: z.array(D.Property), units: z.array(D.Unit), tenants: z.array(D.Tenant), leases: z.array(D.Lease), rentInvoices: z.array(D.RentInvoice),
  rentPayments: z.array(D.RentPayment), commissions: z.array(D.Commission), payouts: z.array(D.Payout), maintenance: z.array(D.MaintenanceTicket),
  deals: z.array(D.Deal), events: z.array(D.Event), ticketTypes: z.array(D.TicketType), ticketSales: z.array(D.TicketSale), tickets: z.array(D.Ticket),
  checkIns: z.array(D.CheckIn), eventBudgetLines: z.array(D.EventBudgetLine), eventTasks: z.array(D.EventTask), suppliers: z.array(D.Supplier),
  products: z.array(D.Product), variants: z.array(D.Variant), stockMovements: z.array(D.StockMovement), customers: z.array(D.Customer),
  orders: z.array(D.Order), returns: z.array(D.Return), purchaseOrders: z.array(D.PurchaseOrder), stockAdjustments: z.array(D.StockAdjustment), accounts: z.array(D.Account),
  ledgerAccounts: z.array(D.LedgerAccount), transactions: z.array(D.Transaction), invoices: z.array(D.Invoice), bills: z.array(D.Bill),
  budgets: z.array(D.Budget), statementLines: z.array(D.BankStatementLine), reconciliations: z.array(D.Reconciliation), monthCloses: z.array(D.MonthClose),
  requisitions: z.array(D.Requisition), receipts: z.array(D.Receipt), approvalRules: z.array(D.ApprovalRule), approvalRuleVersions: z.array(D.ApprovalRuleVersion), approvals: z.array(D.Approval),
  taxObligations: z.array(D.TaxObligation), taxReturns: z.array(D.TaxReturn), contracts: z.array(D.Contract), documents: z.array(D.Document),
  sessions: z.array(D.Session), preferences: z.array(D.UserPreferences), numberFormats: z.array(D.NumberFormat), payrollLines: z.array(D.PayrollLine),
  taxRates: z.array(D.TaxRateVersion), importJobs: z.array(D.ImportJob),
};

test("seed is deterministic", () => {
  assert.equal(JSON.stringify(buildSeed()), JSON.stringify(db));
});

test("every collection matches its schema", () => {
  for (const [key, schema] of Object.entries(SCHEMAS)) {
    const r = schema.safeParse(db[key as keyof DB]);
    assert.ok(r.success, `${key}: ${r.success ? "" : JSON.stringify(r.error.issues.slice(0, 2))}`);
  }
});

test("ids and refs are unique per collection", () => {
  for (const [key, value] of Object.entries(db)) {
    if (!Array.isArray(value)) continue;
    for (const field of ["id", "ref", "slug"] as const) {
      const vals: unknown[] = (value as Record<string, unknown>[]).map((r) => r[field]).filter((v) => v !== undefined);
      assert.equal(new Set(vals).size, vals.length, `${key}.${field} duplicates`);
    }
  }
});

test("references point at existing records", () => {
  const ids = <T extends { id: string }>(xs: T[]) => new Set(xs.map((x) => x.id));
  const users = ids(db.users), units = ids(db.units), tenants = ids(db.tenants), accounts = ids(db.accounts), variants = ids(db.variants), leases = ids(db.leases);
  for (const l of db.leases) assert.ok(units.has(l.unitId) && tenants.has(l.tenantId));
  for (const p of db.rentPayments) assert.ok(leases.has(p.leaseId));
  for (const t of db.transactions) assert.ok(accounts.has(t.accountId), t.id);
  for (const o of db.orders) for (const l of o.lines) assert.ok(variants.has(l.variantId));
  for (const a of db.approvals) assert.ok(users.has(a.requesterId) && (!a.approverId || users.has(a.approverId)));
  for (const n of db.notifications) assert.ok(users.has(n.userId));
  const codes = new Set(db.ledgerAccounts.map((l) => l.code));
  for (const t of db.transactions) assert.ok(t.ledgerCode === "" || codes.has(t.ledgerCode), t.ledgerCode); // "" = uncategorised inbox line (S39)
});

test("transfers balance and nothing is dated after today", () => {
  const legs = new Map<string, number>();
  for (const t of db.transactions) {
    assert.ok(t.date <= "2026-12-21", `${t.ref} ${t.date}`);
    if (t.transferId) legs.set(t.transferId, (legs.get(t.transferId) ?? 0) + (t.direction === "in" ? t.amount : -t.amount));
  }
  for (const [id, sum] of legs) assert.equal(sum, 0, id);
});

test("stock never goes negative", () => {
  const stock = new Map<string, number>();
  for (const m of [...db.stockMovements].sort((a, b) => a.at.localeCompare(b.at))) {
    stock.set(m.variantId, (stock.get(m.variantId) ?? 0) + m.qty);
    assert.ok(stock.get(m.variantId)! >= 0, m.id);
  }
});

test("dataset sizes", () => {
  assert.equal(db.properties.length, 12);
  assert.equal(db.units.length, 140);
  assert.ok(db.leases.length >= 125 && db.leases.length <= 136);
  assert.equal(db.landlords.length, 6);
  assert.equal(db.events.length, 10);
  assert.equal(db.products.length, 60);
  assert.equal(db.customers.length, 80);
  assert.equal(db.orders.length, 322);
  assert.equal(db.requisitions.length, 40);
  assert.equal(db.contracts.length, 25);
  assert.equal(db.users.length, 25);
  const roles = new Set(db.users.map((u) => u.role));
  assert.equal(roles.size, 8, "every role has a user");
});
