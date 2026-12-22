import { test } from "node:test";
import assert from "node:assert/strict";
import { formatRWF } from "./format.ts";
import { activeHref } from "./nav.ts";
import { formatCompactRWF, formatSignedRWF } from "./format.ts";
import { lineTotals } from "./money.ts";
import { waterfallBars } from "./chart-data.ts";

test("formatRWF", () => {
  assert.equal(formatRWF(1850000), "1,850,000");
  assert.equal(formatRWF(-3420000, true), "-3,420,000 RWF");
  assert.equal(formatRWF(649000.4), "649,000");
});

test("activeHref highlights exactly one row", () => {
  const hrefs = ["/", "/income", "/invoices"];
  assert.equal(activeHref("/", hrefs), "/");
  assert.equal(activeHref("/income/tx-1", hrefs), "/income");
  assert.equal(activeHref("/incomes", hrefs), undefined);
});

test("signed and compact money", () => {
  assert.equal(formatSignedRWF(850000), "+850,000");
  assert.equal(formatSignedRWF(-352000), "−352,000");
  assert.equal(formatCompactRWF(38_600_000), "38.6M");
  assert.equal(formatCompactRWF(850_000), "850K");
});

test("lineTotals rounds VAT per line and skips exempt lines", () => {
  const t = lineTotals([
    { id: "a", description: "", quantity: 3, unitPrice: 1001, vat: "standard" },
    { id: "b", description: "", quantity: 1, unitPrice: 5000, vat: "exempt" },
  ]);
  assert.deepEqual(t, { subtotal: 8003, vat: 541, total: 8544 });
});

test("waterfallBars floats each step on the running total", () => {
  const bars = waterfallBars([
    { label: "Opening", value: 10, total: true },
    { label: "Income", value: 6 },
    { label: "Rent", value: -4 },
    { label: "Closing", value: 0, total: true },
  ]);
  assert.deepEqual(
    bars.map((b) => [b.base, b.value, b.kind]),
    [[0, 10, "total"], [10, 6, "up"], [12, 4, "down"], [0, 12, "total"]],
  );
});

test("formatDelta rounds before signing", async () => {
  const { formatDelta } = await import("./format.ts");
  assert.equal(formatDelta(-0.002), "0%");
  assert.equal(formatDelta(0.004, 1), "+0.4%");
  assert.equal(formatDelta(-0.05), "−5%");
});
