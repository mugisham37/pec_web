/** Server implementation of `data/contracts/finance.ts`. See docs/integration-B0.md. */
import { ifMatch } from "../http/versions.ts";
import type { Account, Approval, Bill, Invoice, LedgerAccount, Transaction } from "../../domain/index.ts";
import { today } from "../clock.ts";
import type * as contract from "../contracts/finance.ts";
import { ApiError, http, newKey  } from "../http/client.ts";
import { wire } from "./finance-wire.ts";

// Constants and synchronous helpers.
export { splitErrors, invoiceIssueErrors, billErrors } from "../rules/finance.ts";

/* eslint-disable @typescript-eslint/no-explicit-any -- wire rows; the exported `typeof contract.x` is the contract */
type Row = any;

const enc = encodeURIComponent;
const get = async <T = Row>(url: string, params?: object) => wire<T>((await http.get(url, { params })).data);
const post = async <T = Row>(url: string, body: object = {}) => wire<T>((await http.post(url, body, { idempotencyKey: newKey() })).data);
/** For lists a viewer may not be allowed to read: an empty list, not an error page. */
const optional = <T>(p: Promise<T>, fallback: NoInfer<T>) =>
  p.catch((e: unknown) => {
    if (e instanceof ApiError && e.code === "forbidden") return fallback;
    throw e;
  });
