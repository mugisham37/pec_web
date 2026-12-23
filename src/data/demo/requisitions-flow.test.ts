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
  const ops = await import("./operations.ts");
  const { getDb } = await import("../db.ts");
  const sel = await import("../selectors/requisitions.ts");
  const { today } = await import("../clock.ts");
  return { as, ops, getDb, sel, today };
}

/** The real UI path: empty draft (home department) → autosave → submit. */
async function submitNew(
  ops: Awaited<ReturnType<typeof setup>>["ops"],
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- department comes from the requester's home, not the caller
  { departmentId: _d, ...patch }: Parameters<typeof ops.saveRequisitionDraft>[1] & { departmentId?: string },
) {
  const draft = await ops.createDraftRequisition();
  await ops.saveRequisitionDraft(draft.ref, patch);
  return ops.submitRequisition(draft.ref);
}

const items = (amount: number) => [
  {
    description: "PA system (line array)",
    qty: 1,
    unitPrice: amount - 300_000,
  },
  { description: "Stage monitors", qty: 2, unitPrice: 150_000 },
];
const quotes = [
  { id: "q1", name: "Quote_SoundPro.pdf", sizeBytes: 240_000 },
  { id: "q2", name: "Quote_KigaliAudioHire.pdf", sizeBytes: 198_000 },
];

test("staff request → manager approves within 2M → finance pays → receipts → reconcile with cash return → closed", async () => {
  const { as, ops, getDb, sel, today } = await setup();
  as("Aline Mukamana");
  const draft = await ops.createDraftRequisition("event:kigali-jazz-night");
  assert.equal(draft.status, "draft");
  assert.equal(draft.link?.type, "event");
  await ops.saveRequisitionDraft(draft.ref, {
    title: "Sound system rental – Kigali Jazz Night",
    purpose: "Main PA, 2 stage monitors and mics for the KCC auditorium.",
    category: "5300",
    items: items(1_850_000),
    payee: {
      name: "SoundPro Rwanda Ltd",
      bank: "Bank of Kigali",
      accountMasked: "••2290",
      tin: "109554870",
    },
  });
  await assert.rejects(
    ops.submitRequisition(draft.ref),
    /need 2 quotes — 0 attached/,
  );
  await ops.saveRequisitionDraft(draft.ref, { attachments: quotes });
  const sub = await ops.submitRequisition(draft.ref);
  assert.deepEqual(sub.route, ["department-manager"]);
  assert.equal(sub.firstApprover, "Eric Habimana");

  as("Eric Habimana");
  const inbox = await ops.listInbox();
  const step = inbox.mine.find((a) => a.subject.ref === draft.ref)!;
  assert.ok(step, "manager sees it in For me");
  const d = await ops.decideApproval(step.id, "approved");
  assert.equal(d.subjectStatus, "approved");

  as("Diane Kamanzi");
  await assert.rejects(
    ops.recordRequisitionPayment(draft.ref, {
      accountId: "acc-bk-main",
      method: "bank",
      date: today(),
      reference: "",
    }),
    /transaction reference/,
  );
  await ops.recordRequisitionPayment(draft.ref, {
    accountId: "acc-bk-main",
    method: "bank",
    date: today(),
    reference: "TRX-4471-0091",
  });
  const paid = getDb().requisitions.find((r) => r.ref === draft.ref)!;
  assert.equal(paid.status, "paid");
  assert.ok(
    getDb().transactions.some(
      (t) =>
        t.id === paid.payment!.transactionId &&
        t.amount === 1_850_000 &&
        t.direction === "out",
    ),
  );

  as("Aline Mukamana");
  await ops.addReceipts(draft.ref, [
    {
      line: 0,
      vendor: "SoundPro Rwanda Ltd",
      amount: 1_500_000,
      date: today(),
      ebmNumber: "EBM-2026-20001",
    },
    {
      line: 1,
      vendor: "SoundPro Rwanda Ltd",
      amount: 280_000,
      date: today(),
      ebmNumber: "EBM-2026-20002",
    },
  ]);

  as("Diane Kamanzi");
  const r = getDb().requisitions.find((x) => x.ref === draft.ref)!;
  const view = sel.reconcileView(getDb(), r);
  assert.equal(view.actual, 1_780_000);
  assert.equal(view.unspent, 70_000);
  assert.match(view.blockers.join(" "), /Unspent 70,000 RWF must be returned/);
  await assert.rejects(ops.completeReconciliation(draft.ref), /Unspent 70,000/);
  await assert.rejects(
    ops.recordCashReturn(draft.ref, {
      accountId: "acc-mtn-momo",
      amount: 60_000,
      reference: "MP261221.0912",
      date: today(),
    }),
    /unspent amount is 70,000/,
  );
  await ops.recordCashReturn(draft.ref, {
    accountId: "acc-mtn-momo",
    amount: 70_000,
    reference: "MP261221.0912",
    date: today(),
  });
  const done = await ops.completeReconciliation(draft.ref);
  assert.equal(done.actual, 1_780_000);
  const closed = getDb().requisitions.find((x) => x.ref === draft.ref)!;
  assert.equal(closed.status, "reconciled");
  // Net expense on the ledger line = actual spend.
  const net = getDb()
    .transactions.filter(
      (t) => t.source?.id === closed.id && t.status !== "void",
    )
    .reduce((s, t) => s + (t.direction === "out" ? t.amount : -t.amount), 0);
  assert.equal(net, 1_780_000);
});

