import { matches, paged, picked, tally } from "./paging.ts";
import type { Approval, ApprovalRule, ApprovalSubject, Notification, Receipt, Requisition, Transaction, User } from "../../domain/index.ts";
import { matchRule, quotesRequired, rulesFor } from "../../domain/rules.ts";
import { can } from "../../domain/permissions.ts";
import { addDays, nowIso, today } from "../clock.ts";
import { getDb, mutate, nextRef, type Collection, type DB } from "../db.ts";
import { accountBalance } from "../selectors/finance.ts";
import {
  approvalsFor,
  nextStep,
  onBehalfFor,
  openApprovals,
  requisitionTotal,
} from "../selectors/operations.ts";
import {
  approverFor,
  BATCH_APPROVE_MAX,
  reconcileView,
  requisitionBudget,
  requisitionErrors,
  requisitionRow,
  routeFor, requisitionKpis } from "../selectors/requisitions.ts";
import { applyEcommerceApproval } from "./ecommerce.ts";
import { onBehalfAudit } from "../../domain/delegation.ts";
import { quickApproveFor } from "../selectors/quick-approve.ts";
import { applyEventsApproval } from "./events.ts";
import {
  ApiError,
  actor,
  audit,
  authorize,
  newId,
  notFound,
  request,
} from "./client.ts";
import { isFinance, homeDepartment, ruleProblems, canSeeAllRequisitions } from "../rules/operations.ts";
export { canSeeAllRequisitions, homeDepartment, ruleProblems };

const money = (n: number) => `${n.toLocaleString("en-US")} RWF`;
const canViewReq = (u: User, r: Requisition) =>
  isFinance(u) ||
  u.role === "auditor" ||
  can(u, "requisitions", "view", {
    ownerId: r.requesterId,
    department: r.departmentId,
  });

function note(
  d: DB,
  userId: string | undefined,
  n: Pick<Notification, "title" | "body" | "href"> &
    Partial<Pick<Notification, "type">>,
): Pick<DB, "notifications"> {
  if (!userId) return { notifications: d.notifications };
  return {
    notifications: [
      ...d.notifications,
      {
        id: newId("ntf"),
        createdAt: nowIso(),
        userId,
        type: n.type ?? "approval",
        module: "operations",
        title: n.title,
        body: n.body,
        href: n.href,
      },
    ],
  };
}
const find = (ref: string) =>
  getDb().requisitions.find((x) => x.ref === ref) ?? notFound("Requisition");

export type RequisitionScope = "mine" | "department" | "all";
export const listRequisitions = (scope: RequisitionScope = "mine") =>
  request(() => {
    const user = authorize("requisitions", "view");
    const db = getDb();
    return db.requisitions
      .filter((r) =>
        scope === "mine"
          ? r.requesterId === user.id
          : scope === "department"
            ? r.departmentId === homeDepartment(user) && canViewReq(user, r)
            : canViewReq(user, r),
      )
      .filter((r) => r.status !== "draft" || r.requesterId === user.id)
      .map((r) => requisitionRow(db, r, user))
      .sort((a, b) => b.requisition.ref.localeCompare(a.requisition.ref));
  });

export const getRequisition = (ref: string) =>
  request(() => {
    const user = actor();
    const db = getDb();
    const r = find(ref);
    if (
      !canViewReq(user, r) ||
      (r.status === "draft" && r.requesterId !== user.id)
    )
      authorize("requisitions", "view", {
        ownerId: r.requesterId,
        department: r.departmentId,
      });
    const total = requisitionTotal(r);
    return {
      requisition: r,
      row: requisitionRow(db, r, user),
      total,
      approvals: db.approvals
        .filter((a) => a.subject.id === r.id)
        .sort((a, b) => a.step - b.step),
      receipts: db.receipts.filter((x) => x.requisitionId === r.id),
      budget: requisitionBudget(db, r.departmentId, r.category, r.id),
      reconcile: reconcileView(db, r),
      transactions: db.transactions.filter(
        (t) => t.source?.type === "requisition" && t.source.id === r.id,
      ),
    };
  });
export type RequisitionDetail = Awaited<ReturnType<typeof getRequisition>>;

// ── Request funds (S34) ───────────────────────────────────────────────────
/** Routes a requisition through the published rules and creates its approval steps. */
function routeRequisition(d: DB, r: Requisition, user: User) {
  const amount = requisitionTotal(r);
  const input = {
    subject: "requisition" as const,
    amount,
    department: r.departmentId,
    category: r.category,
    requesterRole: user.role,
  };
  const route = routeFor(d, input);
  const rule = matchRule(d.approvalRules, input).rule;
  const version = Math.max(
    0,
    ...d.approvalRuleVersions
      .filter((v) => v.subject === "requisition")
      .map((v) => v.version),
  );
  const steps: Approval[] = route.map((role, i) => ({
    id: newId("apr"),
    createdAt: nowIso(),
    subject: { type: "requisition", id: r.id, ref: r.ref },
    title: r.title,
    amount,
    departmentId: r.departmentId,
    requesterId: r.requesterId,
    step: i + 1,
    approverRole: role,
    decision: "pending",
    dueAt: `${addDays(today(), 1 + i)}T17:00:00+02:00`,
  }));
  return {
    route,
    steps,
    amount,
    meta: rule ? { ruleId: rule.id, ruleName: rule.name, version } : undefined,
  };
}

