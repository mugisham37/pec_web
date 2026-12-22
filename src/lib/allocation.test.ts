import assert from "node:assert/strict";
import { test } from "node:test";
import { allocate } from "./allocation.ts";
import { csvCell, csvFileName, toCsv } from "./csv.ts";

const items = [
  { id: "dec", label: "Dec rent", dueDate: "2026-12-05", balance: 450_000 },
  { id: "nov", label: "Nov rent", dueDate: "2026-11-05", balance: 200_000 },
  { id: "paid", label: "Oct rent", dueDate: "2026-10-05", balance: 0 },
];

test("allocates oldest first and skips settled items", () => {
  const a = allocate(500_000, items);
  assert.deepEqual(a.lines.map((l) => [l.id, l.applied, l.remaining]), [["nov", 200_000, 0], ["dec", 300_000, 150_000]]);
  assert.equal(a.applied, 500_000);
  assert.equal(a.credit, 0);
  assert.equal(a.outstanding, 150_000);
});

test("overpayment becomes credit; zero pays nothing", () => {
  assert.equal(allocate(700_000, items).credit, 50_000);
  const z = allocate(0, items);
  assert.equal(z.applied, 0);
  assert.equal(z.outstanding, 650_000);
});

test("rejects negative amounts", () => {
  assert.throws(() => allocate(-1, items), RangeError);
});

test("csv escapes quotes, commas, line breaks and formulas", () => {
  assert.equal(csvCell('Kigali "Heights", Ltd'), '"Kigali ""Heights"", Ltd"');
  assert.equal(csvCell("=SUM(A1)"), "'=SUM(A1)");
  assert.equal(csvCell("-352000"), "-352000");
  assert.equal(csvCell(-352000), "-352000");
  assert.equal(csvCell(null), "");
  const csv = toCsv([{ a: "x", b: 1 }], [{ header: "A", value: (r) => r.a }, { header: "B", value: (r) => r.b }]);
  assert.equal(csv, "A,B\r\nx,1");
  assert.equal(csvFileName("Rent roll — Dec 2026"), "rent-roll-dec-2026.csv");
});