// shortcut: screens that total or search a whole list read every page; move them to server filters past a few thousand rows.
async function all(url: string, params: object = {}): Promise<{ items: Row[]; counts?: Row }> {
  const items: Row[] = [];
  let cursor: string | undefined;
  let page: Row;
  let counts: Row | undefined;
  do {
    page = await get(url, { ...params, limit: 100, cursor });
    counts ??= page.counts;
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return { counts, items };
}

// Screens act on ids, the server on refs: remember what was loaded.
const refs = new Map<string, string>();
const seenTx = new Map<string, Transaction>();
const seen = <T extends { id: string; ref: string }>(row: T) => (refs.set(row.id, row.ref), row);
const refOf = (id: string) => enc(refs.get(id) ?? id);

const OWN_LINES = new Set(["manual", "statement", "import", "split", "petty-cash", "transfer", "transfer-pair"]);
function toTx({ sourceType, sourceId, ...t }: Row): Transaction {
  const tx: Transaction = { ...t, source: sourceType && !OWN_LINES.has(sourceType) ? { type: sourceType, id: sourceId } : undefined };
  seenTx.set(tx.id, tx);
  return seen(tx);
}
const tx = (id: string) => {
  const t = seenTx.get(id);
  if (!t) throw new ApiError("Reload the page and try again.", "conflict");
  return t;
};

/* ───────────── Undo ───────────── */

/** A token names the server's undo command: "<kind>|<args…>". */
const token = (...parts: string[]) => parts.join("|");
export const undoFinance: typeof contract.undoFinance = async (t) => {
  const [kind, a, b, c] = t.split("|") as [string, string, string, string];
  const ref = enc(a ?? "");
  if (kind === "match" || kind === "transfer" || kind === "split") await post(`/transactions/${ref}/${kind}/undo`);
  else if (kind === "exclude") await post(`/transactions/${ref}/restore`);
  else if (kind === "category") await post(`/transactions/${ref}/category/undo`, { ledgerCode: b, departmentId: c });
  else if (kind === "reject") await post(`/bills/${ref}/restore`);
  else if (kind === "unmatch") await post(`/statement-lines/${ref}/match`, { txId: b });
  else if (kind === "entry") await http.delete(`/statement-lines/${ref}/entry`);
  else throw new ApiError("This can't be undone. Change it by hand instead.", "conflict");
};

/* ───────────── Lookups, overview, accounts ───────────── */

const listAccounts = async () => {
  const rows = await optional(get<Row[]>("/accounts"), []);
  return rows.map(({ balance, series, ...account }: Row) => ({ account: account as Account, balance: balance as number, trend: series as number[] }));
};
export const getFinanceRefs: typeof contract.getFinanceRefs = async () => {
  const [rows, ledgerAccounts] = await Promise.all([listAccounts(), optional(get<LedgerAccount[]>("/ledger-accounts"), [])]);
  return { rows, ledgerAccounts };
};
export const getAccounts: typeof contract.getAccounts = async () => {
  const rows = await listAccounts();
  return { rows, total: rows.reduce((s, r) => s + r.balance, 0) };
};
export const getBillingParties: typeof contract.getBillingParties = async () => {
  const [customers, tenancies] = await Promise.all([
    optional(all("/customers", { kind: "company" }).then((p) => p.items), []),
    optional(all("/tenancies").then((p) => p.items), []),
  ]);
  const tenants = new Map<string, Row>(tenancies.flatMap((r) => (r.tenant?.kind === "company" ? [[r.tenant.id, r.tenant]] : [])));
  const party = (type: "customer" | "tenant") => (p: Row) => ({ type, id: p.id, name: p.name, tin: p.tin, email: p.email, phone: p.phone, address: p.address });
  return [...customers.map((c) => party("customer")(c.customer)), ...[...tenants.values()].map(party("tenant"))];
};
export const createAccount: typeof contract.createAccount = async ({ number, openingBalance, ...input }) => {
  const digits = number.replace(/\D/g, "");
  return post<Account & { createdBy: string }>("/accounts", { ...input, numberMasked: digits ? `••${digits.slice(-4)}` : "—", openingBalance: String(openingBalance), openingDate: today() });
};
export const transfer: typeof contract.transfer = async ({ fromId, toId, amount, purpose, date }) =>
  post("/transfers", { fromAccountId: fromId, toAccountId: toId, amount: String(amount), purpose, date });
export const reverseTransfer: typeof contract.reverseTransfer = async (transferId) => {
  await post(`/transfers/${enc(transferId)}/reverse`);
};
export const getFinanceOverview: typeof contract.getFinanceOverview = async (cur, prev) =>
  get("/finance/overview", { from: cur.from, to: cur.to, prevFrom: prev.from, prevTo: prev.to });

/* ───────────── Transactions ───────────── */

export const getTransactions: typeof contract.getTransactions = async (f) => {
  const page = await get("/transactions", {
    view: f.view,
    from: f.from,
    to: f.to,
    accountId: f.account,
    departmentId: f.dept,
    ledgerCode: f.category,
    q: f.q?.trim() || undefined,
    sort: f.sort,
    cursor: f.cursor,
    limit: f.limit ?? 100,
  });
  return { rows: page.items.map(toTx), counts: page.counts, totals: page.totals, nextCursor: page.nextCursor ?? null };
};
export const getTransaction: typeof contract.getTransaction = async (ref) => {
  const d = await get(`/transactions/${enc(ref)}`);
  return {
    tx: toTx(d.tx),
    account: d.account,
    candidates: d.candidates.map((c: Row) => ({
      ...c,
      invoice: seen({ id: c.invoice.id, ref: c.invoice.ref, customer: { name: c.invoice.customerName }, issueDate: c.invoice.issueDate, dueDate: c.invoice.dueDate, departmentId: c.invoice.departmentId, lines: c.invoice.lines } as Invoice),
      total: c.total ?? c.invoice.total,
    })),
    linked: d.linked,
    pair: d.pair && toTx(d.pair),
    locked: d.locked,
  };
};
export const matchTransaction: typeof contract.matchTransaction = async (txId, invoiceId) => {
  const ref = tx(txId).ref;
  const r = await post(`/transactions/${enc(ref)}/match`, { invoiceId });
  return { token: token("match", ref), invoice: { id: invoiceId, ref: r.invoice } as Invoice, overpaid: r.overpaid };
};
export const categoriseTransaction: typeof contract.categoriseTransaction = async (txId, input) => {
  const before = tx(txId);
  await http.patch(`/transactions/${enc(before.ref)}/category`, input, ifMatch(txId));
  const ledger = await optional(get<LedgerAccount[]>("/ledger-accounts"), []);
  return {
    token: token("category", before.ref, before.ledgerCode, before.departmentId),
    category: ledger.find((l) => l.code === input.ledgerCode)?.name ?? input.ledgerCode,
  };
};
export const markAsTransfer: typeof contract.markAsTransfer = async (txId, counterAccountId) => {
  const ref = tx(txId).ref;
  const r = await post(`/transactions/${enc(ref)}/transfer`, { counterAccountId });
  return { token: token("transfer", ref), counter: r.counter, found: r.found };
};
export const excludeTransaction: typeof contract.excludeTransaction = async (txId) => {
  const ref = tx(txId).ref;
  await post(`/transactions/${enc(ref)}/exclude`);
  return { token: token("exclude", ref) };
};
export const splitTransaction: typeof contract.splitTransaction = async (txId, parts) => {
  const ref = tx(txId).ref;
  await post(`/transactions/${enc(ref)}/split`, { parts: parts.map((p) => ({ ...p, amount: String(p.amount) })) });
  return { token: token("split", ref) };
};

/* ───────────── Reports, budgets ───────────── */

export const getPnl: typeof contract.getPnl = async (cur, cmp) => get("/reports/pnl", { from: cur.from, to: cur.to, cmpFrom: cmp.from, cmpTo: cmp.to });
export const getTrialBalance: typeof contract.getTrialBalance = async (asOf) => get("/reports/trial-balance", { asOf });
export const getBalanceSheet: typeof contract.getBalanceSheet = async (asOf, compareAsOf) => get("/reports/balance-sheet", { asOf, compareAsOf });
export const getPnlDrill: typeof contract.getPnlDrill = async (code, column, span) => {
  const d = await get("/reports/pnl/drill", { ledgerCode: code, column, from: span.from, to: span.to });
  // Journal lines: those that moved no money (invoices, bills) have no transaction ref.
  return {
    name: d.name,
    rows: d.rows.map((r: Row, i: number) => ({ ...r, id: String(i), ref: r.ref ?? "", description: r.memo, counterparty: r.counterparty ?? r.sourceType ?? "" }) as Transaction),
  };
};
export const getBudgetOverview: typeof contract.getBudgetOverview = async (fy) => get("/budgets", { fy });
export const changeBudget: typeof contract.changeBudget = async (c) => {
  const r = await post("/budgets/changes", { ...c, amount: String(c.amount) });
  return r.applied ? { applied: true as const, token: "" } : { applied: false as const, approver: r.approver as string };
};

/* ───────────── Invoices ───────────── */

function toInvoice({ state, totals, payment, order, ...invoice }: Row) {
  return { invoice: seen(invoice as Invoice), state, totals, payment: payment && toTx(payment), order };
}
/** The server validates optional customer fields, so half-typed ones are left out. */
function invoiceBody(p: Partial<contract.InvoiceDraft>) {
  const c = p.customer;
  return {
    departmentId: p.departmentId,
    issueDate: p.issueDate,
    dueDate: p.dueDate,
    customer: c && {
      name: c.name,
      link: c.link,
      phone: c.phone || undefined,
      address: c.address || undefined,
      tin: /^\d{9}$/.test(c.tin ?? "") ? c.tin : undefined,
      email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email ?? "") ? c.email : undefined,
    },
    lines: p.lines?.map((l) => ({ description: l.description, quantity: l.quantity > 0 ? l.quantity : 1, unitPrice: String(Math.max(0, Math.round(l.unitPrice || 0))), vat: l.vat })),
  };
}
export const listInvoices: typeof contract.listInvoices = async () => (await all("/invoices")).items.map(toInvoice);
export const pageInvoices: typeof contract.pageInvoices = async (p) => {
  const d = await get("/invoices", p);
  return { ...d, nextCursor: d.nextCursor ?? null, items: d.items.map(toInvoice) };
};
export const getInvoice: typeof contract.getInvoice = async (ref) => toInvoice(await get(`/invoices/${enc(ref)}`));
export const createInvoice: typeof contract.createInvoice = async (input) => toInvoice(await post("/invoices", invoiceBody(input))).invoice;
export const saveInvoiceDraft: typeof contract.saveInvoiceDraft = async (id, patch) => {
  await http.patch(`/invoices/${refOf(id)}`, invoiceBody(patch), ifMatch(id));
  return { savedAt: new Date().toISOString() };
};
export const discardInvoiceDraft: typeof contract.discardInvoiceDraft = async (id) => {
  await http.delete(`/invoices/${refOf(id)}`);
};
export const issueInvoice: typeof contract.issueInvoice = async (id, sentVia = []) => post(`/invoices/${refOf(id)}/issue`, { sentVia });
export const voidInvoice: typeof contract.voidInvoice = async (id, reason) => {
  await post(`/invoices/${refOf(id)}/void`, { reason });
};
export const recordInvoicePayment: typeof contract.recordInvoicePayment = async (id, accountId) => {
  await post(`/invoices/${refOf(id)}/payments`, { accountId });
};

