import assert from "node:assert/strict";
import { test } from "node:test";
import { periodLabel, periodRange, shiftPeriod } from "./period.ts";

test("period ranges", () => {
  assert.deepEqual(periodRange({ grain: "month", anchor: "2026-02" }), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(periodRange({ grain: "quarter", anchor: "2026-11" }), { from: "2026-10-01", to: "2026-12-31" });
  assert.deepEqual(periodRange({ grain: "year", anchor: "2026-12" }), { from: "2026-01-01", to: "2026-12-31" });
  assert.deepEqual(periodRange({ grain: "custom", anchor: "2026-12", from: "2026-12-01", to: "2026-12-21" }), { from: "2026-12-01", to: "2026-12-21" });
});

test("shift across year ends and labels", () => {
  assert.equal(shiftPeriod({ grain: "month", anchor: "2026-12" }, 1).anchor, "2027-01");
  assert.equal(shiftPeriod({ grain: "quarter", anchor: "2026-02" }, -1).anchor, "2025-11");
  assert.equal(periodLabel({ grain: "quarter", anchor: "2025-11" }), "Q4 2025");
  assert.equal(periodLabel({ grain: "month", anchor: "2026-12" }), "Dec 2026");
  assert.equal(periodLabel({ grain: "custom", anchor: "2026-12", from: "2026-12-01", to: "2026-12-21" }), "1 Dec – 21 Dec 2026");
});
