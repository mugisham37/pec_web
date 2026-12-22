import { test } from "node:test";
import assert from "node:assert/strict";
import { canSaveReceipt, formatTin, matchLine, proofKindOf, receiptCoverage, validateReceipt, vatInside } from "./receipt.ts";

const ctx = { lineAmount: 118_000, paidAt: "2026-12-10", today: "2026-12-21", usedEbm: ["SDC-0001-000001"] };
const fields = (r: Parameters<typeof validateReceipt>[0]) => validateReceipt(r, ctx).map((i) => i.field);

test("a clean EBM receipt passes", () => {
  const issues = validateReceipt({ total: 118_000, date: "2026-12-12", tin: "109887214", ebm: "SDC-0002-123456", vat: 18_000 }, ctx);
  assert.deepEqual(issues, []);
  assert.ok(canSaveReceipt(issues));
});

test("TIN, EBM format and reuse, VAT tolerance, date window, total cap", () => {
  assert.deepEqual(fields({ total: 100_000, date: "2026-12-12", tin: "10988721" }), ["tin"]);
  assert.deepEqual(fields({ total: 100_000, date: "2026-12-12", ebm: "SDC-12-1" }), ["ebm"]);
  assert.deepEqual(fields({ total: 100_000, date: "2026-12-12", ebm: "SDC-0001-000001" }), ["ebm"]);
  assert.equal(vatInside(118_000), 18_000);
  assert.deepEqual(fields({ total: 118_000, date: "2026-12-12", ebm: "SDC-0002-123456", vat: 18_001 }), []);
  const vat = validateReceipt({ total: 118_000, date: "2026-12-12", ebm: "SDC-0002-123456", vat: 18_002 }, ctx);
  assert.deepEqual(vat.map((i) => i.field), ["vat"]);
  assert.ok(canSaveReceipt(vat), "VAT mismatch warns, doesn't block");
  assert.deepEqual(fields({ total: 100_000, date: "2026-12-22" }), ["date"]);
  assert.deepEqual(fields({ total: 100_000, date: "2026-11-09" }), ["date"]);
  assert.deepEqual(fields({ total: 100_000, date: "2026-11-10" }), []);
  assert.deepEqual(fields({ total: 123_900, date: "2026-12-12" }), []);
  assert.deepEqual(fields({ total: 123_901, date: "2026-12-12" }), ["total"]);
  assert.ok(!canSaveReceipt(validateReceipt({ total: 0, date: "2026-12-12" }, ctx)));
});

test("helpers: TIN display, proof kind, line match, coverage", () => {
  assert.equal(formatTin("109887214"), "109 887 214");
  assert.equal(proofKindOf({}), "other");
  assert.equal(proofKindOf({ ebm: "SDC-0002-123456" }), "ebm");
  const lines = [{ index: 0, amount: 50_000 }, { index: 1, amount: 80_000 }, { index: 2, amount: 80_000, matched: true }];
  assert.deepEqual(matchLine(80_000, lines), { index: 1, exact: true });
  assert.deepEqual(matchLine(55_000, lines), { index: 0, exact: false });
  assert.deepEqual(receiptCoverage(200_000, [{ amount: 120_000, status: "accepted" }, { amount: 50_000, status: "rejected" }], 30_000), { covered: 120_000, remaining: 50_000, canSend: false });
  assert.equal(receiptCoverage(100_000, [{ amount: 100_000, status: "submitted" }]).canSend, true);
});
