import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeRwPhone, simulatedOutcome } from "./momo.ts";

test("normalizes Rwandan mobile numbers", () => {
  assert.equal(normalizeRwPhone("0788123456"), "+250 788 123 456");
  assert.equal(normalizeRwPhone("+250 788 123 456"), "+250 788 123 456");
  assert.equal(normalizeRwPhone("250731234567"), "+250 731 234 567");
  assert.equal(normalizeRwPhone("0612345678"), null);
  assert.equal(normalizeRwPhone("07881234"), null);
});

test("simulated push outcomes", () => {
  assert.equal(simulatedOutcome("+250 788 123 450"), "declined");
  assert.equal(simulatedOutcome("+250 788 123 459"), "timeout");
  assert.equal(simulatedOutcome("+250 788 123 456"), "paid");
});
