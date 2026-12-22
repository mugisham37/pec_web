import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, addMonths, daysBetween, kigaliDate, lastPeriods, periodEnd, today, weekday } from "./clock.ts";

test("today is Monday 21 Dec 2026 in Kigali", () => {
  assert.equal(today(), "2026-12-21");
  assert.equal(weekday(today()), 1);
  assert.equal(kigaliDate("2026-12-20T23:30:00Z"), "2026-12-21");
});

test("date math", () => {
  assert.equal(addDays("2026-12-21", 11), "2027-01-01");
  assert.equal(daysBetween("2026-11-05", "2026-12-21"), 46);
  assert.equal(addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addMonths("2026-12-15", 2), "2027-02-15");
  assert.equal(periodEnd("2026-02"), "2026-02-28");
  assert.deepEqual(lastPeriods(3), ["2026-10", "2026-11", "2026-12"]);
});
