/** Server implementation of `data/contracts/operations.ts`. See docs/integration-B0.md. */
import { ifMatch, noteVersion } from "../http/versions.ts";
import type { ApprovalSubject, RoleSlug, User } from "../../domain/index.ts";
import type * as contract from "../contracts/operations.ts";
import { ApiError, http, newKey } from "../http/client.ts";
import { openApprovals } from "../selectors/operations.ts";
import { reconcileView } from "../selectors/requisitions.ts";
import { loadContext, num, serverId, toApprovals, toReceipt, toRequisition, type OpsDb } from "./ops-context.ts";

// Constants and synchronous helpers (pure).
export { ruleProblems, canSeeAllRequisitions, homeDepartment } from "../rules/operations.ts";
export { sendReceiptReminder } from "./receipts.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;
const req = (ref: string) => `/requisitions/${encodeURIComponent(ref)}`;
const post = async <T = Raw>(url: string, body: object = {}) => (await http.post<T>(url, body, { idempotencyKey: newKey() })).data;
const nameOf = (db: OpsDb, id: string) => db.users.find((u) => u.id === id)?.name ?? "the requester";

const toRow = (x: Raw) => ({
  ...x,
  requisition: toRequisition(x.requisition),
  total: Number(x.total),
  requester: x.requester as User,
  with: x.with && { label: x.with.label, user: x.with.userId ? ({ id: x.with.userId, name: x.with.name } as User) : undefined },
});

export const listRequisitions: typeof contract.listRequisitions = async (scope = "mine") => {
  // shortcut: the screen filters and totals client-side, so every page is loaded; move those to the server past a few hundred.
  const items: Raw[] = [];
  let cursor: string | undefined;
  do {
    const { data } = await http.get<Raw>("/requisitions", { params: { scope, limit: 100, cursor } });
    items.push(...data.items);
    cursor = data.nextCursor ?? undefined;
  } while (cursor);
  return items.map(toRow).sort((a, b) => b.requisition.ref.localeCompare(a.requisition.ref));
};

export const pageRequisitions: typeof contract.pageRequisitions = async (p) => {
  const { data: d } = await http.get<Raw>("/requisitions", { params: p });
  const money = (x: Raw) => ({ amount: Number(x.amount), count: x.count });
  const k = d.kpis;
  return {
    ...d,
    nextCursor: d.nextCursor ?? null,
    items: d.items.map(toRow),
    // First page only.
    kpis: k && { requested: money(k.requested), pending: money(k.pending), toPay: money(k.toPay), paid: money(k.paid), receiptsMissing: money(k.receiptsMissing), overdue: k.overdue },
  };
};

export const getRequisition: typeof contract.getRequisition = async (ref) => {
  const { data } = await http.get<Raw>(req(ref));
  const requisition = toRequisition(data.requisition);
  const receipts = data.receipts.map(toReceipt);
  const b = data.budget;
  return {
    requisition,
    row: toRow(data.row),
    total: Number(data.total),
    approvals: data.approvals ? toApprovals({ ...data.approvals, subjectType: "requisition", subjectId: requisition.id, subjectRef: requisition.ref, title: requisition.title, amount: data.total, departmentId: requisition.departmentId, requesterId: requisition.requesterId, createdAt: requisition.submittedAt }) : [],
    receipts,
    budget: b && { label: `${b.code}`, code: b.code, budget: Number(b.budget), spent: Number(b.spent), committed: Number(b.committed) },
    reconcile: reconcileView({ receipts }, requisition),
    transactions: data.transactions.map((t: Raw) => ({ ...t, amount: Number(t.amount) })),
  };
};

export const createDraftRequisition: typeof contract.createDraftRequisition = async (linked) => toRequisition(await post("/requisitions", { linked }));

export const saveRequisitionDraft: typeof contract.saveRequisitionDraft = async (ref, patch) => {
  const { data } = await http.patch<Raw>(req(ref), {
    ...patch,
    ...(patch.items && { items: patch.items.map((i) => ({ ...i, unitPrice: String(i.unitPrice) })) }),
    ...("link" in patch && { link: patch.link ?? null }),
  }, ifMatch(ref));
  noteVersion(ref, data.version);
  return { savedAt: data.savedAt };
};

export const submitRequisition: typeof contract.submitRequisition = async (ref) => {
  const data = await post(`${req(ref)}/submit`);
  return { requisition: toRequisition(data.requisition), route: data.route as RoleSlug[], firstApprover: undefined };
};

export const discardRequisitionDraft: typeof contract.discardRequisitionDraft = async (ref) => {
  await http.delete(req(ref));
  return { ref };
};

const mineOf = (db: OpsDb) => openApprovals(db).filter((a) => db.decidable.has(a.id));

export const listMyApprovals: typeof contract.listMyApprovals = async () => mineOf(await loadContext());