/* ───────────── Bills ───────────── */

const toBill = (b: Row) => seen(b as Bill);
export const listBills: typeof contract.listBills = async () => (await all("/bills")).items.map(({ total, ...b }: Row) => ({ bill: toBill(b), total }));
export const getBills: typeof contract.getBills = async (view) => {
  const page = await all("/bills", { view });
  return { rows: page.items.map(toBill), counts: page.counts };
};
export const pageBills: typeof contract.pageBills = async (p) => {
  const d = await get("/bills", p);
  return { ...d, nextCursor: d.nextCursor ?? null, items: d.items.map(({ total, ...b }: Row) => toBill(b)) };
};
export const getBill: typeof contract.getBill = async (ref) => {
  const { total, duplicate, last, approvals, ...bill } = await get(`/bills/${enc(ref)}`);
  return { bill: toBill(bill), total, duplicate, last, approvals: approvals.map((a: Row) => ({ ...a.approval, ...a.step }) as Approval) };
};
export const saveBill: typeof contract.saveBill = async (id, { net, vat, withholding, ...patch }) => {
  const str = (n?: number) => (n === undefined ? undefined : String(n));
  await http.patch(`/bills/${refOf(id)}`, { ...patch, net: str(net), vat: str(vat), withholding: str(withholding) }, ifMatch(id));
};
export const rejectBill: typeof contract.rejectBill = async (id, reason) => {
  // The server has no supplier notification yet, so the flag is not sent.
  const ref = refs.get(id) ?? id;
  await post(`/bills/${enc(ref)}/reject`, { reason });
  return { token: token("reject", ref) };
};
export const scheduleBill: typeof contract.scheduleBill = async (id, date, accountId) => {
  await post(`/bills/${refOf(id)}/schedule`, { date, accountId });
};
export const unscheduleBill: typeof contract.unscheduleBill = async (id) => {
  await http.delete(`/bills/${refOf(id)}/schedule`);
};
export const approveBill: typeof contract.approveBill = async (id, payFrom) => {
  const r = await post(`/bills/${refOf(id)}/approve`, { payFrom });
  if (r.status === "pending-approval") return { status: r.status, approver: String(r.approverRole ?? "the next approver").replace("-", " ") };
  return r.status === "paid" ? { status: r.status, reference: r.reference as string, total: r.total as number } : { status: "approved" as const };
};
export const approveBills: typeof contract.approveBills = async (ids) => {
  const r = await post("/bills/approve", { ids });
  return { approved: r.approved, routed: r.sentOn };
};

