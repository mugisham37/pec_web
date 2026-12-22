import type { Approval, Requisition, User } from "../../domain/index.ts";
import { can } from "../../domain/permissions.ts";
import { activeDelegation, checkOnBehalf, type DelegatedCheck } from "../../domain/delegation.ts";
import { today, nowIso } from "../clock.ts";
import type { DB } from "../schema.ts";

export const requisitionTotal = (r: Pick<Requisition, "items">) => r.items.reduce((s, i) => s + i.qty * i.unitPrice, 0);

/** Approvals whose turn it is: pending, and every earlier step on the same subject approved. */
export function openApprovals(db: Pick<DB, "approvals">): Approval[] {
  return db.approvals.filter((a) => a.decision === "pending" && db.approvals.every((b) => b.subject.id !== a.subject.id || b.step >= a.step || b.decision === "approved" || b.decision === "skipped"));
}

/** The step after this one on the same subject (who an over-limit approver forwards to). */
export function nextStep(db: Pick<DB, "approvals">, a: Approval): Approval | undefined {
  return db.approvals.filter((b) => b.subject.id === a.subject.id && b.step > a.step).sort((x, y) => x.step - y.step)[0];
}

/**
 * What this user can decide right now: role matches, department, not their own, and within
 * limit, except that a step with a later step may be endorsed above the limit ("Send for
 * approval (Finance manager)"): the chain then continues to a role whose limit covers it.
 */
export function approvalsFor(db: Pick<DB, "approvals"> & Partial<Pick<DB, "users" | "delegations">>, user: User | null | undefined): Approval[] {
  if (!user) return [];
  return openApprovals(db).filter(
    (a) =>
      (a.approverRole === user.role && can(user, "approvals", "approve", { amount: nextStep(db, a) ? undefined : a.amount, department: a.departmentId, requesterId: a.requesterId })) ||
      onBehalfFor(db, user, a)?.ok === true,
  );
}

/**
 * S58/S63 delegation: the absent approver for this step (same role, and same department for
 * department managers) has delegated to `user` today. Lower limit wins, never own requests.
 */
export function onBehalfFor(
  db: Pick<DB, "approvals"> & Partial<Pick<DB, "users" | "delegations">>,
  user: User,
  a: Approval,
  date = today(),
): (DelegatedCheck & { absent: User }) | undefined {
  if (a.approverRole === user.role || !db.users || !db.delegations) return undefined;
  const absent = db.users.find((u) => u.role === a.approverRole && u.status === "active" && (a.approverRole !== "department-manager" || u.department === a.departmentId));
  if (!absent || absent.id === user.id || !activeDelegation(db.delegations, absent.id, user.id, date)) return undefined;
  const r = checkOnBehalf(absent, user, { amount: nextStep(db, a) ? 0 : a.amount, department: a.departmentId, requesterId: a.requesterId });
  // A stand-in with no approval limit of their own can't approve anything.
  return { ...(r.ok && r.limit === 0 ? { ok: false as const, reason: "over-limit" as const, onBehalfOf: absent.id } : r), absent } as DelegatedCheck & { absent: User };
}

export const isOverdue = (a: Approval) => a.dueAt < nowIso();

/** Requisitions that were paid but have no receipts yet, older than 7 days. */
export function receiptsOverdue(db: Pick<DB, "requisitions">, asOf = today()) {
  return db.requisitions.filter((r) => r.status === "paid" && r.payment && r.payment.paidAt.slice(0, 10) < asOf && Date.parse(asOf) - Date.parse(r.payment.paidAt) > 7 * 86_400_000);
}
