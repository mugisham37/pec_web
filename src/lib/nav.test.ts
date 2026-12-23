import { test } from "node:test";
import assert from "node:assert/strict";
import type { User } from "../domain/people.ts";
import { activeHref, allNavFor, defaultWorkspace, navFor, workspaceFromPath, workspacesFor } from "./nav.ts";

const user = (role: User["role"], extra: Partial<User> = {}): User => ({ id: `u-${role}`, slug: role, createdAt: "2026-01-01T00:00:00+02:00", name: role, email: `${role}@pec.rw`, phone: "+250 788 000 000", role, title: role, status: "active", mfa: true, ...extra });
const hrefs = (s: ReturnType<typeof navFor>) => s.flatMap((x) => x.items.map((i) => i.href));

test("workspace from path", () => {
  assert.equal(workspaceFromPath("/"), "company");
  assert.equal(workspaceFromPath("/real-estate/properties/kacyiru-heights"), "real-estate");
  assert.equal(workspaceFromPath("/reports/profit-loss"), "finance");
  assert.equal(workspaceFromPath("/requisitions"), null);
});

test("nav is filtered by role", () => {
  const ceo = user("ceo");
  assert.deepEqual(workspacesFor(ceo), ["company", "real-estate", "events", "ecommerce", "finance"]);
  const door = user("door-staff", { department: "events" });
  assert.deepEqual(workspacesFor(door), ["company", "events"]);
  assert.deepEqual(hrefs(navFor("events", door)), ["/events", "/events/list", "/events/sell", "/events/check-in", "/calendar", "/hr", "/notifications"]);
  const admin = user("system-admin");
  assert.ok(hrefs(navFor("company", admin)).includes("/settings/users"));
  assert.ok(!hrefs(navFor("finance", admin)).includes("/finance/transactions"));
  assert.ok(!hrefs(navFor("company", user("accountant"))).includes("/dashboard"));
  assert.equal(defaultWorkspace(user("department-staff", { department: "ecommerce" })), "ecommerce");
});

test("badges attach to approvals and notifications", () => {
  const items = navFor("company", user("finance-manager"), { approvals: 4 }).flatMap((s) => s.items);
  assert.equal(items.find((i) => i.href === "/approvals")?.badge, 4);
  assert.equal(items.find((i) => i.href === "/notifications")?.badge, undefined);
});

test("palette lists each page once", () => {
  const all = hrefs(allNavFor(user("ceo")));
  assert.equal(new Set(all).size, all.length);
});

test("exactly one active row for every nav href", () => {
  for (const w of ["company", "real-estate", "events", "ecommerce", "finance"] as const) {
    const hs = hrefs(navFor(w, user("ceo")));
    for (const h of hs) assert.equal(activeHref(h + "/x", hs), h === "/" ? undefined : h);
    assert.equal(activeHref("/events/list", ["/events", "/events/list"]), "/events/list");
  }
});

test("lease pages highlight Tenants, not the workspace Overview", () => {
  const hs = ["/real-estate", "/real-estate/properties", "/real-estate/tenants"];
  assert.equal(activeHref("/real-estate/leases/new", hs), "/real-estate/tenants");
  assert.equal(activeHref("/real-estate/leases/LS-2026-0001", hs), "/real-estate/tenants");
});