/* ───────────── Reconciliation ───────────── */

export const listReconciliations: typeof contract.listReconciliations = async () => get("/reconciliations");
export const getReconciliation: typeof contract.getReconciliation = async (accountSlug, period) => {
  const w = await get(`/accounts/${enc(accountSlug)}/reconciliations/${enc(period)}`);
  return w.empty ? w : { ...w, books: w.books.map(toTx), outstanding: w.outstanding.map(toTx) };
};
export const matchStatementLine: typeof contract.matchStatementLine = async (lineId, txId) => {
  await post(`/statement-lines/${enc(lineId)}/match`, { txId });
  refs.set(lineId, txId); // so Unmatch can be undone
};
export const unmatchStatementLine: typeof contract.unmatchStatementLine = async (lineId, matchedTxId) => {
  await http.delete(`/statement-lines/${enc(lineId)}/match`);
  return { token: token("unmatch", lineId, matchedTxId ?? refs.get(lineId) ?? "") };
};
export const createEntryFromLine: typeof contract.createEntryFromLine = async (lineId, input) => {
  await post(`/statement-lines/${enc(lineId)}/entry`, input);
  const ledger = await optional(get<LedgerAccount[]>("/ledger-accounts"), []);
  return { token: token("entry", lineId), name: ledger.find((l) => l.code === input.ledgerCode)?.name ?? input.ledgerCode };
};
export const importStatement: typeof contract.importStatement = async (accountId, period) => post(`/accounts/${enc(accountId)}/statements`, { period });
export const finishReconciliation: typeof contract.finishReconciliation = async (accountId, period) => {
  await post(`/accounts/${enc(accountId)}/reconciliations/${enc(period)}/finish`);
};

/* ───────────── Month-end close ───────────── */

export const getClose: typeof contract.getClose = async (period) => {
  const v = await get(`/month-closes/${enc(period)}`);
  for (const t of v.tasks) if (t.version) taskVersions.set(`${period}:${t.id}`, t.version);
  return {
    ...v,
    activity: v.activity.map((e: Row) => ({ ...e, at: e.at ?? e.createdAt })),
    ownerName: (id?: string) => v.tasks.find((t: Row) => t.ownerId === id && id)?.ownerName,
  };
};
// Task ids repeat across periods, so their versions can't live in the shared id map.
const taskVersions = new Map<string, number>();
export const setCloseTask: typeof contract.setCloseTask = async (period, taskId, done) => {
  const v = taskVersions.get(`${period}:${taskId}`);
  await http.put(`/month-closes/${enc(period)}/tasks/${enc(taskId)}`, { done }, { headers: v ? { "If-Match": String(v) } : {} });
};
export const countPettyCash: typeof contract.countPettyCash = async (period, counted) => {
  const r = await post(`/month-closes/${enc(period)}/petty-cash-count`, { counted: String(Math.round(counted)) });
  return { token: "", expected: r.expected, diff: r.diff, note: r.note };
};
export const lockPeriod: typeof contract.lockPeriod = async (period) => post(`/month-closes/${enc(period)}/lock`);
export const reopenPeriod: typeof contract.reopenPeriod = async (period, reason) => {
  await post(`/month-closes/${enc(period)}/reopen`, { reason });
};
export const startClose: typeof contract.startClose = async (period) => {
  await post("/month-closes", { period });
};

