import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "../seed/index.ts";
import { lastPeriods, periodEnd } from "../clock.ts";
import { balanceSheet, trialBalance } from "./statements.ts";

const db = buildSeed();

test("trial balance: debits equal credits every month end", () => {
  for (const p of lastPeriods(6)) {
    const tb = trialBalance(db, periodEnd(p));
    assert.equal(tb.totals.debit, tb.totals.credit, p);
    assert.ok(tb.rows.length > 5);
  }
});

test("balance sheet: assets = liabilities + equity", () => {
  for (const p of lastPeriods(6)) {
    const b = balanceSheet(db, periodEnd(p));
    assert.equal(b.totals.assets, b.totals.liabilities + b.totals.equity, p);
    assert.ok(b.balanced);
  }
});

test("voided transactions are left out", () => {
  const asOf = periodEnd(lastPeriods(1)[0]);
  const t = db.transactions.find((x) => x.status !== "void" && x.date <= asOf && x.date >= "2026-07-01" && x.ledgerCode === "5400")!;
  const row = (r: ReturnType<typeof trialBalance>) => r.rows.find((x) => x.code === "5400")!;
  const before = row(trialBalance(db, asOf)).debit;
  const after = trialBalance({ ...db, transactions: db.transactions.map((x) => (x.id === t.id ? { ...x, status: "void" as const } : x)) }, asOf);
  assert.ok(after.balanced);
  assert.equal(row(after).debit, before - t.amount);
});
