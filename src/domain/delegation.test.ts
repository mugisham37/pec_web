import { test } from "node:test";
import assert from "node:assert/strict";
import { activeDelegation, checkOnBehalf, lowerLimit, onBehalfAudit } from "./delegation.ts";
import type { PermissionUser } from "./permissions.ts";

const u = (id: string, role: PermissionUser["role"], extra: Partial<PermissionUser> = {}): PermissionUser => ({ id, role, status: "active", ...extra });
const diane = u("usr-diane-kamanzi", "finance-manager");
const patrick = u("usr-patrick-nshuti", "ceo");
const jb = u("usr-jean-bosco-habimana", "department-manager", { department: "real-estate" });
const jeanne = u("usr-jeanne-uwamahoro", "accountant");

test("lower limit wins", () => {
  assert.equal(lowerLimit(null, 5_000_000), 5_000_000);
  assert.equal(lowerLimit(2_000_000, 5_000_000), 2_000_000);
  assert.equal(lowerLimit(null, null), null);
  assert.equal(lowerLimit(undefined, null), undefined);
  // CEO away, Finance manager stands in: up to 5M only.
  assert.ok(checkOnBehalf(patrick, diane, { amount: 5_000_000, requesterId: "x" }).ok);
  assert.deepEqual(checkOnBehalf(patrick, diane, { amount: 5_000_001, requesterId: "x" }), { ok: false, reason: "over-limit", limit: 5_000_000, onBehalfOf: patrick.id });
  // Finance manager away, department manager stands in: 2M.
  assert.ok(!checkOnBehalf(diane, jb, { amount: 2_500_000, requesterId: "x" }).ok);
  assert.ok(checkOnBehalf(diane, jb, { amount: 2_000_000, requesterId: "x" }).ok);
  // A stand-in who can't approve gets nothing.
  assert.ok(!checkOnBehalf(diane, jeanne, { amount: 1, requesterId: "x" }).ok);
});

test("self-approval blocked for the stand-in; logged on behalf of", () => {
  assert.deepEqual(checkOnBehalf(patrick, diane, { amount: 100, requesterId: diane.id }), { ok: false, reason: "self-approval", onBehalfOf: patrick.id });
  assert.deepEqual(onBehalfAudit({ id: patrick.id, name: "Patrick Nshuti" }), { onBehalfOf: patrick.id, reason: "On behalf of Patrick Nshuti (out of office)" });
});

test("activeDelegation respects the window", () => {
  const d = [{ id: "d", createdAt: "2026-12-18T10:00:00+02:00", fromId: diane.id, toId: jeanne.id, start: "2026-12-24", end: "2027-01-04" }];
  assert.equal(activeDelegation(d, diane.id, jeanne.id, "2026-12-23"), undefined);
  assert.ok(activeDelegation(d, diane.id, jeanne.id, "2027-01-04"));
  assert.equal(activeDelegation(d, diane.id, jeanne.id, "2027-01-05"), undefined);
});