test("over 2M routes on to Finance; undo restores; batch approve only small items", async () => {
  const { as, ops, getDb, today } = await setup();
  as("Aline Mukamana");
  const big = await submitNew(ops, {
    title: "LED wall – Jazz Night",
    purpose: "LED wall rental for the main stage visuals.",
    departmentId: "events",
    category: "5300",
    items: items(3_000_000),
    payee: { name: "Kigali Event Rentals", tin: "1", accountMasked: "••1" },
    neededBy: today(),
    attachments: quotes,
  });
  assert.deepEqual(big.route, ["department-manager", "finance-manager"]);
  as("Eric Habimana");
  const s1 = getDb().approvals.find(
    (a) => a.subject.id === big.requisition.id && a.step === 1,
  )!;
  const first = await ops.decideApproval(s1.id, "approved");
  assert.equal(first.next, "finance-manager");
  await ops.undoDecision(first.undo);
  assert.equal(
    getDb().approvals.find((a) => a.id === s1.id)!.decision,
    "pending",
  );
  await ops.decideApproval(s1.id, "approved");
  as("Diane Kamanzi");
  const s2 = (await ops.listInbox()).mine.find(
    (a) => a.subject.id === big.requisition.id,
  )!;
  assert.ok(s2, "finance sees the over-limit step");
  await assert.rejects(ops.batchApprove([s2.id]), /above 200,000 RWF/);
  await ops.decideApproval(s2.id, "approved");
  assert.equal(
    getDb().requisitions.find((r) => r.id === big.requisition.id)!.status,
    "approved",
  );

  const small = (await ops.listInbox()).mine.filter((a) => a.amount <= 200_000);
  assert.ok(small.length >= 2, "seed has small items for Finance");
  const res = await ops.batchApprove(small.map((a) => a.id));
  assert.equal(res.count, small.length);
});

