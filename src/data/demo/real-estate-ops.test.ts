import { test } from "node:test";
import assert from "node:assert/strict";

// Minimal browser globals so the demo store and session work under node.
const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    key: () => null,
    get length() {
      return mem.size;
    },
  },
});

async function setup() {
  const { userId } = await import("../seed/people.ts");
  const as = (name: string) =>
    mem.set(
      "pec:session",
      JSON.stringify({
        userId: userId(name),
        expiresAt: Date.now() + 3_600_000,
      }),
    );
  const api = await import("./real-estate.ts");
  const ops = await import("./operations.ts");
  const { getDb } = await import("../db.ts");
  const sel = await import("../selectors/real-estate-ops.ts");
  return { as, api, ops, getDb, sel };
}

test("tenant → renew lease, then end another with notice", async () => {
  const { as, api, getDb } = await setup();
  as("Jean Bosco Habimana");
  const rows = await api.listTenancies();
  const ending = rows.find((r) => r.status === "ending")!;
  assert.ok(ending, "seed has a lease ending soon");
  const renewed = await api.renewLease(ending.lease.id, {
    months: 12,
    rent: ending.lease.rent + 20_000,
  });
  assert.equal(renewed.renewalOf, ending.lease.id);
  await assert.rejects(
    api.renewLease(ending.lease.id, { months: 12, rent: 1 }),
    /already renewed/,
  );
  const after = (await api.listTenancies()).find(
    (r) => r.lease.id === ending.lease.id,
  )!;
  assert.equal(after.status, "renewed");

  const active = rows.find(
    (r) => r.status === "active" && r.lease.end > "2027-06-01",
  )!;
  await assert.rejects(
    api.endLease(active.lease.id, {
      moveOut: "2027-02-28",
      reason: "",
      by: "tenant",
    }),
    /reason/,
  );
  const r = await api.endLease(active.lease.id, {
    moveOut: "2027-02-28",
    reason: "Moving abroad",
    by: "tenant",
  });
  assert.equal(r.ended, false);
  assert.ok(r.cancelledCharges >= 0);
  assert.equal(
    (await api.listTenancies()).find((x) => x.lease.id === active.lease.id)!
      .status,
    "notice",
  );
  assert.ok(
    !getDb().rentInvoices.some(
      (i) => i.leaseId === active.lease.id && i.period > "2027-02",
    ),
  );
});

test("statement → payout over limit goes to Finance → approve → pay → finance transaction", async () => {
  const { as, api, ops, getDb, sel } = await setup();
  as("Jean Bosco Habimana");
  const landlord = getDb().landlords[0]!;
  const s = sel.landlordStatement(getDb(), landlord.id, "2026-12");
  assert.equal(
    s.owed,
    s.collected - s.commission - s.expensesTotal + s.carried,
  );
  assert.equal(
    sel.landlordStatement(getDb(), landlord.id, "2026-11").remaining,
    0,
    "seed November payout clears November",
  );
  assert.ok(s.remaining > 5_000_000);
  await assert.rejects(
    api.requestPayout({
      landlordId: landlord.id,
      period: "2026-12",
      amount: s.remaining + 1,
      method: "bank",
    }),
    /between 1/,
  );
  const { payout, route } = await api.requestPayout({
    landlordId: landlord.id,
    period: "2026-12",
    method: "bank",
  });
  assert.equal(payout.status, "pending-approval");
  assert.deepEqual(route.slice(0, 1), ["finance-manager"]);
  await assert.rejects(
    api.requestPayout({
      landlordId: landlord.id,
      period: "2026-12",
      method: "bank",
    }),
    /already waiting/,
  );

  // Finance approves its step; the CEO completes it when the amount is above 5M.
  for (const role of route) {
    as(role === "finance-manager" ? "Diane Kamanzi" : "Patrick Nshuti");
    const step = getDb().approvals.find(
      (a) => a.subject.id === payout.id && a.approverRole === role,
    )!;
    await ops.decideApproval(step.id, "approved");
  }
  as("Diane Kamanzi");
  const paid = await api.payPayout(payout.id);
  const tx = getDb().transactions.find((t) => t.source?.id === payout.id)!;
  assert.equal(tx.amount, paid.amount);
  assert.equal(tx.ledgerCode, "5100");
  assert.equal(
    sel.payoutState(sel.landlordStatement(getDb(), landlord.id, "2026-12"))
      .state,
    "paid",
  );
  await assert.rejects(api.payPayout(payout.id), /already paid/);

  // A small partial payout within Finance's own limit is approved at once.
  const other = getDb().landlords.find(
    (l) =>
      sel.landlordStatement(getDb(), l.id, "2026-12").remaining > 1_000_000 &&
      l.id !== landlord.id,
  )!;
  await assert.rejects(
    api.requestPayout({
      landlordId: other.id,
      period: "2026-12",
      amount: 1_000_000,
      method: "momo",
    }),
    /reason/,
  );
  const small = await api.requestPayout({
    landlordId: other.id,
    period: "2026-12",
    amount: 1_000_000,
    method: "momo",
    note: "Advance",
  });
  assert.equal(small.payout.status, "approved");
});

