import { test } from "node:test";
import assert from "node:assert/strict";
import { auditRisk, auditScope, canonicalJson, chainAll, chainHead, sealAudit, verifyChain, visibleAuditEvents } from "./audit.ts";
import type { AuditEvent } from "./people.ts";
import type { PermissionUser } from "./permissions.ts";

const event = (i: number, actorId: string, type = "bill"): AuditEvent => ({
  id: `aud-${i}`, createdAt: "2026-12-01T09:00:00+02:00", actorId, action: "update", entity: { type, id: `${i}` },
  entityRef: `REF-${i}`, summary: `Edit ${i}`, at: "2026-12-01T09:00:00+02:00", ip: "1",
});
const db = { auditEvents: chainAll([event(0, "usr-diane-kamanzi"), event(1, "usr-claudine-kamikazi", "order"), event(2, "usr-admin", "role"), event(3, "usr-admin")]) };

test("editing, removing or reordering any event breaks the chain at that event", () => {
  assert.deepEqual(verifyChain(db.auditEvents), { ok: true, count: 4 });
  const byseq = [...db.auditEvents].sort((a, b) => a.seq! - b.seq!);
  const target = byseq[1]!;
  const edited = db.auditEvents.map((e) => (e.id === target.id ? { ...e, summary: e.summary + "!" } : e));
  assert.deepEqual(verifyChain(edited), { ok: false, brokenAt: 1, eventId: target.id });
  assert.equal(verifyChain(db.auditEvents.filter((e) => e.id !== target.id)).ok, false);
  const rehashedOne = db.auditEvents.map((e) => (e.id === target.id ? sealAudit({ ...e, summary: "forged" }, byseq[0]) : e));
  assert.deepEqual(verifyChain(rehashedOne), { ok: false, brokenAt: 2, eventId: byseq[2]!.id });
});

test("appending keeps the chain valid; canonical JSON ignores key order", () => {
  const e: AuditEvent = { id: "x", createdAt: "2026-12-21T09:30:00+02:00", actorId: "u", action: "update", entity: { type: "bill", id: "b" }, entityRef: "BILL-2026-0001", summary: "Edited", at: "2026-12-21T09:30:00+02:00", ip: "1" };
  const next = [...db.auditEvents, sealAudit(e, chainHead(db.auditEvents))];
  assert.equal(verifyChain(next).ok, true);
  assert.equal(canonicalJson({ b: 1, a: [1, { d: 2, c: undefined }] }), canonicalJson({ a: [1, { d: 2 }], b: 1 }));
  assert.equal(verifyChain(chainAll([e])).ok, true);
});

test("risk derivation", () => {
  const r = (action: AuditEvent["action"], type = "bill") => auditRisk({ action, entity: { type, id: "1" } });
  assert.equal(r("permission-change"), "high");
  assert.equal(r("delete"), "high");
  assert.equal(r("sign-in-failed"), "high");
  assert.equal(r("export", "payroll"), "high");
  assert.equal(r("approve"), "medium");
  assert.equal(r("transfer"), "medium");
  assert.equal(r("view"), "low");
  assert.equal(r("login"), "low");
});

test("scope: everything for CEO/admin/auditor, money for finance, own for others", () => {
  const u = (id: string, role: PermissionUser["role"], extra: Partial<PermissionUser> = {}): PermissionUser => ({ id, role, status: "active", ...extra });
  assert.equal(auditScope(u("a", "ceo")), "all");
  assert.equal(auditScope(u("a", "system-admin")), "all");
  assert.equal(auditScope(u("a", "auditor", { accessEndsAt: "2027-01-31" })), "all");
  assert.equal(auditScope(u("a", "finance-manager")), "money");
  assert.equal(auditScope(u("a", "department-staff", { department: "events" })), "own");
  const fm = u("usr-diane-kamanzi", "finance-manager");
  const seen = visibleAuditEvents(db.auditEvents, fm);
  assert.ok(seen.length > 0 && seen.length < db.auditEvents.length);
  assert.ok(!seen.some((e) => e.entity.type === "role" && e.actorId !== fm.id));
  const staff = u("usr-claudine-kamikazi", "department-staff", { department: "ecommerce" });
  assert.ok(visibleAuditEvents(db.auditEvents, staff).every((e) => e.actorId === staff.id));
});
