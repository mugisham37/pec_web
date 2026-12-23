import type { Approval, User } from "../../domain/index.ts";
import { approvalLimit, canQuickApprove } from "../../domain/rules.ts";
import type { DB } from "../schema.ts";
import { approvalsFor, nextStep, onBehalfFor } from "./operations.ts";
import { inboxItem } from "./requisitions.ts";

/** Subjects where approving moves money at once; the approver must see the full sheet. */
const PAY_ON_APPROVE: Approval["subject"]["type"][] = ["payout", "tax-return", "refund"];

/** S63: may this card be swiped to approve? Same rule on the card and in `quickApprove`. */
export function quickApproveFor(db: DB, user: User | null | undefined, a: Approval): boolean {
  if (!user) return false;
  // api mode: the server already ran its checks and lists what can be swiped.
  if ("quick" in db) return (db as DB & { quick: ReadonlySet<string> }).quick.has(a.id);
  const delegated = onBehalfFor(db, user, a);
  const final = !nextStep(db, a);
  return canQuickApprove({
    canApprove: approvalsFor(db, user).some((x) => x.id === a.id),
    amount: a.amount,
    limit: delegated?.ok ? delegated.limit : user.approvalLimit !== undefined ? user.approvalLimit : approvalLimit(user.role),
    checksOk: inboxItem(db, a).checks.every((c) => c.state === "ok"),
    needsPayChoice: final && PAY_ON_APPROVE.includes(a.subject.type),
  });
}
