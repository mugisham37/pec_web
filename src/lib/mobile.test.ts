import { test } from "node:test";
import assert from "node:assert/strict";
import { confidenceLevel, coverage, errorId, swipeOutcome, waitingLabel, waitingTone } from "./mobile.ts";

test("swipeOutcome", () => {
  assert.equal(swipeOutcome(100, 300), "none");
  assert.equal(swipeOutcome(130, 300), "right");
  assert.equal(swipeOutcome(-130, 300), "left");
  assert.equal(swipeOutcome(60, 300, 1200), "right");
  assert.equal(swipeOutcome(20, 300, 1200), "none");
  assert.equal(swipeOutcome(50, 0), "none");
});

test("waiting copy and tone", () => {
  assert.equal(waitingLabel(18), "Waiting 18 days");
  assert.equal(waitingLabel(1), "Waiting 1 day");
  assert.equal(waitingLabel(0), "Waiting since today");
  assert.equal(waitingTone(18), "danger");
  assert.equal(waitingTone(3), "warning");
  assert.equal(waitingTone(1), "neutral");
});

test("coverage", () => {
  assert.deepEqual(coverage(1850000, 1180000), { remaining: 670000, over: 0, ratio: 1180000 / 1850000, canSend: false });
  assert.equal(coverage(1850000, 1180000, 670000).canSend, true);
  const over = coverage(100, 130);
  assert.equal(over.over, 30);
  assert.equal(over.ratio, 1);
  assert.equal(coverage(0, 0).canSend, true);
});

test("confidenceLevel", () => {
  assert.equal(confidenceLevel(undefined), "none");
  assert.equal(confidenceLevel(0.95), "high");
  assert.equal(confidenceLevel(0.5), "low");
});

test("errorId is stable", () => {
  assert.equal(errorId("x"), errorId("x"));
  assert.notEqual(errorId("x"), errorId("y"));
  assert.equal(errorId("x").length, 8);
  assert.equal(errorId("x", "abc123"), "ABC123");
});