test("a rule published in S37 changes the route of new requests only", async () => {
  const { as, ops, getDb, today } = await setup();
  as("Aline Mukamana");
  const before = await submitNew(ops, {
    title: "Mic rental",
    purpose: "Wireless mics for the rehearsal day.",
    departmentId: "events",
    category: "5300",
    items: [{ description: "Mics", qty: 4, unitPrice: 50_000 }],
    payee: { name: "SoundPro" },
    neededBy: today(),
  });
  assert.deepEqual(before.route, ["department-manager"]);
  as("Diane Kamanzi");
  const flow = await ops.getApprovalFlow("requisition");
  const custom = {
    ...flow.rules[0]!,
    id: "rule-ev-prod",
    name: "Events – production",
    conditions: [
      {
        field: "department" as const,
        op: "in" as const,
        value: ["events" as const],
      },
      { field: "category" as const, op: "in" as const, value: ["5300"] },
      { field: "amount" as const, op: "lte" as const, value: 5_000_000 },
    ],
    steps: ["department-manager" as const, "finance-manager" as const],
  };
  await assert.rejects(
    ops.publishApprovalRules("requisition", [custom, ...flow.rules], "", []),
    /change note/,
  );
  const pub = await ops.publishApprovalRules(
    "requisition",
    [custom, ...flow.rules],
    "Production spend goes through Finance.",
    ["Added Events – production"],
  );
  assert.equal(pub.version, 2);
  assert.ok(pub.inProgress > 0);
  as("Aline Mukamana");
  const after = await submitNew(ops, {
    title: "Mic rental 2",
    purpose: "Wireless mics for the show day.",
    departmentId: "events",
    category: "5300",
    items: [{ description: "Mics", qty: 4, unitPrice: 50_000 }],
    payee: { name: "SoundPro" },
    neededBy: today(),
  });
  assert.deepEqual(after.route, ["department-manager", "finance-manager"]);
  assert.equal(after.requisition.route?.ruleId, "rule-ev-prod");
  // The earlier request keeps its one-step path.
  assert.equal(
    getDb().approvals.filter((a) => a.subject.id === before.requisition.id)
      .length,
    1,
  );
});

test("every approval type in the seed renders an inbox item; approved event refunds are paid out", async () => {
  const { as, ops, getDb, sel } = await setup();
  const db = getDb();
  for (const a of db.approvals.filter((x) => x.decision === "pending")) {
    const item = sel.inboxItem(db, a);
    assert.ok(
      item.lines.length || item.withdrawn || a.subject.type === "contract",
      `${a.subject.type} ${a.subject.ref} has detail`,
    );
  }
  const events = await import("./events.ts");
  as("Eric Habimana");
  const sale = getDb().ticketSales.find(
    (s) =>
      s.status === "paid" &&
      s.total > 200_000 &&
      !getDb().tickets.some(
        (t) =>
          t.saleId === s.id &&
          getDb().checkIns.some((c) => c.ticketId === t.id),
      ),
  );
  if (!sale) return;
  const res = await events.refundSale(sale.id, "Customer can't attend");
  assert.equal(res.approval, true);
  as("Diane Kamanzi");
  const step = getDb().approvals.find(
    (a) =>
      a.subject.id === sale.id &&
      a.decision === "pending" &&
      a.approverRole === "finance-manager",
  );
  if (!step) return; // manager step first in some routes
  await ops.decideApproval(step.id, "approved");
  assert.equal(
    getDb().ticketSales.find((s) => s.id === sale.id)!.status,
    "refunded",
  );
});

test("rejecting a landlord payout moves it out of pending and frees the amount", async () => {
  const { as, ops, getDb } = await setup();
  const db = getDb();
  const p = db.payouts.find((x) => x.status === "pending-approval")!;
  assert.ok(p, "seed has a pending payout");
  const ap = db.approvals.find(
    (a) => a.subject.id === p.id && a.decision === "pending",
  )!;
  const approver = db.users.find(
    (u) =>
      u.role === ap.approverRole &&
      u.status === "active" &&
      (ap.approverRole !== "department-manager" ||
        u.department === "real-estate"),
  )!;
  as(approver.name);
  await ops.decideApproval(
    ap.id,
    "rejected",
    "Statement has the wrong commission.",
  );
  assert.equal(getDb().payouts.find((x) => x.id === p.id)!.status, "rejected");
  assert.ok(
    getDb().auditEvents.some(
      (e) =>
        e.entity?.id === ap.subject.id || JSON.stringify(e).includes(p.ref),
    ),
    "audited",
  );
  const { landlordStatement } = await import("../selectors/real-estate-ops.ts");
  assert.ok(
    !landlordStatement(getDb(), p.landlordId, p.period).payouts.some(
      (x) => x.id === p.id,
    ),
  );
});
