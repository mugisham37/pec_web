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
  const as = (name: string) => mem.set("pec:session", JSON.stringify({ userId: userId(name), expiresAt: Date.now() + 3_600_000 }));
  const imports = await import("./imports.ts");
  const setupApi = await import("./setup.ts");
  const db = await import("../db.ts");
  const { verifyChain } = await import("../../domain/audit.ts");
  return { as, imports, setupApi, ...db, verifyChain };
}

test("transactions import goes to the reconciliation inbox; undo removes untouched lines", async () => {
  const { as, imports, getDb, resetDemoData, verifyChain } = await setup();
  resetDemoData();
  as("Diane Kamanzi");
  const before = getDb().transactions.length;
  const job = await imports.importTransactions([{ accountId: "acc-bk-main", date: "2026-12-20", amount: -45_000, description: "MTN airtime" }, { accountId: "acc-bk-main", date: "2026-12-20", amount: 120_000, description: "Deposit" }], "bk-dec.csv");
  assert.equal(getDb().transactions.length, before, "never posted directly");
  assert.equal(getDb().statementLines.filter((l) => job.created.some((c) => c.id === l.id) && !l.matchedTransactionId).length, 2);
  // One line gets matched → kept on undo.
  const { update } = await import("../db.ts");
  update("statementLines", job.created[0].id, { matchedTransactionId: getDb().transactions[0].id });
  const r = await imports.undoImport(job.id);
  assert.deepEqual(r.kept, [job.created[0]]);
  assert.ok(getDb().statementLines.some((l) => l.id === job.created[0].id));
  assert.ok(!getDb().statementLines.some((l) => l.id === job.created[1].id));
  assert.equal(getDb().importJobs.find((j) => j.id === job.id)!.status, "undone");
  await assert.rejects(imports.undoImport(job.id), /already undone/);
  assert.equal(verifyChain(getDb().auditEvents).ok, true, "api audit events extend the chain");
});

test("transactions in a closed month are rejected; staff get 403; undo expires after 24 h", async () => {
  const { as, imports, getDb, resetDemoData } = await setup();
  resetDemoData();
  as("Diane Kamanzi");
  const locked = getDb().monthCloses.find((m) => m.status === "locked")!;
  await assert.rejects(imports.importTransactions([{ accountId: "acc-bk-main", date: `${locked.period}-10`, amount: 1, description: "x" }], "old.csv"), /closed month/);
  await assert.rejects(imports.undoImport("imp-0001"), /24 hours/);
  as("Aline Mukamana");
  await assert.rejects(imports.importTransactions([], "x.csv"), /access/);
});

test("opening balances are set on books start and undo restores them", async () => {
  const { as, imports, getDb, resetDemoData, setCompany } = await setup();
  resetDemoData();
  as("Diane Kamanzi");
  const acc = getDb().accounts.find((a) => a.id === "acc-petty-cash")!;
  // Books start in an open month for this test.
  setCompany((c) => ({ ...c, booksStart: "2026-12-01" }));
  const job = await imports.importOpeningBalances([{ accountId: acc.id, balance: 500_000 }], "opening.csv");
  assert.deepEqual(getDb().accounts.find((a) => a.id === acc.id)!.openingBalance, 500_000);
  assert.equal(getDb().accounts.find((a) => a.id === acc.id)!.openingDate, "2026-12-01");
  await imports.undoImport(job.id);
  assert.equal(getDb().accounts.find((a) => a.id === acc.id)!.openingBalance, acc.openingBalance);
  assert.equal(getDb().accounts.find((a) => a.id === acc.id)!.openingDate, acc.openingDate);
  const locked = getDb().monthCloses.find((m) => m.status === "locked")!;
  setCompany((c) => ({ ...c, booksStart: `${locked.period}-01` }));
  await assert.rejects(imports.importOpeningBalances([{ accountId: acc.id, balance: 1 }], "o.csv"), /closed/);
  as("Eric Habimana");
  await assert.rejects(imports.importOpeningBalances([{ accountId: acc.id, balance: 1 }], "o.csv"), /access/);
});

test("setup: hidden while complete, reset shows it to admin/CEO only, can't complete without required steps", async () => {
  const { as, setupApi, getDb, resetDemoData } = await setup();
  resetDemoData();
  as("Eric Mugabo");
  assert.equal((await setupApi.getSetup()).needsSetup, false);
  await setupApi.resetSetup();
  assert.equal((await setupApi.getSetup()).needsSetup, true);
  as("Diane Kamanzi");
  assert.equal((await setupApi.getSetup()).needsSetup, false, "finance never sees the wizard");
  await assert.rejects(setupApi.resetSetup(), /only view/);
  as("Patrick Nshuti");
  assert.equal((await setupApi.getSetup()).needsSetup, true);
  await assert.rejects(setupApi.completeSetup(), /Finish company and departments/);
  assert.equal(await setupApi.setSetupStep("company", "done"), "departments");
  await setupApi.setSetupStep("departments", "done");
  await setupApi.completeSetup();
  assert.ok(getDb().company.setup?.completedAt);
  await setupApi.updateCompany({ tradingName: "PEC Group" });
  assert.equal(getDb().company.tradingName, "PEC Group");
  assert.ok(getDb().auditEvents.some((e) => e.entity.type === "company" && e.diff?.tradingName));
});