/** S34 "/requisitions/new": an empty draft with the next ref, optionally linked (`?linked=event:slug`). */
export const createDraftRequisition = (linked?: string) =>
  request(() => {
    const user = actor();
    const department = homeDepartment(user);
    authorize("requisitions", "create", { department });
    const db = getDb();
    let link: Requisition["link"];
    if (linked) {
      const [type, key] = linked.split(":");
      const id =
        type === "event"
          ? db.events.find((e) => e.slug === key || e.id === key)?.id
          : type === "property"
            ? db.properties.find((p) => p.slug === key || p.id === key)?.id
            : undefined;
      if (type && id) link = { type, id };
    }
    const r: Requisition = {
      id: newId("req"),
      ref: nextRef(db.requisitions, "REQ"),
      createdAt: nowIso(),
      createdBy: user.id,
      requesterId: user.id,
      departmentId: department,
      title: "",
      purpose: "",
      category:
        link?.type === "event"
          ? "5300"
          : link?.type === "property"
            ? "5200"
            : "",
      items: [{ description: "", qty: 1, unitPrice: 0 }],
      payee: { name: "" },
      neededBy: addDays(today(), 7),
      status: "draft",
      payMethod: "bank",
      attachments: [],
      ...(link && { link }),
    };
    mutate((d) => ({ requisitions: [...d.requisitions, r] }));
    return r;
  });

const EDITABLE: Requisition["status"][] = ["draft", "changes-requested"];
export type DraftPatch = Partial<
  Pick<
    Requisition,
    | "title"
    | "purpose"
    | "category"
    | "neededBy"
    | "items"
    | "payee"
    | "link"
    | "payMethod"
    | "attachments"
  >
>;
/** Autosave: only the requester, only while it's a draft or sent back for changes. */
export const saveRequisitionDraft = (ref: string, patch: DraftPatch) =>
  request(() => {
    const user = actor();
    const r = find(ref);
    if (r.requesterId !== user.id)
      throw new ApiError(
        "Only the person who asked can edit this request.",
        "forbidden",
      );
    if (!EDITABLE.includes(r.status))
      throw new ApiError(`${r.ref} was already submitted.`, "conflict");
    mutate((d) => ({
      requisitions: d.requisitions.map((x) =>
        x.id === r.id
          ? {
              ...x,
              ...patch,
              ...(patch.link === undefined &&
                "link" in patch && { link: undefined }),
            }
          : x,
      ),
    }));
    return { savedAt: nowIso() };
  });

