import { test } from "node:test";
import assert from "node:assert/strict";
import { can, LAST_ADMIN, matrixChangeError, roleGrant, SELF_LOCKOUT, setRoleSource, userChangeError, type PermissionUser } from "./permissions.ts";
import { inviteErrors } from "../data/api/people.ts";

const u = (id: string, role: PermissionUser["role"], status: PermissionUser["status"] = "active"): PermissionUser => ({ id, role, status });
const admin = u("a1", "system-admin");
const ceo = u("c1", "ceo");
const staff = u("s1", "department-staff");

test("can't remove the last active System admin", () => {
  const users = [admin, ceo, staff];
  assert.equal(userChangeError(users, "c1", "a1", { status: "suspended" }), LAST_ADMIN);
  assert.equal(userChangeError(users, "c1", "a1", { role: "auditor" }), LAST_ADMIN);
  assert.equal(userChangeError([...users, u("a2", "system-admin")], "c1", "a1", { status: "suspended" }), undefined);
  // a suspended second admin doesn't count
  assert.equal(userChangeError([...users, u("a2", "system-admin", "suspended")], "c1", "a1", { status: "suspended" }), LAST_ADMIN);
});

test("can't edit yourself into no access", () => {
  const users = [admin, u("a2", "system-admin"), ceo];
  assert.equal(userChangeError(users, "c1", "c1", { role: "finance-manager" }), SELF_LOCKOUT);
  assert.equal(userChangeError(users, "c1", "c1", { status: "suspended" }), SELF_LOCKOUT);
  assert.equal(userChangeError(users, "a1", "a1", { role: "ceo" }), undefined);
  assert.equal(userChangeError(users, "c1", "s1", { role: "auditor" }), undefined);
});

test("matrix: saved grants apply live, lockout blocked", () => {
  assert.equal(matrixChangeError({ ceo: { users: { level: "view" } } }, ceo), SELF_LOCKOUT);
  assert.equal(matrixChangeError({ "system-admin": { users: { level: "none" } } }, ceo), LAST_ADMIN);
  assert.equal(matrixChangeError({ "department-staff": { budgets: { level: "view" } } }, ceo), undefined);
  assert.ok(!can(staff, "budgets", "view"));
  setRoleSource(() => [{ id: "department-staff", grants: { budgets: { level: "view" } } }]);
  try {
    assert.ok(can(staff, "budgets", "view"));
    assert.equal(roleGrant("ceo", "users").level, "full");
  } finally {
    setRoleSource(() => []);
  }
});

test("invite validation", () => {
  const users = [{ id: "d", name: "Diane Kamanzi", email: "diane.kamanzi@pec.rw" }];
  const base = { name: "Divine Uwera", email: "divine.uwera@pec.rw", role: "department-staff" as const, department: "real-estate" as const };
  assert.deepEqual(inviteErrors(base, users), {});
  assert.equal(inviteErrors({ ...base, email: "diane.kamanzi@pec.rw" }, users).email, "This email already belongs to Diane Kamanzi");
  assert.equal(inviteErrors({ ...base, email: "x@gmail.com" }, users).email, "Use a company email (@pec.rw)");
  assert.equal(inviteErrors({ ...base, name: "Divine" }, users).name, "Enter a full name");
  assert.equal(inviteErrors({ ...base, department: undefined }, users).department, "Choose a department for this role");
  assert.equal(inviteErrors({ ...base, role: "auditor" }, users).accessEndsAt, "Auditor access needs an end date");
  assert.equal(inviteErrors({ ...base, phone: "0783003307" }, users).phone, undefined);
  assert.ok(inviteErrors({ ...base, phone: "12345" }, users).phone);
});
