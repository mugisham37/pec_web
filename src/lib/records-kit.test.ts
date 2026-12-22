import { test } from "node:test";
import assert from "node:assert/strict";
import { highlightParts } from "./highlight.ts";
import {
  bandIssues,
  bandTax,
  dayGroupLabel,
  groupRuns,
  payableTotal,
  sortByIssue,
  type TaxBand,
} from "./records-kit.ts";

test("highlightParts marks every query word, case-insensitive, merged", () => {
  assert.deepEqual(highlightParts("Kigali Stage Co", "kigali stage"), [
    { text: "Kigali", match: true },
    { text: " ", match: false },
    { text: "Stage", match: true },
    { text: " Co", match: false },
  ]);
  assert.deepEqual(highlightParts("abcd", "abc bcd"), [{ text: "abcd", match: true }]);
  assert.deepEqual(highlightParts("<b>x</b>", ""), [{ text: "<b>x</b>", match: false }]);
  assert.deepEqual(highlightParts("Diane", "zz"), [{ text: "Diane", match: false }]);
  assert.deepEqual(highlightParts("", "a"), []);
});

test("dayGroupLabel", () => {
  // Kigali is UTC+2: 22:30Z on the 20th is already the 21st there.
  const now = new Date("2026-12-21T13:00:00Z");
  assert.equal(dayGroupLabel("2026-12-20T22:30:00Z", now), "Today · Monday 21 Dec 2026");
  assert.equal(dayGroupLabel("2026-12-20T21:59:00Z", now), "Yesterday · Sunday 20 Dec 2026");
  assert.equal(dayGroupLabel("2026-12-18T08:00:00Z", now), "Friday 18 Dec 2026");
});

test("groupRuns keeps order", () => {
  const g = groupRuns([1, 1, 2, 1], String);
  assert.deepEqual(g.map((x) => [x.label, x.rows.length]), [["1", 2], ["2", 1], ["1", 1]]);
});

test("payableTotal never adds the late-penalty estimate", () => {
  assert.equal(payableTotal([{ amount: 324_000 }, { amount: 144_000 }, { amount: 100_000, estimate: true }]), 468_000);
});

test("sortByIssue lists errors first, stable", () => {
  const rows = [
    { id: "a" },
    { id: "b", s: "warning" as const },
    { id: "c", s: "error" as const },
    { id: "d", s: "error" as const },
    { id: "e", s: "fixed" as const },
  ];
  assert.deepEqual(sortByIssue(rows, (r) => ("s" in r ? r.s : undefined)).map((r) => r.id), ["c", "d", "b", "e", "a"]);
});

const rwanda: TaxBand[] = [
  { lower: 0, upper: 60_000, rate: 0 },
  { lower: 60_000, upper: 100_000, rate: 0.1 },
  { lower: 100_000, upper: 200_000, rate: 0.2 },
  { lower: 200_000, upper: null, rate: 0.3 },
];

test("bandTax: PAYE for 1,200,000 gross is 324,000", () => {
  assert.equal(bandTax(1_200_000, rwanda), 324_000);
  assert.equal(bandTax(50_000, rwanda), 0);
});

test("bandIssues", () => {
  assert.deepEqual(bandIssues(rwanda), {});
  const gap = rwanda.map((b, i) => (i === 2 ? { ...b, lower: 120_000 } : b));
  assert.match(bandIssues(gap)[2]!, /Starts at 100000/);
  assert.match(bandIssues([{ lower: 0, upper: null, rate: 0 }, { lower: 5, upper: null, rate: 0.1 }])[1]!, /Starts at/);
  assert.match(bandIssues([{ lower: 0, upper: 10, rate: 2 }])[0]!, /Rate/);
});
