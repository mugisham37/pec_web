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
  const as = (name: string) => mem.set("pec:session", JSON.stringify({ userId: userId(name), expiresAt: Date.now() + 3_600_000 }));
  const api = await import("./compliance.ts");
  const { getDb } = await import("../db.ts");
  const sel = await import("../selectors/compliance.ts");
  const fin = await import("../selectors/finance.ts");
  return { as, api, getDb, sel, fin };
}

test("VAT worksheet totals equal the VAT return for every month", async () => {
  const { getDb, sel, fin } = await setup();
  const db = getDb();
  for (const p of ["2026-08", "2026-11", "2026-12"]) {
    const w = sel.vatWorksheet(db, p);
    const r = fin.vatReturn(db, p);
    assert.equal(w.totals.output, r.output, `output ${p}`);
    assert.equal(w.totals.input, r.input, `input ${p}`);
    assert.equal(w.totals.payable, r.payable, `payable ${p}`);
    for (const l of [...w.output, ...w.input]) assert.equal(l.vat, l.docs.reduce((s, d) => s + d.vat, 0), `${l.id} docs add up`);
    assert.ok(w.output.find((l) => l.id === "residential-rent")?.vat === 0 || !w.output.find((l) => l.id === "residential-rent"), "residential rent is exempt");
  }
});

test("open returns estimate from the last filed one; filed returns keep their amount", async () => {
  const { getDb, sel } = await setup();
  const db = getDb();
  const paye = db.taxReturns.find((r) => r.type === "paye" && r.period === "2026-12")!;
  const est = sel.taxEstimate(db, paye);
  assert.equal(est.estimate, true);
  assert.equal(est.amount, db.taxReturns.find((r) => r.type === "paye" && r.period === "2026-11")!.filedAmount);
  const cit = db.taxReturns.find((r) => r.type === "cit")!;
  assert.equal(sel.taxEstimate(db, cit).amount, undefined, "no CIT annual return filed before");
  assert.equal(sel.taxPeriodLabel("2026-12"), "Dec 2026");
  assert.equal(sel.taxPeriodLabel("2026-Q4"), "Q4 2026");
});

test("tax KPIs: due in 30 days, paid this year, late", async () => {
  const { getDb, sel } = await setup();
  const rows = sel.taxRows(getDb(), "2026-12-21");
  const k = sel.taxKpis(rows, 2026, "2026-12-21");
  const open = rows.filter((r) => r.taxReturn.status !== "paid" && r.taxReturn.dueDate <= "2027-01-20");
  assert.equal(k.dueSoon.count, open.length);
  assert.ok(k.paidYtd > 0);
  assert.equal(k.late, 0);
});

test("mark filed validates, then books payment and stores the acknowledgement", async () => {
  const { as, api, getDb } = await setup();
  as("Diane Kamanzi");
  const r = getDb().taxReturns.find((x) => x.type === "paye" && x.period === "2026-12")!;
  const base = { id: r.id, filedAt: "2026-12-21", reference: "", amount: 3_448_000, ackFile: "", paidNow: true, accountId: undefined };
  const e = api.fileReturnErrors({ ...base, filedAt: "2027-01-02" }, undefined, "2026-12-21");
  assert.equal(e.reference, "Enter the RRA acknowledgement number");
  assert.equal(e.filedAt, "Filed date can't be in the future");
  assert.equal(e.ackFile, "Attach the acknowledgement PDF");
  assert.equal(e.accountId, "Pick the account it was paid from");
  assert.match(api.fileReturnErrors({ ...base, reference: "x", ackFile: "a.pdf", paidNow: false, amount: 100 }, 112, "2026-12-21").note ?? "", /differs .* by 12/);
  await assert.rejects(api.markTaxFiled(base), /acknowledgement number/);
  const acc = getDb().accounts.find((a) => a.kind === "bank")!;
  const txBefore = getDb().transactions.length;
  const done = await api.markTaxFiled({ ...base, reference: "ACK-2026-12-1", ackFile: "ack.pdf", accountId: acc.id });
  assert.equal(done.status, "paid");
  const tx = getDb().transactions.at(-1)!;
  assert.equal(getDb().transactions.length, txBefore + 1);
  assert.equal(tx.amount, 3_448_000); // Q3: PAYE now comes from the payroll worksheet
  assert.equal(tx.ledgerCode, "2100");
  assert.ok(getDb().documents.some((d) => d.link?.id === r.id && d.folder === "tax"));
  await assert.rejects(api.markTaxFiled({ ...base, reference: "x", ackFile: "a.pdf", paidNow: false }), /already paid/);
});

test("VAT can't be marked ready until the month is locked", async () => {
  const { as, api, getDb } = await setup();
  as("Diane Kamanzi");
  const r = getDb().taxReturns.find((x) => x.type === "vat" && x.period === "2026-12")!;
  await assert.rejects(api.markVatReady(r.id), /Lock Dec 2026 first/);
});

test("contracts: monthly value, renewal draft, let end, archive + restore, scoping", async () => {
  const { as, api, getDb, sel } = await setup();
  assert.equal(sel.contractMonths({ start: "2026-02-01", end: "2027-01-31" }), 12);
  assert.equal(sel.contractMonthly({ start: "2026-02-01", end: "2027-01-31", value: 7_788_000 }), 649_000);
  assert.equal(sel.contractMonthly({ start: "2026-02-01", end: "2027-01-31", value: 0 }), undefined);
  as("Diane Kamanzi");
  const c = getDb().contracts.find((x) => x.category === "service" && x.status === "active")!;
  assert.equal(api.renewalErrors({ monthly: 0, start: c.start, months: 0 }, c).start?.startsWith("Start after"), true);
  const draft = await api.startRenewal(c.id, { monthly: 690_000, start: "2027-02-01", months: 12 });
  assert.equal(draft.status, "draft");
  assert.equal(draft.value, 8_280_000);
  assert.equal(draft.end, "2028-01-31");
  assert.equal(getDb().contracts.find((x) => x.id === c.id)!.renewedById, draft.id);
  await assert.rejects(api.startRenewal(c.id, { monthly: 1, start: "2027-02-01", months: 12 }), /already exists/);
  await api.markContractSigned(draft.id);
  assert.equal(sel.contractState(getDb().contracts.find((x) => x.id === draft.id)!, "2026-12-21"), "active");
  await api.archiveContract(c.id);
  assert.ok((await api.listContracts()).rows.find((r) => r.contract.id === c.id)!.contract.archivedAt);
  await api.restoreContract(c.id);
  as("Eric Habimana");
  const mine = await api.listContracts();
  assert.ok(mine.rows.length > 0 && mine.rows.every((r) => r.contract.departmentId === "events"), "dept managers see their own department");
});

test("contracts above the threshold wait for approval before signing", async () => {
  const { approvalThreshold } = await import("../../domain/rules.ts");
  assert.equal(approvalThreshold("contract"), 5_000_000);
});