export const listInbox: typeof contract.listInbox = async () => {
  const [db, { data: me }] = await Promise.all([loadContext(), http.get<{ user: User }>("/me")]);
  const mine = mineOf(db);
  const open = openApprovals(db);
  const user = me.user;
  const visible = open.filter((a) => user.role !== "department-manager" || a.departmentId === user.department);
  const decided = db.approvals
    .filter((a) => a.approverId === user.id && a.decision !== "pending" && a.decision !== "skipped")
    .sort((a, b) => (b.decidedAt ?? "").localeCompare(a.decidedAt ?? ""));
  const asked = decided.filter((a) => a.decision === "changes-requested" && !open.some((o) => o.subject.id === a.subject.id));
  return { mine, visible, decided, asked };
};

const ROUTE = { approved: "approve", rejected: "reject", "changes-requested": "request-changes" } as const;

export const decideApproval: typeof contract.decideApproval = async (approvalId, decision, comment) => {
  const id = serverId(approvalId);
  const data = await post(`/approvals/${id}/${ROUTE[decision]}`, { comment });
  const last = data.status !== "pending";
  return { last, subjectStatus: last ? data.status : undefined, next: data.nextRole, undo: id };
};

export const quickApprove: typeof contract.quickApprove = async (approvalId) => {
  const id = serverId(approvalId);
  const data = await post(`/approvals/${id}/quick-approve`);
  const last = data.status !== "pending";
  return { last, subjectStatus: last ? data.status : undefined, next: data.nextRole, undo: id };
};

export const batchApprove: typeof contract.batchApprove = async (approvalIds) => {
  const data = await post("/approvals/batch", { ids: approvalIds.map(serverId) });
  return { count: data.count, total: Number(data.total), undo: (data.ids as string[]).join(",") };
};

export const undoDecision: typeof contract.undoDecision = async (token) => {
  for (const id of token.split(",")) await post(`/approvals/${id}/undo`);
};

export const cancelRequisition: typeof contract.cancelRequisition = async (id) => {
  const r = (await loadContext("requisition", id)).requisitions.find((x) => x.id === id);
  if (!r) throw new ApiError("Requisition not found.", "not-found");
  await http.post(`${req(r.ref)}/cancel`);
  return { ref: r.ref, prev: r.status };
};

export const returnRequisition: typeof contract.returnRequisition = async (ref, message) => {
  await http.post(`${req(ref)}/return`, { message });
  return { requester: "the requester" };
};

export const recordRequisitionPayment: typeof contract.recordRequisitionPayment = async (ref, p) => {
  const data = await post(`${req(ref)}/pay`, p);
  return { amount: Number(data.amount), payee: data.requisition.payee.name };
};

export const addReceipts: typeof contract.addReceipts = async (ref, list) => {
  const data = await post(`${req(ref)}/receipts/batch`, { receipts: list.map((x) => ({ ...x, amount: String(x.amount) })) });
  return { count: data.items.length };
};

export const setReconcileActual: typeof contract.setReconcileActual = async (ref, line, amount) => {
  await http.put(`${req(ref)}/reconcile/actuals/${line}`, { amount: amount === null || amount === undefined ? null : String(amount) }, ifMatch(ref));
};

export const acceptReceipt: typeof contract.acceptReceipt = async (ref, receiptId, reason) => {
  await http.post(`${req(ref)}/receipts/${receiptId}/accept`, { reason });
};

export const requestNewReceipt: typeof contract.requestNewReceipt = async (ref, receiptIds, message) => {
  const { data } = await http.post<Raw>(`${req(ref)}/receipts/request-new`, { receiptIds, message });
  return { requester: nameOf(await loadContext("requisition"), data.requesterId) };
};

export const rejectReceipts: typeof contract.rejectReceipts = async (ref, reason) => {
  const { data } = await http.post<Raw>(`${req(ref)}/receipts/reject`, { reason });
  return { requester: nameOf(await loadContext("requisition"), data.requesterId) };
};

export const recordCashReturn: typeof contract.recordCashReturn = async (ref, p) => {
  await post(`${req(ref)}/cash-returns`, { ...p, amount: String(p.amount) });
  return { account: (await loadContext("requisition")).accounts.find((a) => a.id === p.accountId)?.name ?? "the account" };
};

export const completeReconciliation: typeof contract.completeReconciliation = async (ref) => {
  const data = await post(`${req(ref)}/reconcile/complete`);
  return { actual: num(data.actual)!, budget: undefined };
};

export const getApprovalFlow: typeof contract.getApprovalFlow = async (subject: ApprovalSubject) => {
  const { data } = await http.get<Raw>(`/approval-flows/${subject}`);
  // The screens look the publisher up by id.
  return { ...data, versions: data.versions.map((v: Raw) => ({ ...v, publishedBy: v.publishedById })) };
};

export const publishApprovalRules: typeof contract.publishApprovalRules = async (subject, rules, note, changes) =>
  post(`/approval-flows/${subject}/versions`, { rules, note, changes });
