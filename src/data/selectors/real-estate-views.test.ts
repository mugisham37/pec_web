import { test } from "node:test";
import assert from "node:assert/strict";
import type { Lease, RentInvoice, RentPayment, Unit } from "../../domain/index.ts";
import { agingBucket, leaseArrears, leaseOpenItems, uniqueSlug } from "./real-estate-views.ts";
import { unitStatus } from "./real-estate.ts";

const T = "2026-01-01T00:00:00+02:00";
const lease = (id: string, start: string, end: string): Lease => ({ id, ref: "LSE-2026-0001", createdAt: T, unitId: "u1", tenantId: "t", start, end, rent: 100_000, frequency: "monthly", deposit: 200_000, dueDay: 5, status: "active" });
const inv = (id: string, leaseId: string, due: string, kind: RentInvoice["kind"] = "rent", amount = 100_000): RentInvoice => ({ id, ref: "RI-2026-00001", createdAt: T, leaseId, period: due.slice(0, 7), amount, dueDate: due, kind });
const pay = (invId: string, amount: number): RentPayment => ({ id: `p-${invId}`, ref: "PAY-2026-00001", createdAt: T, leaseId: "l1", rentInvoiceId: invId, amount, method: "momo", paidAt: "2026-12-01T10:00:00+02:00", reference: "x" });

test("open items: past due and this month, oldest first; future months excluded", () => {
  const db = { leases: [lease("l1", "2026-01-01", "2026-12-31")], rentInvoices: [inv("dec", "l1", "2026-12-05"), inv("nov", "l1", "2026-11-05"), inv("jan", "l1", "2027-01-05"), inv("oct", "l1", "2026-10-05")], rentPayments: [pay("oct", 100_000), pay("nov", 40_000)] };
  const items = leaseOpenItems(db, "l1", "2026-12-21");
  assert.deepEqual(items.map((i) => [i.id, i.balance]), [["nov", 60_000], ["dec", 100_000]]);
  const a = leaseArrears(db, "l1", "2026-12-21");
  assert.equal(a.overdue, 160_000);
  assert.equal(a.daysLate, 46);
  assert.equal(a.partial, true);
});

test("upcoming lease: deposit and first month are payable now", () => {
  const db = { leases: [lease("l2", "2027-01-01", "2027-12-31")], rentInvoices: [inv("d", "l2", "2027-01-01", "deposit", 200_000), inv("jan", "l2", "2027-01-05"), inv("feb", "l2", "2027-02-05")], rentPayments: [] };
  assert.deepEqual(leaseOpenItems(db, "l2", "2026-12-21").map((i) => i.id), ["d", "jan"]);
  assert.equal(leaseArrears(db, "l2", "2026-12-21").overdue, 0);
});

test("unit with a signed future lease is reserved", () => {
  const u: Unit = { id: "u1", createdAt: T, propertyId: "p", label: "A-1", type: "studio", floor: 0, sizeSqm: 30, rent: 1 };
  assert.equal(unitStatus(u, [lease("l2", "2027-01-01", "2027-12-31")], "2026-12-21"), "reserved");
  assert.equal(unitStatus(u, [lease("l2", "2026-01-01", "2027-12-31")], "2026-12-21"), "occupied");
  assert.equal(unitStatus(u, [], "2026-12-21"), "vacant");
});

test("aging buckets and unique slugs", () => {
  assert.deepEqual([3, 15, 16, 30, 31].map(agingBucket), ["1-15", "1-15", "16-30", "16-30", "30+"]);
  assert.equal(uniqueSlug("Kiyovu Résidence", []), "kiyovu-residence");
  assert.equal(uniqueSlug("Kiyovu Residence", ["kiyovu-residence", "kiyovu-residence-2"]), "kiyovu-residence-3");
});