/** Submits a draft (or a request sent back for changes): validates, routes by the rules in force now, notifies the first approver. */
export const submitRequisition = (ref: string) =>
  request(() => {
    const user = actor();
    const db = getDb();
    const r = find(ref);
    if (r.requesterId !== user.id)
      throw new ApiError(
        "Only the person who asked can submit this request.",
        "forbidden",
      );
    if (!EDITABLE.includes(r.status))
      throw new ApiError(`${r.ref} was already submitted.`, "conflict");
    const items = r.items.filter((i) => i.description.trim() || i.unitPrice);
    const clean: Requisition = { ...r, items };
    const amount = requisitionTotal(clean);
    const input = {
      subject: "requisition" as const,
      amount,
      department: r.departmentId,
      category: r.category,
      requesterRole: user.role,
    };
    const rule = matchRule(db.approvalRules, input).rule;
    const errors = requisitionErrors(
      clean,
      quotesRequired(db.approvalRules, input),
      rule?.quotesAbove ?? null,
    );
    const first = Object.values(errors)[0];
    if (first) throw new ApiError(first, "invalid");
    const routed = routeRequisition(db, clean, user);
    const next: Requisition = {
      ...clean,
      status: routed.route.length ? "pending-approval" : "approved",
      submittedAt: nowIso(),
      route: routed.meta,
      infoRequest: undefined,
      ...(!routed.route.length && { approvedAmount: amount }),
    };
    const firstApprover = routed.route[0]
      ? approverFor(db, routed.route[0], r.departmentId)
      : undefined;
    mutate((d) => ({
      requisitions: d.requisitions.map((x) => (x.id === r.id ? next : x)),
      // A resubmission starts a fresh path; the earlier round stays in the audit log.
      approvals: [
        ...d.approvals.filter((a) => a.subject.id !== r.id),
        ...routed.steps,
      ],
      ...note(d, firstApprover?.id, {
        title: `${r.ref} needs your approval`,
        body: `${user.name} asks for ${money(amount)}: ${r.title}.`,
        href: `/approvals/requisition/${r.ref}`,
      }),
    }));
    audit({
      action: "update",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Submitted ${r.title} (${money(amount)}) · route ${routed.route.join(" → ") || "none"}`,
      diff: { status: [r.status, next.status] },
    });
    return {
      requisition: next,
      route: routed.route,
      firstApprover: firstApprover?.name,
    };
  });

export const discardRequisitionDraft = (ref: string) =>
  request(() => {
    const user = actor();
    const r = find(ref);
    if (r.requesterId !== user.id || r.status !== "draft")
      throw new ApiError("Only your own drafts can be discarded.", "forbidden");
    mutate((d) => ({
      requisitions: d.requisitions.filter((x) => x.id !== r.id),
    }));
    return { ref: r.ref };
  });

// ── Approvals ─────────────────────────────────────────────────────────────
export const listMyApprovals = () =>
  request(() => approvalsFor(getDb(), actor()));

/** S36 inbox: what I can decide, what's open that I may see, and what I decided. */
export const listInbox = () =>
  request(() => {
    const user = actor();
    const db = getDb();
    const mine = approvalsFor(db, user);
    const visible = can(user, "approvals", "view")
      ? openApprovals(db).filter(
          (a) =>
            user.role !== "department-manager" ||
            a.departmentId === user.department,
        )
      : mine;
    const decided = db.approvals
      .filter(
        (a) =>
          a.approverId === user.id &&
          a.decision !== "pending" &&
          a.decision !== "skipped",
      )
      .sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
    // Sent back with a question and not resubmitted yet (no open step on the same subject).
    const open = openApprovals(db);
    const asked = decided.filter(
      (a) =>
        a.decision === "changes-requested" &&
        !open.some(
          (o) =>
            o.subject.type === a.subject.type && o.subject.id === a.subject.id,
        ),
    );
    return { mine, visible, decided, asked };
  });

export type Decision = "approved" | "rejected" | "changes-requested";

// Undo: the collections a decision replaced, kept for 15 s.
const undoStore = new Map<
  string,
  { patch: Partial<Pick<DB, Collection>>; at: number; ref: string }
>();
function snapshot<T>(fn: () => T): { result: T; token: string } {
  const before = getDb();
  const result = fn();
  const after = getDb();
  const patch: Partial<Record<Collection, unknown>> = {};
  for (const k of Object.keys(after) as (keyof DB)[])
    if (
      k !== "auditEvents" &&
      k !== "version" &&
      k !== "company" &&
      after[k] !== before[k]
    )
      patch[k as Collection] = before[k];
  const token = newId("undo");
  undoStore.set(token, {
    patch: patch as Partial<Pick<DB, Collection>>,
    at: Date.now(),
    ref: "",
  });
  return { result, token };
}

function decideOne(approvalId: string, decision: Decision, comment?: string) {
  const db = getDb();
  const a =
    db.approvals.find((x) => x.id === approvalId) ?? notFound("Approval");
  // Over-limit endorsement is allowed only while a later step (a higher limit) remains.
  const me = actor();
  const delegated = onBehalfFor(db, me, a);
  if (delegated && !delegated.ok)
    throw new ApiError(
      delegated.reason === "self-approval"
        ? "You can't approve your own request, even as a stand-in."
        : `This is above what you can approve for ${delegated.absent.name}.`,
      "forbidden",
    );
  const user = delegated
    ? me
    : authorize("approvals", "approve", {
        amount: nextStep(db, a) ? undefined : a.amount,
        department: a.departmentId,
        requesterId: a.requesterId,
      });
  if (!delegated && a.approverRole !== user.role)
    throw new ApiError("This step is waiting for someone else.", "forbidden");
  if (!openApprovals(db).some((x) => x.id === a.id))
    throw new ApiError(
      "This was already decided or isn't your turn yet.",
      "conflict",
    );
  if (decision !== "approved" && !comment?.trim())
    throw new ApiError(
      decision === "rejected"
        ? "Add a note to reject."
        : "Add a note to say what info you need.",
      "invalid",
    );
  const last = !db.approvals.some(
    (x) => x.subject.id === a.subject.id && x.step > a.step,
  );
  const subjectStatus =
    decision === "rejected"
      ? "rejected"
      : decision === "changes-requested"
        ? "changes-requested"
        : last
          ? "approved"
          : undefined;
  const after = nextStep(db, a);
  const requisition =
    a.subject.type === "requisition"
      ? db.requisitions.find((r) => r.id === a.subject.id)
      : undefined;
  mutate((d) => ({
    approvals: d.approvals.map((x) =>
      x.id === a.id
        ? {
            ...x,
            decision,
            approverId: user.id,
            decidedAt: nowIso(),
            ...(comment && { comment }),
          }
        : x.subject.id === a.subject.id &&
            x.step > a.step &&
            decision !== "approved"
          ? { ...x, decision: "skipped" as const }
          : x,
    ),
    ...(a.subject.type === "requisition" &&
      subjectStatus && {
        requisitions: d.requisitions.map((r) =>
          r.id === a.subject.id
            ? {
                ...r,
                status: subjectStatus,
                ...(subjectStatus === "approved" && {
                  approvedAmount: a.amount,
                }),
                ...(subjectStatus === "changes-requested" && {
                  infoRequest: {
                    message: comment!,
                    byId: user.id,
                    at: nowIso(),
                  },
                }),
              }
            : r,
        ),
      }),
    ...(a.subject.type === "bill" &&
      subjectStatus && {
        bills: d.bills.map((b) =>
          b.id === a.subject.id
            ? {
                ...b,
                status:
                  subjectStatus === "approved"
                    ? ("approved" as const)
                    : ("draft" as const),
              }
            : b,
        ),
      }),
    ...(a.subject.type === "payout" &&
      (subjectStatus === "approved" || subjectStatus === "rejected") && {
        payouts: d.payouts.map((p) =>
          p.id === a.subject.id ? { ...p, status: subjectStatus } : p,
        ),
      }),
    // Contract: rejected / sent back → draft again; approved stays pending-approval
    // (contractApproved() then lets the owner mark it signed).
    ...(a.subject.type === "contract" &&
      (subjectStatus === "rejected" || subjectStatus === "changes-requested") && {
        contracts: d.contracts.map((c) =>
          c.id === a.subject.id ? { ...c, status: "draft" as const } : c,
        ),
      }),
    // Commission adjustment: approved → new amount; otherwise the pending change is dropped.
    ...(a.subject.type === "commission-adjustment" &&
      subjectStatus && {
        commissions: d.commissions.map((c) =>
          c.id === a.subject.id && c.pendingAdjustment
            ? {
                ...c,
                ...(subjectStatus === "approved" && {
                  amount: c.pendingAdjustment.amount,
                }),
                pendingAdjustment: undefined,
              }
            : c,
        ),
      }),
    ...(a.subject.type === "purchase-order" &&
      subjectStatus && {
        purchaseOrders: d.purchaseOrders.map((p) =>
          p.id === a.subject.id
            ? {
                ...p,
                status:
                  subjectStatus === "approved"
                    ? ("sent" as const)
                    : ("draft" as const),
              }
            : p,
        ),
      }),
    ...note(
      d,
      subjectStatus || decision !== "approved"
        ? a.requesterId
        : after
          ? approverFor(d, after.approverRole, a.departmentId)?.id
          : undefined,
      {
        type: "approval",
        title:
          decision === "approved"
            ? subjectStatus
              ? `${a.subject.ref} approved`
              : `${a.subject.ref} needs your approval`
            : decision === "rejected"
              ? `${a.subject.ref} rejected`
              : `${user.name} asked about ${a.subject.ref}`,
        body: comment ?? `${a.title} · ${money(a.amount)}`,
        href: requisition
          ? `/requisitions/${requisition.ref}`
          : `/approvals/${a.subject.type}/${a.subject.ref}`,
      },
    ),
  }));
  const contract =
    a.subject.type === "contract" && subjectStatus
      ? getDb().contracts.find((c) => c.id === a.subject.id)
      : undefined;
  if (contract)
    mutate((d) =>
      note(d, contract.ownerId, {
        type: "approval",
        title:
          subjectStatus === "approved"
            ? `${contract.ref} approved · ready to sign`
            : `${contract.ref} back to draft`,
        body:
          subjectStatus === "approved"
            ? `${contract.title} can now be signed.`
            : (comment ?? `${contract.title} was ${subjectStatus}.`),
        href: `/contracts/${encodeURIComponent(contract.ref)}`,
      }),
    );
  if (subjectStatus && a.departmentId === "ecommerce")
    applyEcommerceApproval(a, subjectStatus);
  if (subjectStatus && a.departmentId === "events")
    applyEventsApproval(a, subjectStatus);
  audit({
    action:
      decision === "approved"
        ? "approve"
        : decision === "rejected"
          ? "reject"
          : "update",
    entity: { type: a.subject.type, id: a.subject.id },
    entityRef: a.subject.ref,
    summary: `${decision === "approved" ? "Approved" : decision === "rejected" ? "Rejected" : "Asked for info on"} ${a.title}${comment ? `: ${comment}` : ""}`,
    diff: { decision: ["pending", decision] },
    ...(delegated && onBehalfAudit(delegated.absent)),
  });
  return {
    last,
    subjectStatus,
    next: after && !subjectStatus ? after.approverRole : undefined,
  };
}

/** Decides the current step. Rejections and info requests stop the chain; the last approval approves the subject. Returns an undo token (15 s). */
export const decideApproval = (
  approvalId: string,
  decision: Decision,
  comment?: string,
) =>
  request(() => {
    const { result, token } = snapshot(() =>
      decideOne(approvalId, decision, comment),
    );
    return { ...result, undo: token };
  });

/** S63 swipe-to-approve: only when `quickApproveFor` allows it (checks pass, within limit, no pay choice). */
export const quickApprove = (approvalId: string) =>
  request(() => {
    const db = getDb();
    const a =
      db.approvals.find((x) => x.id === approvalId) ?? notFound("Approval");
    if (!quickApproveFor(db, actor(), a))
      throw new ApiError(
        "This one needs a closer look. Open it to approve.",
        "invalid",
      );
    const { result, token } = snapshot(() => decideOne(approvalId, "approved"));
    return { ...result, undo: token };
  });

/** S36 batch approve: small items only (≤ 200,000 RWF each). */
export const batchApprove = (approvalIds: string[]) =>
  request(() => {
    const db = getDb();
    const items = approvalIds.map(
      (id) => db.approvals.find((a) => a.id === id) ?? notFound("Approval"),
    );
    const big = items.find((a) => a.amount > BATCH_APPROVE_MAX);
    if (big)
      throw new ApiError(
        `${big.subject.ref} is above ${money(BATCH_APPROVE_MAX)}. Review it on its own.`,
        "invalid",
      );
    const { token } = snapshot(() =>
      items.forEach((a) => decideOne(a.id, "approved")),
    );
    return {
      count: items.length,
      total: items.reduce((s, a) => s + a.amount, 0),
      undo: token,
    };
  });

/** Restores everything a decision changed (Undo in the toast). */
export const undoDecision = (token: string) =>
  request(() => {
    const u = undoStore.get(token);
    if (!u || Date.now() - u.at > 15_000)
      throw new ApiError(
        "Too late to undo. Ask the requester to resubmit.",
        "conflict",
      );
    undoStore.delete(token);
    mutate(() => u.patch);
    audit({
      action: "update",
      entity: { type: "approval", id: token },
      entityRef: "undo",
      summary: "Undid a decision",
    });
  });

const CANCELLABLE: Requisition["status"][] = [
  "draft",
  "pending-approval",
  "changes-requested",
];
/** The requester withdraws a requisition that hasn't been approved; open approval steps are skipped. */
export const cancelRequisition = (id: string) =>
  request(() => {
    const db = getDb();
    const r =
      db.requisitions.find((x) => x.id === id) ?? notFound("Requisition");
    const user = actor();
    if (r.requesterId !== user.id)
      throw new ApiError(
        "Only the person who asked can cancel this request.",
        "forbidden",
      );
    if (!CANCELLABLE.includes(r.status))
      throw new ApiError(
        "This request is already approved. Ask Finance to stop the payment instead.",
        "conflict",
      );
    const prev = r.status;
    mutate((d) => ({
      requisitions: d.requisitions.map((x) =>
        x.id === id ? { ...x, status: "cancelled" as const } : x,
      ),
      approvals: d.approvals.map((a) =>
        a.subject.id === id && a.decision === "pending"
          ? { ...a, decision: "skipped" as const }
          : a,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "requisition", id },
      entityRef: r.ref,
      summary: `Cancelled ${r.title}`,
      diff: { status: [prev, "cancelled"] },
    });
    return { ref: r.ref, prev };
  });

// ── Finance: return, pay (S33) ────────────────────────────────────────────
/** "Return / ask info": back to the requester with a message; open steps are skipped. */
export const returnRequisition = (ref: string, message: string) =>
  request(() => {
    const user = actor();
    const r = find(ref);
    const myStep = openApprovals(getDb()).find(
      (a) => a.subject.id === r.id && a.approverRole === user.role,
    );
    if (!isFinance(user) && !myStep)
      throw new ApiError(
        "Only Finance or the current approver can send this back.",
        "forbidden",
      );
    if (!["pending-approval", "approved"].includes(r.status))
      throw new ApiError(`${r.ref} can't be sent back now.`, "conflict");
    if (message.trim().length < 5)
      throw new ApiError("Say what you need from the requester.", "invalid");
    const requester = getDb().users.find((u) => u.id === r.requesterId);
    mutate((d) => ({
      requisitions: d.requisitions.map((x) =>
        x.id === r.id
          ? {
              ...x,
              status: "changes-requested" as const,
              infoRequest: {
                message: message.trim(),
                byId: user.id,
                at: nowIso(),
              },
            }
          : x,
      ),
      approvals: d.approvals.map((a) =>
        a.subject.id === r.id && a.decision === "pending"
          ? { ...a, decision: "skipped" as const }
          : a,
      ),
      ...note(d, r.requesterId, {
        title: `${r.ref} needs more info`,
        body: message.trim(),
        href: `/requisitions/${r.ref}/edit`,
      }),
    }));
    audit({
      action: "update",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Returned to ${requester?.name ?? "requester"}: ${message.trim()}`,
      diff: { status: [r.status, "changes-requested"] },
    });
    return { requester: requester?.name ?? "the requester" };
  });

export type PaymentInput = {
  accountId: string;
  method: Transaction["method"];
  date: string;
  reference: string;
};
/** Pays an approved requisition: money out of the account, receipts due in 7 days, requester notified. */
export const recordRequisitionPayment = (ref: string, p: PaymentInput) =>
  request(() => {
    const user = authorize("transactions", "edit");
    const db = getDb();
    const r = find(ref);
    if (r.status !== "approved")
      throw new ApiError(
        `${r.ref} must be approved before it's paid.`,
        "conflict",
      );
    if (!p.accountId)
      throw new ApiError("Choose the account to pay from.", "invalid");
    if (p.reference.trim().length < 4)
      throw new ApiError(
        "Enter the bank or MoMo transaction reference.",
        "invalid",
      );
    if (!p.date || p.date > today())
      throw new ApiError("Payment date can't be in the future.", "invalid");
    const amount = r.approvedAmount ?? requisitionTotal(r);
    const balance = accountBalance(db, p.accountId);
    if (balance < amount)
      throw new ApiError(
        `Account balance ${money(balance)} is less than ${money(amount)}.`,
        "invalid",
      );
    const txId = newId("tx");
    const paidAt = `${p.date}T${nowIso().slice(11)}`;
    mutate((d) => ({
      requisitions: d.requisitions.map((x) =>
        x.id === r.id
          ? {
              ...x,
              status: "paid" as const,
              payment: {
                accountId: p.accountId,
                method: p.method,
                paidAt,
                transactionId: txId,
              },
            }
          : x,
      ),
      transactions: [
        ...d.transactions,
        {
          id: txId,
          ref: nextRef(d.transactions, "TX", "2026", 6),
          createdAt: nowIso(),
          createdBy: user.id,
          date: p.date,
          amount,
          direction: "out",
          accountId: p.accountId,
          ledgerCode: r.category || "5800",
          departmentId: r.departmentId,
          method: p.method,
          description: `${r.ref} – ${r.title}`,
          counterparty: r.payee.name,
          reference: p.reference.trim(),
          status: "cleared",
          source: { type: "requisition", id: r.id },
        },
      ],
      ...note(d, r.requesterId, {
        type: "payment",
        title: `${r.ref} paid · upload receipts`,
        body: `${money(amount)} paid to ${r.payee.name}. Upload receipts by ${addDays(p.date, 7)}.`,
        href: `/requisitions/${r.ref}/receipts`,
      }),
    }));
    audit({
      action: "update",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Paid ${money(amount)} to ${r.payee.name} (${p.reference.trim()})`,
      diff: { status: ["approved", "paid"] },
    });
    return { amount, payee: r.payee.name };
  });

/** Merged into receipts.ts (one reminder for requisitions); kept as an alias for old callers. */
export { sendReceiptReminder } from "./receipts.ts";

// ── Receipts and reconciliation (S35) ─────────────────────────────────────
export type NewReceipt = Pick<
  Receipt,
  "vendor" | "amount" | "date" | "line"
> & { ebmNumber?: string; fileName?: string };
/** The requester (or Finance) uploads receipts after payment. */
export const addReceipts = (ref: string, list: NewReceipt[]) =>
  request(() => {
    const user = actor();
    const r = find(ref);
    if (r.requesterId !== user.id && !isFinance(user))
      throw new ApiError(
        "Only the requester or Finance can add receipts.",
        "forbidden",
      );
    if (r.status !== "paid" && r.status !== "receipts-submitted")
      throw new ApiError("Receipts are added after payment.", "conflict");
    if (!list.length)
      throw new ApiError("Add at least one receipt.", "invalid");
    for (const x of list) {
      if (!Number.isInteger(x.amount) || x.amount <= 0)
        throw new ApiError(
          "Receipt amount must be a whole number in RWF.",
          "invalid",
        );
      if (!x.vendor.trim())
        throw new ApiError("Say who issued the receipt.", "invalid");
    }
    const rows: Receipt[] = list.map((x) => ({
      id: newId("rcp"),
      createdAt: nowIso(),
      createdBy: user.id,
      requisitionId: r.id,
      amount: x.amount,
      date: x.date,
      vendor: x.vendor.trim(),
      status: "submitted",
      line: x.line,
      ...(x.ebmNumber?.trim() && { ebmNumber: x.ebmNumber.trim() }),
      text: [
        x.vendor.trim(),
        x.date,
        ...(x.fileName ? [x.fileName] : []),
        `TOTAL  ${x.amount.toLocaleString("en-US")} RWF`,
        x.ebmNumber?.trim() ? `EBM N°: ${x.ebmNumber.trim()}` : "No EBM number",
      ],
    }));
    const fm = approverFor(getDb(), "finance-manager", r.departmentId);
    mutate((d) => ({
      receipts: [...d.receipts, ...rows],
      requisitions: d.requisitions.map((x) =>
        x.id === r.id
          ? {
              ...x,
              status: "receipts-submitted" as const,
              infoRequest: undefined,
            }
          : x,
      ),
      ...note(d, fm?.id, {
        type: "reminder",
        title: `Receipts to check · ${r.ref}`,
        body: `${rows.length} receipt(s) for ${r.title}.`,
        href: `/requisitions/${r.ref}/reconcile`,
      }),
    }));
    audit({
      action: "create",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Uploaded ${rows.length} receipt(s)`,
    });
    return { count: rows.length };
  });

function reconcilePatch(
  r: Requisition,
  fn: (
    rec: NonNullable<Requisition["reconcile"]>,
  ) => NonNullable<Requisition["reconcile"]>,
) {
  const rec = r.reconcile ?? { actuals: r.items.map(() => null), accepted: [] };
  mutate((d) => ({
    requisitions: d.requisitions.map((x) =>
      x.id === r.id ? { ...x, reconcile: fn(rec) } : x,
    ),
  }));
}
const reconciler = (ref: string) => {
  const user = authorize("transactions", "edit");
  const r = find(ref);
  if (r.status !== "receipts-submitted")
    throw new ApiError(
      r.status === "reconciled"
        ? `${r.ref} is already complete.`
        : "There are no receipts to check yet.",
      "conflict",
    );
  return { user, r };
};

export const setReconcileActual = (
  ref: string,
  line: number,
  amount: number | null,
) =>
  request(() => {
    const { r } = reconciler(ref);
    if (amount !== null && (!Number.isInteger(amount) || amount < 0))
      throw new ApiError(
        "Actual amount must be a whole number in RWF.",
        "invalid",
      );
    reconcilePatch(r, (rec) => ({
      ...rec,
      actuals: r.items.map((_, i) =>
        i === line ? amount : (rec.actuals[i] ?? null),
      ),
    }));
  });

export const acceptReceipt = (ref: string, receiptId: string, reason: string) =>
  request(() => {
    const { user, r } = reconciler(ref);
    if (reason.trim().length < 3)
      throw new ApiError(
        "Reason is required to accept without EBM.",
        "invalid",
      );
    reconcilePatch(r, (rec) => ({
      ...rec,
      accepted: [
        ...rec.accepted.filter((a) => a.receiptId !== receiptId),
        { receiptId, reason: reason.trim(), byId: user.id },
      ],
    }));
    audit({
      action: "update",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Accepted a receipt without EBM: ${reason.trim()}`,
    });
  });

/** Ask for a better receipt: the chosen receipts are rejected and the request goes back to "receipts due". */
export const requestNewReceipt = (
  ref: string,
  receiptIds: string[],
  message: string,
) =>
  request(() => {
    const { r } = reconciler(ref);
    if (!receiptIds.length)
      throw new ApiError("Pick the receipt to replace.", "invalid");
    if (message.trim().length < 5)
      throw new ApiError("Say what's wrong with the receipt.", "invalid");
    const user = actor();
    mutate((d) => ({
      receipts: d.receipts.map((x) =>
        receiptIds.includes(x.id) ? { ...x, status: "rejected" as const } : x,
      ),
      requisitions: d.requisitions.map((x) =>
        x.id === r.id
          ? {
              ...x,
              status: "paid" as const,
              infoRequest: {
                message: message.trim(),
                byId: user.id,
                at: nowIso(),
              },
            }
          : x,
      ),
      ...note(d, r.requesterId, {
        type: "reminder",
        title: `New receipt needed · ${r.ref}`,
        body: message.trim(),
        href: `/requisitions/${r.ref}/reconcile`,
      }),
    }));
    audit({
      action: "update",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Asked for a new receipt: ${message.trim()}`,
    });
    return {
      requester:
        getDb().users.find((u) => u.id === r.requesterId)?.name ??
        "the requester",
    };
  });

export const rejectReceipts = (ref: string, reason: string) =>
  request(() => {
    const { user, r } = reconciler(ref);
    if (reason.trim().length < 5)
      throw new ApiError("Say why the receipts are rejected.", "invalid");
    mutate((d) => ({
      receipts: d.receipts.map((x) =>
        x.requisitionId === r.id && x.status === "submitted"
          ? { ...x, status: "rejected" as const }
          : x,
      ),
      requisitions: d.requisitions.map((x) =>
        x.id === r.id
          ? {
              ...x,
              status: "paid" as const,
              reconcile: undefined,
              infoRequest: {
                message: reason.trim(),
                byId: user.id,
                at: nowIso(),
              },
            }
          : x,
      ),
      ...note(d, r.requesterId, {
        type: "reminder",
        title: `Receipts rejected · ${r.ref}`,
        body: reason.trim(),
        href: `/requisitions/${r.ref}/reconcile`,
      }),
    }));
    audit({
      action: "reject",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Rejected receipts: ${reason.trim()}`,
      diff: { status: ["receipts-submitted", "paid"] },
    });
    return {
      requester:
        getDb().users.find((u) => u.id === r.requesterId)?.name ??
        "the requester",
    };
  });

/** Unspent cash handed back: money into the account, and the same ledger line goes down. */
export const recordCashReturn = (
  ref: string,
  p: { accountId: string; amount: number; reference: string; date: string },
) =>
  request(() => {
    const { user, r } = reconciler(ref);
    if (!p.accountId)
      throw new ApiError("Choose the account the money went into.", "invalid");
    if (!Number.isInteger(p.amount) || p.amount <= 0)
      throw new ApiError("Amount must be a whole number in RWF.", "invalid");
    if (p.reference.trim().length < 4)
      throw new ApiError("Enter the MoMo or deposit reference.", "invalid");
    if (!p.date || p.date > today())
      throw new ApiError("The date can't be in the future.", "invalid");
    const view = reconcileView(getDb(), r);
    if (p.amount !== view.unspent)
      throw new ApiError(
        `The unspent amount is ${money(view.unspent)}.`,
        "invalid",
      );
    const prev = r.reconcile?.returned;
    const txId = newId("tx");
    const account =
      getDb().accounts.find((a) => a.id === p.accountId) ?? notFound("Account");
    mutate((d) => ({
      transactions: [
        ...d.transactions.map((t) =>
          prev && t.id === prev.transactionId
            ? { ...t, status: "void" as const }
            : t,
        ),
        {
          id: txId,
          ref: nextRef(d.transactions, "TX", "2026", 6),
          createdAt: nowIso(),
          createdBy: user.id,
          date: p.date,
          amount: p.amount,
          direction: "in",
          accountId: p.accountId,
          ledgerCode: r.category || "5800",
          departmentId: r.departmentId,
          method:
            account.kind === "momo"
              ? "momo"
              : account.kind === "cash"
                ? "cash"
                : "bank",
          description: `${r.ref} – unspent cash returned`,
          counterparty:
            getDb().users.find((u) => u.id === r.requesterId)?.name ??
            "Requester",
          reference: p.reference.trim(),
          status: "cleared",
          source: { type: "requisition", id: r.id },
        },
      ],
    }));
    reconcilePatch(r, (rec) => ({
      ...rec,
      returned: {
        amount: p.amount,
        accountId: p.accountId,
        reference: p.reference.trim(),
        date: p.date,
        transactionId: txId,
      },
    }));
    audit({
      action: "create",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Recorded ${money(p.amount)} returned into ${account.name}`,
    });
    return { account: account.name };
  });

/** Mark complete: every line has a receipt or reason, unspent cash is back; books the actual and closes the advance. */
export const completeReconciliation = (ref: string) =>
  request(() => {
    const { user, r } = reconciler(ref);
    const view = reconcileView(getDb(), r);
    if (view.blockers.length) throw new ApiError(view.blockers[0]!, "invalid");
    mutate((d) => ({
      requisitions: d.requisitions.map((x) =>
        x.id === r.id
          ? {
              ...x,
              status: "reconciled" as const,
              reconcile: {
                ...(x.reconcile ?? { actuals: [], accepted: [] }),
                actuals: view.lines.map((l) => l.actual),
                completedAt: nowIso(),
                completedBy: user.id,
              },
            }
          : x,
      ),
      receipts: d.receipts.map((x) =>
        x.requisitionId === r.id && x.status === "submitted"
          ? { ...x, status: "accepted" as const }
          : x,
      ),
      ...note(d, r.requesterId, {
        type: "payment",
        title: `${r.ref} closed`,
        body: `${money(view.actual)} booked. Thanks for the receipts.`,
        href: `/requisitions/${r.ref}`,
      }),
    }));
    const budget = requisitionBudget(getDb(), r.departmentId, r.category, r.id);
    audit({
      action: "update",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Booked ${money(view.actual)}${budget ? ` to ${budget.label}` : ""} and closed the advance`,
      diff: { status: ["receipts-submitted", "reconciled"] },
    });
    return { actual: view.actual, budget: budget?.label };
  });

// ── Approval rules (S37) ──────────────────────────────────────────────────
export const getApprovalFlow = (subject: ApprovalSubject) =>
  request(() => {
    authorize("settings", "view");
    const db = getDb();
    return {
      rules: rulesFor(db.approvalRules, subject),
      versions: db.approvalRuleVersions
        .filter((v) => v.subject === subject)
        .sort((a, b) => b.version - a.version),
      counts: Object.fromEntries(
        [...new Set(db.approvalRules.map((r) => r.subject))].map((s) => [
          s,
          db.approvalRules.filter((r) => r.subject === s).length,
        ]),
      ) as Partial<Record<ApprovalSubject, number>>,
    };
  });

/** Publishes a flow's rules as a new version. Only new requests use them; requests in progress keep their path. */
export const publishApprovalRules = (
  subject: ApprovalSubject,
  rules: ApprovalRule[],
  noteText: string,
  changes: string[],
) =>
  request(() => {
    const user = authorize("settings", "edit");
    if (
      user.role !== "system-admin" &&
      user.role !== "finance-manager" &&
      user.role !== "ceo"
    )
      throw new ApiError(
        "Only admins and the Finance manager can change approval rules.",
        "forbidden",
      );
    if (noteText.trim().length < 5)
      throw new ApiError("Add a short change note.", "invalid");
    const problems = Object.values(ruleProblems(rules));
    if (problems.length) throw new ApiError(problems[0]!, "invalid");
    if (rules.filter((r) => r.fallback).length !== 1)
      throw new ApiError("Keep exactly one fallback rule.", "invalid");
    const db = getDb();
    const ordered = rules.map((r, i) => ({
      ...r,
      subject,
      order: r.fallback ? 99 : i,
    }));
    const version =
      Math.max(
        0,
        ...db.approvalRuleVersions
          .filter((v) => v.subject === subject)
          .map((v) => v.version),
      ) + 1;
    const inProgress = new Set(
      openApprovals(db)
        .filter((a) => a.subject.type === subject)
        .map((a) => a.subject.id),
    ).size;
    mutate((d) => ({
      approvalRules: [
        ...d.approvalRules.filter((r) => r.subject !== subject),
        ...ordered,
      ],
      approvalRuleVersions: [
        ...d.approvalRuleVersions,
        {
          id: newId("arv"),
          subject,
          version,
          publishedAt: nowIso(),
          publishedBy: user.id,
          note: noteText.trim(),
          changes,
          rules: ordered,
        },
      ],
    }));
    audit({
      action: "update",
      entity: { type: "approval-rules", id: subject },
      entityRef: `${subject} rules v${version}`,
      summary: `Published ${subject} approval rules v${version}: ${noteText.trim()}`,
    });
    return { version, inProgress };
  });

export type RequisitionListQuery = { scope: RequisitionScope; q?: string; stage?: string; dept?: string; category?: string; amount?: string; with?: string; sort?: string; cursor?: string; limit?: number };
const AMOUNTS: Record<string, [number, number]> = { lt500k: [0, 500_000], "500k-2m": [500_000, 2_000_000], "2m-5m": [2_000_000, 5_000_000], gte5m: [5_000_000, Infinity] };
export const pageRequisitions = async (p: RequisitionListQuery) => {
  const rows = await listRequisitions(p.scope);
  const base = rows.filter(
    (r) =>
      picked(p.dept, r.requisition.departmentId) &&
      picked(p.category, r.requisition.category) &&
      (!p.amount || p.amount.split(",").some((k) => AMOUNTS[k] && r.total >= AMOUNTS[k][0] && r.total < AMOUNTS[k][1])) &&
      picked(p.with, r.with?.user?.id ?? "") &&
      matches(p.q, r.requisition.ref, r.requisition.title, r.requisition.payee.name, r.requester?.name ?? ""),
  );
  const counts = tally(base, (r) => r.stage);
  return {
    ...paged(
      base.filter((r) => !p.stage || r.stage === p.stage),
      p,
      { ref: (r) => r.requisition.ref, dept: (r) => r.requisition.departmentId, requester: (r) => r.requester?.name ?? "", amount: (r) => r.total, status: (r) => r.requisition.status },
      "-ref",
    ),
    counts,
    needsMe: rows.filter((r) => r.needsMe).length,
    holders: [...new Map(rows.flatMap((r) => (r.with?.user ? [[r.with.user.id, r.with.user.name] as const] : [])))].map(([id, name]) => ({ id, name })),
    kpis: requisitionKpis(rows),
  };
};
