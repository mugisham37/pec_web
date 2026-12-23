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

async function load() {
  const { userId } = await import("../seed/people.ts");
  const as = (name: string) => mem.set("pec:session", JSON.stringify({ userId: userId(name), expiresAt: Date.now() + 3_600_000 }));
  return {
    as,
    setupApi: await import("./setup.ts"),
    settingsApi: await import("./settings.ts"),
    people: await import("./people.ts"),
    ops: await import("./operations.ts"),
    db: await import("../db.ts"),
    statements: await import("../selectors/statements.ts"),
  };
}

test("S59 setup runs end to end after Reset setup and writes the real stores", async () => {
  const { as, setupApi, settingsApi, people, ops, db, statements } = await load();
  db.resetDemoData();
  as("Eric Mugabo");
  await setupApi.resetSetup();
  assert.equal((await setupApi.getSetup()).next, "company");

  // 1 Company: same API as /settings/company, plus books start.
  const c = db.getDb().company;
  await settingsApi.saveCompanyProfile({ legalName: "PEC Ltd", tradingName: "PEC", tin: "102345678", rdbCode: "", vatRegistered: false, email: "info@pec.rw", phone: "+250 788 300 100", address: c.address });
  await setupApi.updateCompany({ booksStart: "2026-12-01", fiscalYearStart: 1 });
  assert.equal(await setupApi.setSetupStep("company", "done"), "departments");
  await setupApi.setSetupStep("departments", "done");

  // 3 Money: opening balances sit against 3000 Opening balance equity; the trial balance stays balanced.
  await assert.rejects(setupApi.saveAccount({ kind: "bank", name: "", number: "000400-0123456-78", openingBalance: 1 }), /Give the account a name/);
  await assert.rejects(setupApi.saveAccount({ kind: "bank", name: "X", number: "12", openingBalance: 1 }), /6–20 digits/);
  await assert.rejects(setupApi.saveAccount({ kind: "cash", name: "Box", number: "", openingBalance: -5 }), /can't be negative/);
  const bk = await setupApi.saveAccount({ kind: "bank", name: "Bank of Kigali – Main 2", number: "000400-0123456-78", openingBalance: 48_250_000 });
  assert.equal(bk.openingDate, "2026-12-01");
  await assert.rejects(setupApi.saveAccount({ kind: "bank", name: "bank of kigali – main 2", number: "000400-1", openingBalance: 0 }), /already used/);
  const equity = (asOf: string) => statements.trialBalance(db.getDb(), asOf).rows.filter((r) => r.code === "3000");
  const before = equity("2026-12-31")[0]!.credit;
  await setupApi.saveAccount({ kind: "bank", name: "Bank of Kigali – Main 2", number: "000400-0123456-78", openingBalance: 50_000_000 }, bk.id);
  assert.equal(equity("2026-12-31").length, 1, "re-save replaces, never duplicates, the opening entry");
  assert.equal(equity("2026-12-31")[0]!.credit, before + 1_750_000);
  assert.ok(statements.trialBalance(db.getDb(), "2026-12-31").balanced);
  assert.ok(db.getDb().ledgerAccounts.some((l) => l.code === "3000" && l.type === "equity"));
  const gone = await setupApi.removeAccount(bk.id);
  assert.ok(!db.getDb().accounts.some((a) => a.id === bk.id));
  await setupApi.restoreAccount(gone);
  assert.ok(db.getDb().accounts.some((a) => a.id === bk.id));
  await assert.rejects(setupApi.removeAccount("acc-bk-main"), /has transactions/);
  await setupApi.setSetupStep("money", "done");

  // 4 Taxes, 5 Approvals (preset through the S37 rules API), 6 Invite (S54 logic).
  await assert.rejects(setupApi.saveTaxSetup({ vatRegistered: true, paye: true, wht: false, rssbNumber: "12" }), /6–10 digits/);
  await setupApi.saveTaxSetup({ vatRegistered: true, vatFiling: "monthly", paye: true, wht: false, rssbNumber: "1234567" });
  assert.equal(db.getDb().company.vatRegistered, true);
  assert.equal(db.getDb().company.taxes?.rssbNumber, "1234567");
  await setupApi.setSetupStep("taxes", "done");
  await ops.publishApprovalRules("requisition", setupApi.approvalPresetRules("simple"), "Set up during first-run setup", ["preset"]);
  const req = db.getDb().approvalRules.filter((r) => r.subject === "requisition");
  assert.deepEqual(req.map((r) => r.steps), [["ceo"], ["department-manager"]]);
  await setupApi.setSetupStep("approvals", "done");
  const dup = { name: "Aline Mukamana", email: db.getDb().users.find((u) => u.status === "active")!.email, role: "department-staff" as const, department: "events" as const };
  assert.match(people.inviteErrors(dup, db.getDb().users).email ?? "", /already belongs/);
  await people.inviteUser({ name: "Jean Bosco Habimana", email: "jbosco@pec.rw", role: "department-manager", department: "real-estate" });
  // Invite left as todo: completing marks it skipped (Home checklist keeps it).
  await setupApi.completeSetup();
  const s = db.getDb().company.setup!;
  assert.ok(s.completedAt);
  assert.equal(s.steps.invite, "skipped");
  assert.equal((await setupApi.getSetup()).needsSetup, false);
});

test("setup writes are admin/CEO only", async () => {
  const { as, setupApi, db } = await load();
  db.resetDemoData();
  as("Diane Kamanzi");
  await assert.rejects(setupApi.saveAccount({ kind: "cash", name: "Box", number: "", openingBalance: 0 }), /only view|access/);
  await assert.rejects(setupApi.saveTaxSetup({ vatRegistered: true, paye: true, wht: true }), /only view|access/);
});
