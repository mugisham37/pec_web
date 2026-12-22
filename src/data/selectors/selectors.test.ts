import { test } from "node:test";
import assert from "node:assert/strict";
import type { Lease, Order, RentInvoice, RentPayment, Transaction, Unit } from "../../domain/index.ts";
import { buildSeed } from "../seed/index.ts";
import { accountBalance, profitAndLoss, receivables, vatReturn } from "./finance.ts";
import { arrearsAging, occupancy, rentInvoiceBalance } from "./real-estate.ts";
import { approvalsFor, nextStep, openApprovals } from "./operations.ts";
import { productStock } from "./ecommerce.ts";
import { eventSummary } from "./events.ts";
import { taxReturnAmount, taxState } from "./compliance.ts";

const T = "2026-01-01T00:00:00+02:00";
const unit = (id: string, hold?: Unit["hold"]): Unit => ({ id, createdAt: T, propertyId: "p1", label: id, type: "studio", floor: 0, sizeSqm: 30, rent: 100_000, ...(hold && { hold }) });
const lease = (id: string, unitId: string, end = "2027-06-30"): Lease => ({ id, ref: "LSE-2026-0001", createdAt: T, unitId, tenantId: "t", start: "2026-01-01", end, rent: 100_000, frequency: "monthly", deposit: 0, dueDay: 5, status: "active" });

test("occupancy counts derived unit states", () => {
  const db = {
    properties: [{ id: "p1", status: "active" }] as never,
    units: [unit("a"), unit("b"), unit("c", "maintenance"), unit("d"), unit("e", "reserved")],
    leases: [lease("l1", "a"), lease("l2", "b"), lease("l3", "d", "2026-12-01")],
  };
  const o = occupancy(db, undefined, "2026-12-21");
  assert.deepEqual({ ...o, rate: Math.round(o.rate * 100) }, { total: 5, occupied: 2, vacant: 1, maintenance: 1, reserved: 1, rate: 40 });
});

test("arrears aging buckets outstanding rent by days late", () => {
  const inv = (id: string, due: string, amount = 100_000): RentInvoice => ({ id, ref: "RI-2026-00001", createdAt: T, leaseId: "l1", period: due.slice(0, 7), amount, dueDate: due, kind: "rent" });
  const pay = (invId: string, amount: number): RentPayment => ({ id: `p-${invId}`, ref: "PAY-2026-00001", createdAt: T, leaseId: "l1", rentInvoiceId: invId, amount, method: "momo", paidAt: "2026-12-01T10:00:00+02:00", reference: "x" });
  const db = { rentInvoices: [inv("sep", "2026-09-05"), inv("nov", "2026-11-05"), inv("dec", "2026-12-05"), inv("jan", "2027-01-05")], rentPayments: [pay("nov", 40_000), pay("sep", 100_000)] };
  const a = arrearsAging(db, "2026-12-21");
  assert.equal(a.d1_30, 100_000);
  assert.equal(a.d31_60, 60_000);
  assert.equal(a.total, 160_000);
  assert.deepEqual(a.rows, [{ leaseId: "l1", amount: 160_000, oldestDue: "2026-11-05", daysLate: 46 }]);
  assert.equal(rentInvoiceBalance(db.rentInvoices[1], db, "2026-12-21").state, "partial");
  assert.equal(rentInvoiceBalance(db.rentInvoices[3], db, "2026-12-21").state, "upcoming");
});

