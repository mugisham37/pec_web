import { test } from "node:test";
import assert from "node:assert/strict";
import { homeFor,  safeNext } from "./auth.ts";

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
