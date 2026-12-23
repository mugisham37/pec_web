/** Q3: audit log visibility + export, PAYE & RSSB return (books, approval → file → pay), WHT. */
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
  const audit = await import("./audit.ts");
  const tax = await import("./payroll-tax.ts");
  const ops = await import("./operations.ts");
  const { getDb } = await import("../db.ts");
  const { PAYROLL } = await import("../seed/payroll.ts");
  const { MONEY_MODULES, auditModule, verifyChain } =
    await import("../../domain/audit.ts");
  return {
    as,
    userId,
    audit,
    tax,
    ops,
    getDb,
    PAYROLL,
    MONEY_MODULES,
    auditModule,
    verifyChain,
  };
}

test("audit log: scope per role, counted after the cut", async () => {
  const { as, userId, audit, getDb, MONEY_MODULES, auditModule } =
    await setup();
  const total = getDb().auditEvents.length;
  as("Mutoni Sandrine"); // auditor
  const auditor = await audit.listAuditEvents();
  assert.equal(auditor.scope, "all");
  assert.equal(auditor.events.length, total);
  assert.ok(auditor.fullIp);
  as("Diane Kamanzi"); // finance manager
  const fm = await audit.listAuditEvents();
  assert.equal(fm.scope, "money");
  assert.ok(fm.events.length < total);
  assert.ok(
    fm.events.every(
      (e) =>
        MONEY_MODULES.includes(auditModule(e)) ||
        e.actorId === userId("Diane Kamanzi"),
    ),
  );
  assert.ok(
    !fm.events.some(
      (e) =>
        e.action === "permission-change" &&
        e.actorId !== userId("Diane Kamanzi"),
    ),
    "no admin role changes",
  );
  as("Claudine Ingabire"); // department staff
  const staff = await audit.listAuditEvents();
  assert.equal(staff.scope, "own");
  assert.ok(
    staff.events.length > 0 &&
      staff.events.every((e) => e.actorId === userId("Claudine Ingabire")),
  );
  assert.equal(staff.canExport, false);
  await assert.rejects(
    audit.exportAuditCsv(
      staff.events.map((e) => e.id),
      "mine",
    ),
    /own activity/,
  );
  // An event outside the scope can't be opened by id.
  const other = getDb().auditEvents.find(
    (e) => e.actorId !== userId("Claudine Ingabire"),
  )!;
  await assert.rejects(audit.getAuditEvent(other.id), /wasn't found/);
});

test("audit log: read-only API, export is audited and the chain still verifies", async () => {
  const { as, audit, getDb, verifyChain } = await setup();
  for (const k of Object.keys(audit))
    assert.ok(
      !/update|delete|remove|edit/i.test(k),
      `no mutating export: ${k}`,
    );
  as("Eric Mugabo"); // admin
  const before = getDb().auditEvents.length;
  const { events } = await audit.listAuditEvents();
  const r = await audit.exportAuditCsv(
    events.slice(0, 3).map((e) => e.id),
    "test",
  );
  assert.equal(r.emailed, false);
  if (!r.emailed) {
    assert.equal(r.csv.split("\r\n").length, 4);
    assert.match(
      r.csv.split("\r\n")[0]!,
      /^Seq,When,Person,Role,Action,Record,Summary,Module,Risk,IP,Hash$/,
    );
  }
  const db = getDb();
  assert.equal(db.auditEvents.length, before + 1);
  const exp = db.auditEvents.at(-1)!;
  assert.equal(exp.action, "export");
  assert.equal(exp.risk, "medium");
  assert.deepEqual(verifyChain(db.auditEvents), {
    ok: true,
    count: db.auditEvents.length,
  });
  assert.deepEqual(await audit.verifyAuditChain(), {
    ok: true,
    count: db.auditEvents.length,
  });
});

test("PAYE return: totals come from the payroll rules and match the books", async () => {
  const { as, tax, PAYROLL } = await setup();
  as("Jeanne Uwamahoro");
  const nov = await tax.getPayeReturn("2026-11");
  assert.equal(nov.totals.gross, PAYROLL.gross);
  assert.equal(nov.totals.paye, PAYROLL.paye);
  assert.equal(nov.totals.rssbTotal, PAYROLL.rssbTotal);
  assert.equal(
    nov.totals.paye,
    nov.rows.reduce((s, r) => s + r.paye, 0),
  );
  assert.equal(nov.amount, nov.payeAmount + nov.rssbAmount);
  assert.ok(
    nov.books.posted && nov.books.matches,
    "November payroll matches the ledger",
  );
  assert.ok(
    nov.groups.some((g) => g.departmentId === "finance") &&
      nov.groups.some((g) => g.departmentId === "admin"),
    "Finance and Administration are separate",
  );
  assert.deepEqual(
    nov.missingRssb.map((r) => r.name),
    ["Fabrice Nkusi"],
  );
  const jb = nov.rows.find((r) => r.name === "Jean Bosco Habimana")!;
  assert.equal(jb.gross, 900_000);
  assert.equal(jb.paye, 234_000); // 4,000 + 20,000 + 30% × 700,000
});

test("PAYE return: post payroll → accountant sends for approval → FM + CEO approve → file → pay", async () => {
  const { as, tax, ops, getDb } = await setup();
  const period = "2026-12";
  as("Jeanne Uwamahoro"); // accountant
  let v = await tax.getPayeReturn(period);
  assert.equal(v.books.posted, false);
  assert.equal(v.canPayDirect, false);
  await assert.rejects(
    tax.sendPayeForApproval(period),
    /Post Dec 2026 payroll first/,
  );
  await tax.postPayroll(period);
  v = await tax.getPayeReturn(period);
  assert.ok(v.books.matches, "posting makes the books match");
  await assert.rejects(tax.postPayroll(period), /already posted/);
  const sent = await tax.sendPayeForApproval(period, "December run");
  assert.equal(sent.approver, "Diane Kamanzi");
  assert.deepEqual(
    sent.route,
    ["finance-manager", "ceo"],
    "above the 5M finance limit the CEO signs too",
  );
  await assert.rejects(tax.sendPayeForApproval(period), /already waiting/);
  await tax.markPayeFiled(period, {
    reference: "RRA-PAYE-202612-00991",
    filedAt: "2026-12-21",
    ackFile: "ack.pdf",
  });
  await assert.rejects(
    tax.payPayeReturn(period, "acc-bk-main"),
    /waiting for approval/,
  );

  as("Diane Kamanzi");
  v = await tax.getPayeReturn(period);
  assert.equal(
    v.canPayDirect,
    false,
    `${v.amount} is above the finance manager's limit`,
  );
  const step1 = getDb().approvals.find(
    (a) =>
      a.subject.type === "tax-return" &&
      a.subject.id === v.paye!.id &&
      a.step === 1,
  )!;
  await ops.decideApproval(step1.id, "approved");
  assert.equal((await tax.getPayeReturn(period)).approval.state, "pending");
  as("Patrick Nshuti");
  const step2 = getDb().approvals.find(
    (a) =>
      a.subject.type === "tax-return" &&
      a.subject.id === v.paye!.id &&
      a.step === 2,
  )!;
  await ops.decideApproval(step2.id, "approved");
  assert.equal((await tax.getPayeReturn(period)).approval.state, "approved");

  as("Jeanne Uwamahoro");
  const txBefore = getDb().transactions.length;
  const paid = await tax.payPayeReturn(period, "acc-bk-main");
  assert.equal(paid.amount, v.amount);
  const db = getDb();
  const newTx = db.transactions.slice(txBefore);
  assert.deepEqual(newTx.map((t) => t.counterparty).sort(), [
    "RSSB",
    "Rwanda Revenue Authority",
  ]);
  assert.equal(
    newTx.reduce((s, t) => s + t.amount, 0),
    v.amount,
    "penalty estimate is never paid",
  );
  assert.ok(
    db.taxReturns
      .filter(
        (r) => r.period === period && (r.type === "paye" || r.type === "rssb"),
      )
      .every((r) => r.status === "paid"),
  );
  assert.ok(
    db.documents.some((d) =>
      d.name.startsWith("Payment receipt – PAYE & RSSB"),
    ),
  );
  await assert.rejects(
    tax.payPayeReturn(period, "acc-bk-main"),
    /already paid/,
  );
});

test("PAYE: the CEO pays directly; RSSB numbers are validated", async () => {
  const { as, tax } = await setup();
  as("Patrick Nshuti");
  assert.equal(tax.canPayDirect("ceo", 9_000_000), true);
  assert.equal(tax.canPayDirect("finance-manager", 4_000_000), true);
  assert.equal(tax.canPayDirect("finance-manager", 6_000_000), false);
  assert.equal(tax.canPayDirect("accountant", 1), false);
  as("Jeanne Uwamahoro");
  const { userId } = await import("../seed/people.ts");
  await assert.rejects(
    tax.updateEmployeeRssb(userId("Fabrice Nkusi"), "x"),
    /6–12/,
  );
  await tax.updateEmployeeRssb(userId("Fabrice Nkusi"), "rs 001 234 567");
  assert.equal((await tax.getPayeReturn("2026-11")).missingRssb.length, 0);
});

test("WHT return: 15% lines, totals, certificates need a TIN", async () => {
  const { as, tax } = await setup();
  as("Jeanne Uwamahoro");
  const w = await tax.getWhtReturn("2026-11");
  assert.ok(w.lines.length >= 2);
  assert.ok(
    w.lines.every(
      (l) => l.rate === 0.15 && l.withheld === Math.round(l.gross * 0.15),
    ),
  );
  assert.equal(
    w.total,
    w.lines.reduce((s, l) => s + l.withheld, 0),
  );
  assert.equal(w.amount, w.taxReturn.filedAmount ?? w.total);
  const kk = w.lines.find((l) => l.tin)!;
  const um = w.lines.find((l) => !l.tin)!;
  const c = await tax.issueWhtCertificate(kk.id);
  assert.equal(c.existing, false);
  assert.equal((await tax.issueWhtCertificate(kk.id)).existing, true);
  await assert.rejects(tax.issueWhtCertificate(um.id), /no TIN/);
  assert.equal((await tax.getWhtReturn("2026-11")).certificates.length, 1);
});