test("P&L nets refunds against income and ignores transfers and tax", () => {
  const tx = (ledgerCode: string, direction: "in" | "out", amount: number, date = "2026-12-10"): Transaction => ({ id: `${ledgerCode}${amount}`, ref: "TX-2026-000001", createdAt: T, date, amount, direction, accountId: "a", ledgerCode, departmentId: "ecommerce", method: "bank", description: "", counterparty: "", reference: "", status: "cleared" });
  const db = {
    ledgerAccounts: [{ code: "4200", name: "Sales", type: "income" as const }, { code: "5000", name: "Stock", type: "expense" as const }, { code: "2200", name: "VAT", type: "liability" as const }],
    transactions: [tx("4200", "in", 1_000_000), tx("4200", "out", 50_000), tx("5000", "out", 400_000), tx("2200", "out", 90_000), tx("4200", "in", 7, "2026-11-30")],
  };
  const p = profitAndLoss(db, "2026-12-01", "2026-12-31");
  assert.equal(p.income, 950_000);
  assert.equal(p.expenses, 400_000);
  assert.equal(p.net, 550_000);
  const accounts = [{ id: "a", slug: "a", createdAt: T, name: "A", kind: "bank" as const, institution: "", numberMasked: "", openingBalance: 100, openingDate: "2026-07-01" }];
  assert.equal(accountBalance({ accounts, transactions: db.transactions }, "a", "2026-12-31"), 100 + 7 + 1_000_000 - 50_000 - 400_000 - 90_000);
});

test("VAT payable = output on sales − input on bills", () => {
  const order = { id: "o", paidAt: "2026-12-03T10:00:00+02:00", lines: [{ id: "l", variantId: "v", qty: 1, unitPrice: 11_800, discount: 0 }], discount: 0, deliveryFee: 0 } as Order;
  const db = {
    orders: [order],
    ticketSales: [{ status: "paid", soldAt: "2026-12-04T10:00:00+02:00", qty: 2, total: 23_600 }] as never,
    invoices: [{ status: "issued", issueDate: "2026-12-05", lines: [{ id: "x", description: "", quantity: 1, unitPrice: 100_000, vat: "standard" }] }] as never,
    bills: [{ status: "paid", billDate: "2026-12-06", vat: 9_000 }, { status: "draft", billDate: "2026-12-06", vat: 5_000 }] as never,
    returns: [],
  };
  // 1,800 + 3,600 + 18,000 − 9,000
  assert.deepEqual(vatReturn(db, "2026-12"), { output: 23_400, input: 9_000, payable: 14_400 });
});

const seed = buildSeed();

test("seed key figures are consistent", () => {
  const o = occupancy(seed);
  assert.equal(o.total, 140);
  assert.equal(o.occupied + o.vacant + o.maintenance + o.reserved, o.total);
  assert.ok(o.rate > 0.9 && o.rate < 0.96);
  const a = arrearsAging(seed);
  assert.ok(a.total > 0);
  assert.equal(a.rows.reduce((s, r) => s + r.amount, 0), a.total);
  assert.ok(receivables(seed).total > 0);
  // Filed VAT returns keep the amount computed from the same records.
  const nov = seed.taxReturns.find((r) => r.type === "vat" && r.period === "2026-11")!;
  assert.equal(nov.filedAmount, vatReturn(seed, "2026-11").payable);
  assert.equal(taxReturnAmount(seed, nov), nov.filedAmount);
  assert.equal(taxState(seed.taxReturns.find((r) => r.type === "vat" && r.period === "2026-12")!), "upcoming");
});

test("approval queue respects step order and roles", () => {
  const open = openApprovals(seed);
  assert.ok(open.length >= 8);
  for (const a of open) {
    const earlier = seed.approvals.filter((b) => b.subject.id === a.subject.id && b.step < a.step);
    assert.ok(earlier.every((b) => b.decision === "approved"));
  }
  const diane = seed.users.find((u) => u.name === "Diane Kamanzi")!;
  for (const a of approvalsFor(seed, diane)) {
    assert.equal(a.approverRole, "finance-manager");
    assert.ok((a.amount <= 5_000_000 || nextStep(seed, a)) && a.requesterId !== diane.id);
  }
});

test("stock and event figures derive from records", () => {
  const stock = productStock(seed);
  assert.ok(stock.some((s) => s.state === "out") && stock.some((s) => s.state === "low"));
  const jazz = eventSummary(seed, "evt-kigali-jazz-night");
  assert.equal(jazz.sold, seed.tickets.filter((t) => t.eventId === "evt-kigali-jazz-night" && seed.ticketSales.find((x) => x.id === t.saleId)!.status === "paid").length);
  assert.ok(jazz.sold <= jazz.capacity);
});
