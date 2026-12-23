import { test } from "node:test";
import assert from "node:assert/strict";

const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    key: () => null,
    get length() {
      return mem.size;
    },
  },
});

async function setup() {
  const { userId } = await import("../seed/people.ts");
  const as = (name: string) => mem.set("pec:session", JSON.stringify({ userId: userId(name), expiresAt: Date.now() + 3_600_000 }));
  const ops = await import("./operations.ts");
  const db = await import("../db.ts");
  const sel = await import("../selectors/operations.ts");
  const qa = await import("../selectors/quick-approve.ts");
  const { today } = await import("../clock.ts");
  return { as, userId, ops, db, sel, qa, today };
}

test("quick approve: allowed only when checks pass, within limit and no pay choice; the API enforces it", async () => {
  const { as, ops, db, sel, qa, userId } = await setup();
  as("Diane Kamanzi");
  const d = db.getDb();
  const me = d.users.find((u) => u.id === userId("Diane Kamanzi"))!;
  const mine = sel.approvalsFor(d, me);
  assert.ok(mine.length > 0);
  const ok = mine.filter((a) => qa.quickApproveFor(d, me, a));
  const no = mine.filter((a) => !qa.quickApproveFor(d, me, a));
  // Payouts / tax returns never quick-approve on their last step.
  for (const a of ok) assert.ok(!["payout", "tax-return", "refund"].includes(a.subject.type) || sel.nextStep(d, a));
  if (no[0]) await assert.rejects(ops.quickApprove(no[0].id), /closer look/);
  if (ok[0]) {
    const r = await ops.quickApprove(ok[0].id);
    assert.equal(db.getDb().approvals.find((a) => a.id === ok[0].id)?.decision, "approved");
    await ops.undoDecision(r.undo);
    assert.equal(db.getDb().approvals.find((a) => a.id === ok[0].id)?.decision, "pending");
  }
  // Someone who can't approve can't quick-approve.
  const staff = d.users.find((u) => u.role === "department-staff")!;
  assert.ok(mine.every((a) => !qa.quickApproveFor(d, staff, a)));
});

test("delegation: stand-in approves up to the lower limit, never their own request, audited on behalf of", async () => {
  const { as, ops, db, sel, userId, today } = await setup();
  const d0 = db.getDb();
  const diane = d0.users.find((u) => u.id === userId("Diane Kamanzi"))!;
  const fmSteps = sel.openApprovals(d0).filter((a) => a.approverRole === "finance-manager" && !sel.nextStep(d0, a));
  const dm = d0.users.find((u) => u.role === "department-manager" && u.status === "active")!;
  db.mutate((d) => ({ delegations: [...d.delegations, { id: "dlg-t", createdAt: "2026-12-01T00:00:00+02:00", createdBy: diane.id, fromId: diane.id, toId: dm.id, start: today(), end: today() }] }));
  const d = db.getDb();
  const small = fmSteps.find((a) => a.amount <= 2_000_000 && a.requesterId !== dm.id);
  const big = fmSteps.find((a) => a.amount > 2_000_000);
  const mine = sel.approvalsFor(d, dm).map((a) => a.id);
  if (big) {
    assert.ok(!mine.includes(big.id), "above the lower (2M) limit");
    as(dm.name);
    await assert.rejects(ops.decideApproval(big.id, "approved"), /above what you can approve/);
  }
  assert.ok(small, "seed has a small finance step");
  assert.ok(mine.includes(small!.id));
  as(dm.name);
  await ops.decideApproval(small!.id, "approved");
  const ev = db.getDb().auditEvents.at(-1)!;
  assert.equal(ev.onBehalfOf, diane.id);
  assert.match(ev.reason ?? "", /On behalf of Diane Kamanzi/);
  // Own request is blocked even as a stand-in.
  const own = { ...small!, id: "apr-own", requesterId: dm.id, decision: "pending" as const, subject: { ...small!.subject, id: "own-subject" } };
  db.mutate((x) => ({ approvals: [...x.approvals, own] }));
  assert.equal(sel.onBehalfFor(db.getDb(), dm, own)?.ok, false);
  await assert.rejects(ops.decideApproval("apr-own", "approved"), /own request/);
  // Seeded stand-in without a limit (accountant) can approve nothing.
  const acc = d.users.find((u) => u.id === userId("Jeanne Uwamahoro"))!;
  db.mutate((x) => ({ delegations: [...x.delegations, { id: "dlg-j", createdAt: "2026-12-01T00:00:00+02:00", createdBy: diane.id, fromId: diane.id, toId: acc.id, start: today(), end: today() }] }));
  assert.equal(sel.approvalsFor(db.getDb(), acc).filter((a) => a.approverRole === "finance-manager").length, 0);
});
