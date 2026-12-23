import { test } from "node:test";
import assert from "node:assert/strict";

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
  const fin = await import("./finance.ts");
  const { getDb } = await import("../db.ts");
  const sel = await import("../selectors/finance-views.ts");
  const base = await import("../selectors/finance.ts");
  return { as, fin, getDb, sel, base };
}

test("transfer fee: bank → MoMo costs 1,500, other moves are free", async () => {
  const { sel } = await setup();
  assert.equal(sel.transferFee({ kind: "bank" }, { kind: "momo" }), 1_500);
  assert.equal(sel.transferFee({ kind: "momo" }, { kind: "bank" }), 0);
  assert.equal(sel.transferFee({ kind: "bank" }, { kind: "bank" }), 0);
});

test("budget status thresholds use spent + committed", async () => {
  const { sel } = await setup();
  assert.equal(sel.budgetStatus(0.79), "on-track");
  assert.equal(sel.budgetStatus(0.8), "warning");
  assert.equal(sel.budgetStatus(0.999), "warning");
  assert.equal(sel.budgetStatus(1), "over");
  const o = sel.budgetOverview((await setup()).getDb(), 2026);
  for (const r of o.rows) {
    assert.equal(r.remaining, r.budget - r.spent - r.committed);
    assert.equal(
      r.budget,
      r.lines.reduce((s, l) => s + l.budget, 0),
    );
  }
});

test("split, invoice and bill validation", async () => {
  const { fin } = await setup();
  const p = (amount: number) => ({
    amount,
    ledgerCode: "5800",
    departmentId: "admin" as const,
  });
  assert.match(
    fin.splitErrors(300_000, [p(200_000), p(80_000)])!,
    /add up to 300,000 RWF \(currently 280,000\)/,
  );
  assert.equal(fin.splitErrors(300_000, [p(200_000), p(100_000)]), undefined);
  const inv = {
    customer: { name: "" },
    departmentId: "events" as const,
    lines: [
      {
        id: "l",
        description: "Stand",
        quantity: 1,
        unitPrice: 10.5,
        vat: "standard" as const,
      },
    ],
    issueDate: "2026-12-21",
    dueDate: "2026-12-20",
  };
  const e = fin.invoiceIssueErrors(inv);
  assert.equal(e.customer, "Choose who to bill.");
  assert.equal(e.line0, "Unit price must be a whole number of RWF.");
  assert.equal(e.dueDate, "Due date can't be before the invoice date.");
  assert.equal(
    fin.billErrors({
      supplierName: "X",
      supplierRef: "",
      billDate: "2026-12-18",
      dueDate: "2026-12-24",
      net: 550_000,
      vat: 99_000,
      ledgerCode: "5200",
    }).supplierRef,
    "Bill number is required.",
  );
});

test("P&L by department adds up to the plain P&L", async () => {
  const { sel, base, getDb } = await setup();
  const db = getDb();
  const cur = { from: "2026-12-01", to: "2026-12-21" };
  const p = sel.pnlByDepartment(db, cur, {
    from: "2026-11-01",
    to: "2026-11-30",
  });
  const plain = base.profitAndLoss(db, cur.from, cur.to);
  assert.equal(p.revenue.total, plain.income);
  assert.equal(p.costs.total, plain.expenses);
  assert.equal(p.net.total, plain.net);
  assert.equal(
    p.net.total,
    Object.values(p.net.values).reduce((s, v) => s + v, 0),
  );
});

test("match → invoice paid, undo restores; categorise needs-category line", async () => {
  const { as, fin, getDb, sel } = await setup();
  as("Jeanne Uwamahoro");
  const tx = getDb().transactions.find(
    (t) => t.reference === "MP261220.1544.K07",
  )!;
  const [best] = sel.matchCandidates(getDb(), tx);
  assert.equal(best?.invoice.ref, "INV-2026-0408");
  assert.ok(best!.confidence >= 90);
  const r = await fin.matchTransaction(tx.id, best!.invoice.id);
  assert.equal(
    getDb().invoices.find((i) => i.ref === "INV-2026-0408")!.status,
    "paid",
  );
  assert.equal(
    getDb().transactions.find((t) => t.id === tx.id)!.status,
    "cleared",
  );
  await fin.undoFinance(r.token);
  assert.equal(
    getDb().invoices.find((i) => i.ref === "INV-2026-0408")!.status,
    "issued",
  );
  const pos = getDb().transactions.find((t) => t.reference === "POS-77120")!;
  await fin.categoriseTransaction(pos.id, {
    ledgerCode: "5800",
    departmentId: "admin",
  });
  assert.equal(
    getDb().transactions.find((t) => t.id === pos.id)!.ledgerCode,
    "5800",
  );
});

