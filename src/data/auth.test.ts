import { test } from "node:test";
import assert from "node:assert/strict";
import { afterFailure, homeFor, LOCK_MS, lockedUntil, maskEmail, MAX_TRIES, passwordChecks, safeNext, triesLeft } from "./auth.ts";

test("five failures lock for 15 minutes; an expired lock starts over", () => {
  let a: ReturnType<typeof afterFailure> | undefined;
  for (let i = 1; i < MAX_TRIES; i++) {
    a = afterFailure(a, 1000);
    assert.equal(lockedUntil(a, 1000), undefined);
    assert.equal(triesLeft(a), MAX_TRIES - i);
  }
  a = afterFailure(a, 1000);
  assert.equal(lockedUntil(a, 1000), 1000 + LOCK_MS);
  assert.equal(lockedUntil(a, 1000 + LOCK_MS + 1), undefined);
  assert.deepEqual(afterFailure(a, 1000 + LOCK_MS + 1), { count: 1 });
});

test("safeNext only keeps same-site paths", () => {
  assert.equal(safeNext("/real-estate/properties?x=1"), "/real-estate/properties?x=1");
  for (const bad of ["//evil.com", "https://evil.com", "/\\evil.com", "/sign-in", "", null, undefined]) assert.equal(safeNext(bad), undefined);
});

test("homeFor: CEO and finance land on the dashboard", () => {
  assert.equal(homeFor({ role: "ceo" }), "/dashboard");
  assert.equal(homeFor({ role: "finance-manager" }), "/dashboard");
  assert.equal(homeFor({ role: "department-staff" }), "/");
  assert.equal(homeFor({ role: "door-staff" }), "/events/check-in");
});

test("password rules and email masking", () => {
  assert.ok(passwordChecks("Kigali2026x", "aline.mukamana@pec.rw").every((r) => r.ok));
  assert.equal(passwordChecks("short1A", "").find((r) => r.id === "length")!.ok, false);
  assert.equal(passwordChecks("Aline.mukamana99", "aline.mukamana@pec.rw").find((r) => r.id === "email")!.ok, false);
  assert.equal(maskEmail("aline.mukamana@pec.rw"), "al***@pec.rw");
});
