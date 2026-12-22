import assert from "node:assert/strict";
import { test } from "node:test";
import { changedKeys, changeSummary } from "./dirty-form.ts";
import { formatDocNumber, patternTokens } from "./number-pattern.ts";

test("formats document numbers", () => {
  const p = { prefix: "inv", sep: "-", year: "YYYY", pad: 4 } as const;
  assert.equal(formatDocNumber(p, 119, 2026), "INV-2026-0119");
  assert.equal(formatDocNumber({ ...p, year: "YY" }, 7, 2026), "INV-26-0007");
  assert.equal(formatDocNumber({ ...p, year: "none" }, 7, 2026), "INV-0007");
  assert.equal(formatDocNumber({ ...p, sep: "" }, 7, 2026), "INV20260007");
  assert.equal(formatDocNumber({ ...p, sep: "/" }, 7, 2026), "INV/2026/0007");
  assert.equal(formatDocNumber({ ...p, prefix: "" }, 7, 2026), "2026-0007");
});

test("sequence overflow never truncates", () => {
  assert.equal(formatDocNumber({ prefix: "PV", sep: "-", year: "none", pad: 4 }, 10000, 2026), "PV-10000");
});

test("pattern tokens carry template and example", () => {
  const t = patternTokens({ prefix: "TRF", sep: "-", year: "YY", pad: 3 }, 5, 2027);
  assert.deepEqual(t.map((x) => x.kind), ["prefix", "sep", "year", "sep", "seq"]);
  assert.deepEqual(t.map((x) => x.example), ["TRF", "-", "27", "-", "005"]);
  assert.equal(t[4]!.text, "000");
});

test("changed keys compare values deeply", () => {
  const saved = { name: "Diane Kamanzi", phone: "+250 788 300 100", tags: ["a"] };
  assert.deepEqual(changedKeys(saved, { ...saved }), []);
  assert.deepEqual(changedKeys(saved, { ...saved, phone: "+250 788 300 120", tags: ["a"] }), ["phone"]);
  assert.deepEqual(changedKeys(saved, { ...saved, tags: ["a", "b"], name: "Eric" }), ["name", "tags"]);
});

test("change summary wording", () => {
  assert.equal(changeSummary([]), "");
  assert.equal(changeSummary(["Phone number"]), "1 unsaved change · Phone number");
  assert.equal(changeSummary(["Phone", "Email"]), "2 unsaved changes · Phone and Email");
  assert.equal(changeSummary(["Phone", "Email", "Address"]), "3 unsaved changes · Phone, Email and 1 more");
});