test("reconciliation: BK December difference clears after booking the two bank-only lines", async () => {
  const { as, fin, getDb, sel } = await setup();
  as("Jeanne Uwamahoro");
  const bk = getDb().accounts.find((a) => a.slug === "bk-main")!;
  let w = sel.reconWorkspace(getDb(), bk.id, "2026-12");
  assert.equal(w.empty, false);
  if (w.empty) return;
  assert.equal(w.difference, -15_500);
  await assert.rejects(
    fin.finishReconciliation(bk.id, "2026-12"),
    /Difference must be 0/,
  );
  for (const l of w.unmatchedBank)
    await fin.createEntryFromLine(l.id, {
      ledgerCode: "5900",
      departmentId: "finance",
    });
  w = sel.reconWorkspace(getDb(), bk.id, "2026-12");
  assert.equal(!w.empty && w.difference, 0);
  await fin.finishReconciliation(bk.id, "2026-12");
  assert.equal(
    getDb().reconciliations.find(
      (r) => r.accountId === bk.id && r.period === "2026-12",
    )!.status,
    "reconciled",
  );
});

test("transfer bank → MoMo moves the amount plus fee, reverse voids it; locked month refuses", async () => {
  const { as, fin, getDb, base } = await setup();
  as("Diane Kamanzi");
  const db = getDb();
  const bk = db.accounts.find((a) => a.slug === "bk-main")!;
  const mtn = db.accounts.find((a) => a.slug === "mtn-momo")!;
  const before = [
    base.accountBalance(db, bk.id),
    base.accountBalance(db, mtn.id),
  ];
  await assert.rejects(
    fin.transfer({
      fromId: bk.id,
      toId: mtn.id,
      amount: 2_000_000,
      purpose: "",
    }),
    /Add a purpose/,
  );
  const r = await fin.transfer({
    fromId: bk.id,
    toId: mtn.id,
    amount: 2_000_000,
    purpose: "Top up MoMo for weekend refunds",
  });
  assert.equal(r.fee, 1_500);
  assert.equal(base.accountBalance(getDb(), bk.id), before[0]! - 2_001_500);
  assert.equal(base.accountBalance(getDb(), mtn.id), before[1]! + 2_000_000);
  await fin.reverseTransfer(r.transferId);
  assert.equal(base.accountBalance(getDb(), bk.id), before[0]);
  await assert.rejects(
    fin.transfer({
      fromId: bk.id,
      toId: mtn.id,
      amount: 1000,
      purpose: "x",
      date: "2026-11-30",
    }),
    /November 2026 is locked/,
  );
});

test("bill review: within limit approve & pay; over limit routes for approval", async () => {
  const { as, fin, getDb, base } = await setup();
  as("Diane Kamanzi");
  const kcs = getDb().bills.find((b) => b.supplierRef === "KCS-2026-0911")!;
  const bk = getDb().accounts.find((a) => a.slug === "bk-main")!;
  const r = await fin.approveBill(kcs.id, bk.id);
  assert.equal(r.status, "paid");
  assert.equal(getDb().bills.find((b) => b.id === kcs.id)!.status, "paid");
  assert.equal(base.billTotal(kcs), 649_000);
  as("Jeanne Uwamahoro");
  const ggh = getDb().bills.find((b) => b.supplierRef === "GGH-0412")!;
  const r2 = await fin.approveBill(ggh.id, bk.id);
  assert.equal(r2.status, "pending-approval");
  assert.ok(getDb().approvals.some((a) => a.subject.id === ggh.id));
});

test("month close: finance submits, CEO locks only when every task is done", async () => {
  const { as, fin, getDb, sel } = await setup();
  as("Diane Kamanzi");
  await assert.rejects(fin.lockPeriod("2026-12"), /still open/);
  for (const t of sel.MANUAL_CLOSE_TASKS)
    await fin.setCloseTask("2026-12", t.id, true);
  const v = sel.closeView(getDb(), "2026-12");
  assert.equal(
    v.tasks.filter((t) => !t.auto).every((t) => t.status === "done"),
    true,
  );
  as("Patrick Nshuti");
  await assert.rejects(fin.reopenPeriod("2026-12", "x"), /isn't locked/);
});

test("petty-cash count posts the shortage and ticks the task", async () => {
  const { as, fin, getDb, sel, base } = await setup();
  as("Diane Kamanzi");
  const box = getDb().accounts.find((a) => a.kind === "cash")!;
  const before = base.accountBalance(getDb(), box.id);
  const r = await fin.countPettyCash("2026-12", before - 2_000);
  assert.equal(r.diff, -2_000);
  assert.equal(r.note, "short 2,000 posted");
  assert.equal(base.accountBalance(getDb(), box.id), before - 2_000);
  const t = sel.closeView(getDb(), "2026-12").tasks.find((x) => x.id === "petty-cash")!;
  assert.equal(t.status, "done");
  assert.equal(t.detail, "short 2,000 posted");
  await assert.rejects(fin.countPettyCash("2026-12", -1), /counted/);
});

test("department manager lists only their department's users", async () => {
  const { as } = await setup();
  const people = await import("./people.ts");
  as("Eric Habimana");
  const mine = await people.listUsers();
  assert.ok(mine.length > 0 && mine.every((u) => u.department === "events"));
  as("Eric Mugabo");
  assert.ok((await people.listUsers()).some((u) => u.department !== "events"));
});
