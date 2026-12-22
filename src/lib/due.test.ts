import assert from "node:assert/strict";
import { test } from "node:test";
import { dueState } from "./due.ts";

test("due states", () => {
  assert.deepEqual(dueState("2026-12-18", "2026-12-21"), { tone: "danger", label: "Overdue 3 days", days: -3 });
  assert.equal(dueState("2026-12-21", "2026-12-21").label, "Due today");
  assert.equal(dueState("2026-12-22", "2026-12-21").label, "Due tomorrow");
  assert.equal(dueState("2026-12-28", "2026-12-21").tone, "warning");
  assert.equal(dueState("2027-01-15", "2026-12-21").tone, "neutral");
  assert.equal(dueState("2026-12-20", "2026-12-21").label, "Overdue 1 day");
});
