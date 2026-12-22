import { test } from "node:test";
import assert from "node:assert/strict";

// Minimal browser globals so the demo store and session work under node.
const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k), key: () => null, get length() { return mem.size; } },
});

test("add property → units → lease → rent payment → arrears and occupancy update", async () => {
  const { userId } = await import("../seed/people.ts");
  mem.set("pec:session", JSON.stringify({ userId: userId("Jean Bosco Habimana"), expiresAt: Date.now() + 3_600_000 }));
  const api = await import("./real-estate.ts");
  const { getDb } = await import("../db.ts");
  const { occupancy } = await import("../selectors/real-estate.ts");
  const { leaseArrears, propertyStats } = await import("../selectors/real-estate-views.ts");

  const landlord = getDb().landlords[0]!;
  await assert.rejects(api.createProperty({ name: "Kiyovu Two", type: "apartments", district: "Nyarugenge", sector: "Nyarugenge", street: "KN 47 St", upi: "bad", amenities: [], landlordId: landlord.id, units: [] }), /format/);
  const p = await api.createProperty({ name: "Kiyovu Two", type: "apartments", district: "Nyarugenge", sector: "Nyarugenge", street: "KN 47 St", upi: "1/02/05/03/9999", amenities: ["Parking"], landlordId: landlord.id, units: [{ label: "A-01", type: "2-bed", floor: 0, sizeSqm: 68, rent: 350_000 }] });
  await assert.rejects(api.addUnits(p.id, [{ label: "a-01", type: "studio", floor: 0, sizeSqm: 30, rent: 1 }]), /listed twice/);
  await api.addUnits(p.id, [{ label: "A-02", type: "studio", floor: 1, sizeSqm: 30, rent: 200_000 }]);
  assert.equal(occupancy(getDb(), p.id).vacant, 2);

  const tenant = await api.createTenant({ name: "Ange Kamikazi", kind: "person", phone: "+250 785 123 390" });
  const unit = getDb().units.find((u) => u.propertyId === p.id && u.label === "A-01")!;
  const { lease, schedule } = await api.createLease({ unitId: unit.id, tenantId: tenant.id, start: "2026-12-01", months: 12, rent: 350_000, frequency: "monthly", dueDay: 5, deposit: 700_000 });
  assert.equal(schedule.length, 12);
  assert.equal(occupancy(getDb(), p.id).occupied, 1);
  await assert.rejects(api.createLease({ unitId: unit.id, tenantId: tenant.id, start: "2027-01-01", months: 12, rent: 1, frequency: "monthly", dueDay: 5, deposit: 0 }), /just leased/);

  // Deposit (due 1 Dec) + December rent (due 5 Dec) are overdue on 21 Dec.
  assert.equal(leaseArrears(getDb(), lease.id).overdue, 1_050_000);
  assert.equal(propertyStats(getDb(), p.id).overdueTenants, 1);
  await assert.rejects(api.recordLeasePayment({ leaseId: lease.id, amount: 2_000_000, method: "cash", reference: "" }), /more than/);
  const r = await api.recordLeasePayment({ leaseId: lease.id, amount: 900_000, method: "momo", reference: "MP1", phone: "+250 785 123 390" });
  assert.equal(r.lines.length, 2);
  assert.equal(r.balanceAfter, 150_000);
  const receipt = await api.getReceipt(r.ref);
  assert.equal(receipt.total, 900_000);
  assert.equal(leaseArrears(getDb(), lease.id).overdue, 150_000);
  const deposits = getDb().transactions.filter((t) => t.source?.id === r.lines[0]!.id);
  assert.deepEqual(deposits.map((t) => [t.ledgerCode, t.amount]).sort(), [["2600", 700_000], ["4000", 200_000]]);

  await api.reverseReceipt(r.ref);
  assert.equal(leaseArrears(getDb(), lease.id).overdue, 1_050_000);
  await assert.rejects(api.setPropertyArchived(p.id, true), /End 1 active lease/);
});
