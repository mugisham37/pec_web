import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSeed } from "../data/seed/index.ts";
import { auditRisk, auditScope, canonicalJson, chainAll, chainHead, sealAudit, verifyChain, visibleAuditEvents } from "./audit.ts";
import type { AuditEvent } from "./people.ts";
import type { PermissionUser } from "./permissions.ts";

const db = buildSeed();

test("seeded chain verifies and covers ~300 events over 30 days", () => {
  assert.deepEqual(verifyChain(db.auditEvents), { ok: true, count: db.auditEvents.length });
  assert.ok(db.auditEvents.length >= 280 && db.auditEvents.length <= 320, String(db.auditEvents.length));
  assert.ok(db.auditEvents.every((e) => e.at >= "2026-11-21"));
  assert.equal(db.auditEvents.filter((e) => e.action === "sign-in-failed").length, 3);
  assert.ok(db.auditEvents.some((e) => e.action === "permission-change" && e.reason && e.affects?.length === 3));
});

test("editing, removing or reordering any event breaks the chain at that event", () => {
  const byseq = [...db.auditEvents].sort((a, b) => a.seq! - b.seq!);
  const target = byseq[120];
  const edited = db.auditEvents.map((e) => (e.id === target.id ? { ...e, summary: e.summary + "!" } : e));
  assert.deepEqual(verifyChain(edited), { ok: false, brokenAt: 120, eventId: target.id });
  const removed = db.auditEvents.filter((e) => e.id !== target.id);
  assert.equal(verifyChain(removed).ok, false);
  const rehashedOne = db.auditEvents.map((e) => (e.id === target.id ? sealAudit({ ...e, summary: "forged" }, byseq[119]) : e));
  assert.deepEqual(verifyChain(rehashedOne), { ok: false, brokenAt: 121, eventId: byseq[121].id });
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
