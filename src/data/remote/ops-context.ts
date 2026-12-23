/** `GET /approvals/context` mapped to the store shape, so the pure selectors run on server data. */
import type { Approval, ApprovalRule, ApprovalSubject, Receipt, Requisition, RoleSlug } from "../../domain/index.ts";
import { http } from "../http/client.ts";
import type { DB } from "../schema.ts";

/** Server summary of a non-requisition subject, keyed by subject id. */
export type ApprovalDetail = { counterparty?: string; lines: { description: string; qty?: number; unitPrice?: number; total: number }[] };
export type OpsDb = DB & { decidable: ReadonlySet<string>; quick: ReadonlySet<string>; details: ReadonlyMap<string, ApprovalDetail> };

// Server rows: the domain records with money as digit strings and nulls for absent values.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;
export const num = (v: Raw) => (v === null || v === undefined ? undefined : Number(v));
const clean = <T>(o: Raw): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null)) as T;

export function toRequisition(r: Raw): Requisition {
  const rec = r.reconcile;
  return clean({
    ...r,
    items: r.items.map((i: Raw) => ({ ...i, unitPrice: Number(i.unitPrice) })),
    approvedAmount: num(r.approvedAmount),
    cashReturnDeclared: r.cashReturnDeclared && { ...r.cashReturnDeclared, amount: Number(r.cashReturnDeclared.amount) },
    reconcile: rec && clean({ ...rec, actuals: rec.actuals.map((a: Raw) => (a === null ? null : Number(a))), returned: rec.returned && { ...rec.returned, amount: Number(rec.returned.amount) } }),
  });
}
export const toReceipt = (x: Raw): Receipt => clean({ ...x, amount: Number(x.amount), vat: num(x.vat) });

/**
 * One domain Approval per step. The current step carries the server's approval id (what the decide
 * routes take); the others are suffixed. `serverId` strips the suffix.
 */
export function toApprovals(a: Raw): Approval[] {
  return a.steps.map((s: Raw) =>
    clean<Approval>({
      id: s.step === a.currentStep ? a.id : `${a.id}:${s.step}`,
      createdAt: a.createdAt,
      subject: { type: a.subjectType as ApprovalSubject, id: a.subjectId, ref: a.subjectRef },
      title: a.title,
      amount: Number(a.amount),
      departmentId: a.departmentId,
      requesterId: a.requesterId,
      step: s.step,
      approverRole: s.approverRole as RoleSlug,
      decision: s.decision,
      dueAt: s.dueAt,
      approverId: s.approverId,
      decidedAt: s.decidedAt,
      comment: s.comment,
    }),
  );
}
export const serverId = (id: string) => id.split(":")[0]!;

const YEAR = () => Number(new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Kigali" }).slice(0, 4));

/** Collections the context does not carry read as empty. */
const withEmpty = (data: Partial<OpsDb>): OpsDb => {
  const none: never[] = [];
  return new Proxy(data, { get: (t, k) => (k in t ? t[k as keyof OpsDb] : none) }) as OpsDb;
};
export const EMPTY_OPS_DB = withEmpty({ decidable: new Set(), quick: new Set(), details: new Map() });

export type OpsScreen = "home" | "inbox" | "requisition" | "rules";

export async function loadContext(screen: OpsScreen = "inbox", id?: string): Promise<OpsDb> {
  const { data: c } = await http.get<Raw>("/approvals/context", { params: { screen, id } });
  // Newest round per record only: an earlier, sent-back round would block the new ladder.
  const latest = new Map<string, Raw>();
  for (const a of c.approvals) if (!latest.has(a.subjectId)) latest.set(a.subjectId, a);
  const year = YEAR();
  const budgets = new Map<string, Raw>();
  for (const l of c.budgets) {
    const b = budgets.get(l.departmentId) ?? { id: l.departmentId, departmentId: l.departmentId, fiscalYear: year, lines: [] };
    b.lines.push({ ledgerCode: l.ledgerCode, amount: Number(l.amount) });
    budgets.set(l.departmentId, b);
  }
  return withEmpty({
    decidable: new Set<string>(c.decidable),
    quick: new Set<string>(c.quick),
    details: new Map<string, ApprovalDetail>(
      c.approvals.flatMap((a: Raw) =>
        a.detail ? [[a.subjectId, { ...a.detail, lines: a.detail.lines.map((l: Raw) => ({ ...l, unitPrice: num(l.unitPrice), total: Number(l.total) })) }]] : [],
      ),
    ),
    approvals: [...latest.values()].flatMap(toApprovals),
    requisitions: c.requisitions.map(toRequisition),
    receipts: c.receipts.map(toReceipt),
    approvalRules: c.rules as ApprovalRule[],
    users: c.users.map((u: Raw) => clean({ ...u, approvalLimit: num(u.approvalLimit), createdAt: "", phone: "", email: "" })),
    delegations: c.delegations,
    accounts: c.accounts.map((a: Raw) => ({ ...a, openingBalance: Number(a.balance), openingDate: "2000-01-01" })),
    budgets: [...budgets.values()],
    // Spend arrives summed per department and code; one synthetic row each gives the selectors the same totals.
    transactions: c.spend.map((s: Raw) => ({ id: `${s.departmentId}-${s.ledgerCode}`, departmentId: s.departmentId, ledgerCode: s.ledgerCode, amount: Number(s.amount), direction: "out", status: "cleared", date: `${year}-01-01`, accountId: "" })) as DB["transactions"],
    events: c.events,
    properties: c.properties,
    units: c.units,
    tenants: c.tenants,
    suppliers: c.suppliers,
    loginEvents: c.loginEvents,
  });
}