test("maintenance: report → assign → close with cost → landlord statement deduction", async () => {
  const { as, api, getDb, sel } = await setup();
  as("Jean Bosco Habimana");
  const property = getDb().properties[0]!;
  const before = sel.landlordStatement(getDb(), property.landlordId, "2026-12");
  await assert.rejects(
    api.reportIssue({
      propertyId: "",
      category: "plumbing",
      priority: "high",
      title: "x",
    }),
    /Choose a property/,
  );
  const { ticket } = await api.reportIssue({
    propertyId: property.id,
    category: "plumbing",
    priority: "high",
    title: "Leaking shower",
  });
  assert.equal(ticket.status, "open");
  await assert.rejects(
    api.moveTicket(ticket.id, "in-progress"),
    /Assign someone/,
  );
  const people = (await api.listTickets()).people;
  await api.updateTicket(ticket.id, { assigneeId: people[0]!.id });
  await api.moveTicket(ticket.id, "in-progress");
  await assert.rejects(
    api.closeTicket(ticket.id, { cost: 900_000, chargeTo: "landlord" }),
    /limit/,
  );
  const closed = await api.closeTicket(ticket.id, {
    cost: 150_000,
    chargeTo: "landlord",
    vendor: "AquaFix Plumbing",
  });
  assert.equal(closed.landlord?.id, property.landlordId);
  const after = sel.landlordStatement(getDb(), property.landlordId, "2026-12");
  assert.equal(after.expensesTotal - before.expensesTotal, 150_000);
  assert.equal(before.owed - after.owed, 150_000);
  assert.ok(
    getDb().bills.some((b) => b.source?.id === ticket.id && b.net === 150_000),
  );
});

test("sale: stage guards → completed creates an outstanding commission → mark received", async () => {
  const { as, api, getDb, sel } = await setup();
  as("Jean Bosco Habimana");
  const listed = getDb().deals.find((d) => d.stage === "listed")!;
  await assert.rejects(
    api.moveDealStage(listed.id, "under-contract"),
    /Offer first/,
  );
  await assert.rejects(
    api.moveDealStage(listed.id, "offer", {
      buyer: "Kevin N",
      offerAmount: 0,
      offerExpires: "2027-01-10",
    }),
    /can't be 0/,
  );
  await api.moveDealStage(listed.id, "offer", {
    buyer: "Kevin N",
    offerAmount: listed.price - 1_000_000,
    offerExpires: "2027-01-10",
  });
  await assert.rejects(
    api.moveDealStage(listed.id, "under-contract", {
      agreedPrice: listed.price,
    }),
    /sale agreement/,
  );
  await api.moveDealStage(listed.id, "under-contract", {
    agreedPrice: listed.price,
    agreementDocument: "agreement.pdf",
  });
  await assert.rejects(
    api.moveDealStage(listed.id, "completed", {
      titleTransferOn: "2026-12-20",
    }),
    /Buyer still owes/,
  );
  const bp = await api.recordBuyerPayment(listed.id, listed.price, "FT1");
  // Buyer money is held for the seller: posted as a liability (2610), not income.
  const held = getDb().transactions.find((t) => t.ref === bp.receipt)!;
  assert.equal(held.amount, listed.price);
  assert.equal(held.ledgerCode, "2610");
  assert.equal(held.direction, "in");
  assert.deepEqual(held.source, { type: "deal", id: listed.id });
  const { commission } = await api.moveDealStage(listed.id, "completed", {
    titleTransferOn: "2026-12-20",
  });
  assert.equal(
    commission!.amount,
    Math.round((listed.price * listed.commissionBps) / 10_000),
  );
  const ledger = sel.commissionLedger(getDb(), ["2026-12"]);
  assert.equal(
    ledger.find((r) => r.commissionId === commission!.id)!.status,
    "outstanding",
  );
  as("Diane Kamanzi");
  await api.markCommissionReceived(commission!.id, {
    date: "2026-12-21",
    method: "bank",
    reference: "FT99",
  });
  assert.equal(
    sel
      .commissionLedger(getDb(), ["2026-12"])
      .find((r) => r.commissionId === commission!.id)!.status,
    "received",
  );
  assert.ok(
    getDb().transactions.some(
      (t) =>
        t.ledgerCode === "4010" &&
        t.amount === commission!.amount &&
        t.date === "2026-12-21",
    ),
  );
});

test("seed: leases ending soon are spread over several dates", async () => {
  const { getDb } = await setup();
  const { leasesExpiring } = await import("../selectors/real-estate.ts");
  const ends = new Set(leasesExpiring(getDb(), 60).map((l) => l.end));
  assert.ok(ends.size >= 4, `distinct end dates: ${[...ends].join(", ")}`);
});
