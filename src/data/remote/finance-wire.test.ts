import assert from "node:assert/strict";
import { test } from "node:test";
import { wire } from "./finance-wire.ts";

test("money strings become numbers, other strings stay, nulls go", () => {
  assert.deepEqual(wire({ amount: "-1500", reference: "0042", vat: "standard", rec: null, trend: ["1", "2"], lines: [{ vat: "18", values: { events: "5" } }] }), {
    amount: -1500,
    reference: "0042",
    vat: "standard",
    trend: [1, 2],
    lines: [{ vat: 18, values: { events: 5 } }],
  });
});
