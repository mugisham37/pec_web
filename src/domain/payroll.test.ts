import { test } from "node:test";
import assert from "node:assert/strict";
import { latePenaltyEstimate, payBreakdown, payeFor, payrollLine, payrollTotals, ratesAt, TAX_RATES_2026, validateBands, whtFor } from "./payroll.ts";

test("PAYE bands at the boundaries", () => {
  assert.equal(payeFor(60_000), 0);
  assert.equal(payeFor(100_000), 4_000);
  assert.equal(payeFor(200_000), 24_000);
  assert.equal(payeFor(450_000), 99_000);
  assert.equal(payeFor(1_200_000), 324_000); // the design's 296,000 is wrong
  assert.equal(payeFor(0), 0);
});

test("RSSB, maternity, hazards and CBHI on 1,200,000", () => {
  const l = payrollLine(1_200_000, TAX_RATES_2026);
  assert.equal(l.pensionEE, 72_000);
  assert.equal(l.pensionER, 72_000);
  assert.equal(l.maternityEE, 3_600);
  assert.equal(l.maternityER, 3_600);
  assert.equal(l.hazardsER, 24_000);
  assert.equal(l.cbhi, 4_002); // 0.5% of (1,200,000 − 324,000 − 72,000 − 3,600) = 4,002
  assert.equal(l.net, 1_200_000 - 324_000 - 72_000 - 3_600 - 4_002);
  assert.equal(l.rssbTotal, 72_000 * 2 + 3_600 * 2 + 24_000 + 4_002);
  assert.deepEqual(TAX_RATES_2026.toConfirm, ["pensionEE", "pensionER"]);
});

test("totals are the sum of lines", () => {
  const t = payrollTotals([{ basic: 1_000_000, allowances: 200_000 }, { basic: 450_000, allowances: 0 }], TAX_RATES_2026);
  assert.equal(t.gross, 1_650_000);
  assert.equal(t.paye, 324_000 + 99_000);
});

test("ratesAt picks the version by date; validateBands", () => {
  const v2 = { ...TAX_RATES_2026, id: "v2", effectiveFrom: "2027-01-01", pensionEE: 0.08 };
  assert.equal(ratesAt([TAX_RATES_2026, v2], "2026-12-31").id, TAX_RATES_2026.id);
  assert.equal(ratesAt([TAX_RATES_2026, v2], "2027-01-01").id, "v2");
  assert.throws(() => ratesAt([v2], "2026-06-01"));
  assert.equal(validateBands(TAX_RATES_2026.payeBands), undefined);
  assert.ok(validateBands([{ upTo: 100, rate: 0 }, { upTo: 50, rate: 0.1 }, { upTo: null, rate: 0.3 }]));
  assert.ok(validateBands([{ upTo: 100, rate: 0 }]));
  assert.ok(validateBands([{ upTo: null, rate: 0 }, { upTo: null, rate: 0.3 }]));
});

test("late penalty is an estimate, never in the Pay amount", () => {
  assert.equal(latePenaltyEstimate(1_000_000, "2026-12-15", "2026-12-15"), 0);
  assert.equal(latePenaltyEstimate(1_000_000, "2026-12-15", "2026-12-21"), 100_000 + 15_000);
  const b = payBreakdown(1_000_000, "2026-11-15", "2026-12-21");
  assert.equal(b.pay, 1_000_000);
  assert.ok(b.penaltyEstimate > 0);
});

test("WHT 15% on supplier services", () => {
  assert.equal(whtFor(1_000_000), 150_000);
  assert.equal(whtFor(333), 50);
  assert.equal(whtFor(1_000_000, 0.05), 50_000);
});
