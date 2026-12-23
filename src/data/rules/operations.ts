/** Pure operations rules shared by the demo and server implementations. No demo store. */
import type { ApprovalRule, DepartmentId, User } from "../../domain/index.ts";

/** Finance can see and work every requisition (pay, reconcile) even where the matrix says "own". */
export const isFinance = (u: User) =>
  u.role === "finance-manager" || u.role === "accountant" || u.role === "ceo";

export const canSeeAllRequisitions = (u: User) =>
  isFinance(u) || u.role === "auditor";

export const homeDepartment = (u: User): DepartmentId =>
  u.department ??
  (u.role === "finance-manager" || u.role === "accountant"
    ? "finance"
    : "admin");

/** Plain-language problems with a rule set; empty = publishable. */
export function ruleProblems(rules: ApprovalRule[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const r of rules) {
    if (!r.name.trim()) out[r.id] = "Give the rule a name.";
    else if (!r.steps.length) out[r.id] = "Add at least one approval step.";
    else if (r.conditions.some((c) => c.field === "amount" && c.value <= 0))
      out[r.id] = "Enter an amount greater than 0.";
    else if (r.conditions.some((c) => c.field !== "amount" && !c.value.length))
      out[r.id] = r.conditions.find(
        (c) => c.field === "department" && !c.value.length,
      )
        ? "Pick at least one department."
        : "Pick at least one value.";
    else if (new Set(r.steps).size !== r.steps.length)
      out[r.id] = "A person can't approve twice in the same path.";
    else if (r.escalateHours <= r.reminderHours)
      out[r.id] = "Escalation must be later than the reminder.";
  }
  return out;
}
