import { test } from "node:test";
import assert from "node:assert/strict";
import { can, check, MATRIX, MODULES, type PermissionUser } from "./permissions.ts";

const u = (role: PermissionUser["role"], extra: Partial<PermissionUser> = {}): PermissionUser => ({ id: `u-${role}`, role, status: "active", ...extra });
const ceo = u("ceo");
const fm = u("finance-manager");
const acct = u("accountant");
const reMgr = u("department-manager", { department: "real-estate" });
const evStaff = u("department-staff", { department: "events" });
const door = u("door-staff", { department: "events" });
const admin = u("system-admin");
const auditor = u("auditor", { accessEndsAt: "2027-01-31" });

test("matrix covers every module for every role", () => {
  for (const role of Object.keys(MATRIX) as (keyof typeof MATRIX)[]) for (const m of MODULES) assert.ok(MATRIX[role][m], `${role}/${m}`);
});

test("approval limits and self-approval", () => {
  assert.ok(can(reMgr, "approvals", "approve", { amount: 2_000_000, department: "real-estate", requesterId: "x" }));
  assert.deepEqual(check(reMgr, "approvals", "approve", { amount: 2_000_001 }), { ok: false, reason: "over-limit", limit: 2_000_000 });
  assert.ok(!can(reMgr, "approvals", "approve", { amount: 100, department: "events" }));
  assert.ok(can(fm, "approvals", "approve", { amount: 5_000_000 }));
  assert.ok(!can(fm, "approvals", "approve", { amount: 5_000_001 }));
  assert.ok(can(ceo, "approvals", "approve", { amount: 900_000_000 }));
  assert.deepEqual(check(ceo, "approvals", "approve", { amount: 1, requesterId: ceo.id }), { ok: false, reason: "self-approval" });
  assert.ok(!can(acct, "approvals", "approve", { amount: 1 }));
  assert.ok(!can(fm, "approvals", "approve", { amount: 1, requesterId: fm.id }));
});

test("department scope", () => {
  assert.ok(can(reMgr, "real-estate", "edit", { department: "real-estate" }));
  assert.ok(!can(reMgr, "events", "view"));
  assert.ok(can(evStaff, "events", "create"));
  assert.ok(!can(evStaff, "events", "delete"));
  assert.ok(!can(evStaff, "ecommerce", "view"));
  assert.equal(check(reMgr, "transactions", "view", { department: "events" }).ok, false);
  assert.ok(can(reMgr, "transactions", "view", { department: "real-estate" }));
  assert.ok(!can(reMgr, "transactions", "edit"));
});

test("own-record scope", () => {
  assert.ok(can(evStaff, "requisitions", "create"));
  assert.ok(can(evStaff, "requisitions", "edit", { ownerId: evStaff.id }));
  assert.deepEqual(check(evStaff, "requisitions", "view", { ownerId: "someone" }), { ok: false, reason: "not-owner" });
});

test("door staff can only check in and sell tickets", () => {
  assert.ok(can(door, "events", "check-in"));
  assert.ok(can(door, "events", "sell"));
  assert.ok(!can(door, "events", "edit"));
  assert.ok(!can(door, "requisitions", "view"));
  assert.ok(!can(door, "transactions", "view"));
});

test("admin manages people but no money", () => {
  assert.ok(can(admin, "users", "delete"));
  assert.ok(!can(admin, "transactions", "view"));
  assert.ok(!can(admin, "accounts", "view"));
});

test("auditor is read-only and expires", () => {
  assert.ok(can(auditor, "transactions", "view"));
  assert.ok(can(auditor, "transactions", "export"));
  // S55: Users & roles = None for the auditor.
  assert.ok(!can(auditor, "users", "view"));
  assert.ok(!can(auditor, "transactions", "edit"));
  assert.ok(!can(auditor, "approvals", "approve", { amount: 1 }));
  assert.deepEqual(check(auditor, "reports", "view", { asOf: "2027-02-01" }), { ok: false, reason: "expired" });
});

test("inactive users can do nothing", () => {
  assert.ok(!can(u("ceo", { status: "suspended" }), "reports", "view"));
  assert.ok(!can(null, "reports", "view"));
});

test("Q0 keys: audit is view-only for everyone; company and tax settings per §3", () => {
  for (const role of Object.keys(MATRIX) as (keyof typeof MATRIX)[]) {
    const user = u(role, { department: "events", accessEndsAt: "2027-01-31" });
    assert.ok(!can(user, "audit-log", "edit") && !can(user, "audit-log", "delete"), role);
  }
  assert.ok(can(ceo, "settings.company", "edit") && can(admin, "settings.company", "edit"));
  assert.ok(can(fm, "settings.company", "view") && !can(fm, "settings.company", "edit"));
  assert.ok(can(fm, "settings.taxes", "edit") && can(ceo, "settings.taxes", "edit"));
  assert.ok(can(admin, "settings.taxes", "view") && !can(admin, "settings.taxes", "edit"));
  assert.ok(!can(acct, "settings.taxes", "edit") && !can(reMgr, "settings.company", "view"));
  assert.ok(can(evStaff, "audit-log", "view", { ownerId: evStaff.id }) && !can(evStaff, "audit-log", "view", { ownerId: "other" }));
});
