import { matches, paged } from "./paging.ts";
import type {
  Approval,
  Bill,
  DepartmentId,
  Invoice,
  Transaction,
} from "../../domain/index.ts";
import { check } from "../../domain/permissions.ts";
import {
  invoiceTotals,
  resolveApprovalRoute,
  withinLimit,
} from "../../domain/rules.ts";
import { addDays, nowIso, periodEnd, periodOf, today } from "../clock.ts";
import { getDb, mutate, nextRef, nextRefs, update } from "../db.ts";
import type { DB } from "../schema.ts";
import {
  accountBalance,
  billTotal,
  cashPosition,
  invoiceState,
} from "../selectors/finance.ts";
import {
  balanceSeries,
  billRows,
  budgetOverview,
  closeView,
  duplicateCheck,
  financeOverview,
  isLocked,
  matchCandidates,
  monthLabel,
  pnlByDepartment,
  pnlDrill,
  reconList,
  reconWorkspace,
  transactionRows,
  transferFee,
  type BillView,
  type PnlColumn,
  type Span,
  type TxFilter, billsOwed } from "../selectors/finance-views.ts";
import { LEDGER } from "../seed/ledger.ts";
import { balanceSheet, trialBalance } from "../selectors/statements.ts";
import {
  ApiError,
  actor,
  audit,
  authorize,
  newId,
  notFound,
  request,
} from "./client.ts";
import { splitErrors, invoiceIssueErrors, billErrors } from "../rules/finance.ts";
export { splitErrors, invoiceIssueErrors, billErrors };

const fmt = (n: number) => n.toLocaleString("en-US");
const txRef = (d: Pick<DB, "transactions">, plus = 0) => {
  return nextRefs(d.transactions, "transaction", plus + 1).at(-1)!;
};
/** Money can't move inside a locked month. */
function assertOpen(date: string) {
  if (isLocked(getDb(), date))
    throw new ApiError(
      `${monthLabel(periodOf(date))} is locked. Changes need the CEO to reopen it.`,
      "conflict",
    );
}

/* Undo: snapshot the collections a mutation touches, restore within 15 s. */
type Snap = Partial<
  Pick<
    DB,
    | "transactions"
    | "invoices"
    | "bills"
    | "statementLines"
    | "budgets"
    | "monthCloses"
    | "approvals"
  >
>;
const snaps = new Map<string, Snap>();
function snapshot(keys: (keyof Snap)[]): string {
  const db = getDb();
  const token = newId("undo");
  snaps.set(token, Object.fromEntries(keys.map((k) => [k, db[k]])) as Snap);
  // unref: an expiring undo token must not keep Node (tests) alive.
  (setTimeout(() => snaps.delete(token), 15_000) as { unref?: () => void }).unref?.();
  return token;
}
export const undoFinance = (token: string) =>
  request(() => {
    const s = snaps.get(token);
    if (!s)
      throw new ApiError(
        "Too late to undo. Change it by hand instead.",
        "conflict",
      );
    snaps.delete(token);
    mutate(() => s);
    audit({
      action: "update",
      entity: { type: "undo", id: token },
      entityRef: token,
      summary: "Undid the last finance change",
    });
  });

/* ───────────── Overview, accounts ───────────── */

export const getFinanceOverview = (cur: Span, prev: Span) =>
  request(
    () => (
      authorize("transactions", "view"),
      financeOverview(getDb(), cur, prev)
    ),
  );

/* ───────────── Transactions (S39) ───────────── */

/** `cursor`/`limit` page the server list; the demo returns every row. */
export const getTransactions = (f: TxFilter & { sort?: string; cursor?: string; limit?: number }) =>
  request(() => {
    const user = authorize("transactions", "view");
    const found = transactionRows(
      getDb(),
      f,
      user.role === "department-manager" ? user.department : undefined,
    );
    const key = f.sort?.replace(/^-/, "");
    if (key === "date" || key === "amount") {
      const dir = f.sort!.startsWith("-") ? -1 : 1;
      found.rows = [...found.rows].sort((a, b) => dir * (key === "date" ? a.date.localeCompare(b.date) : a.amount - b.amount));
    }
    return { ...found, nextCursor: null as string | null };
  });
export const getTransaction = (ref: string) =>
  request(() => {
    const user = authorize("transactions", "view");
    const db = getDb();
    const tx =
      db.transactions.find((t) => t.ref === ref) ?? notFound("Transaction");
    if (
      user.role === "department-manager" &&
      tx.departmentId !== user.department
    )
      throw new ApiError("This belongs to another department.", "forbidden");
    const linked =
      tx.source?.type === "invoice"
        ? db.invoices.find((i) => i.id === tx.source!.id)
        : undefined;
    const pair = tx.transferId
      ? db.transactions.find(
          (t) => t.transferId === tx.transferId && t.id !== tx.id,
        )
      : undefined;
    return {
      tx,
      account: db.accounts.find((a) => a.id === tx.accountId)!,
      candidates: matchCandidates(db, tx),
      linked,
      pair,
      locked: isLocked(db, tx.date),
    };
  });

const editableTx = (id: string) => {
  const tx =
    getDb().transactions.find((t) => t.id === id) ?? notFound("Transaction");
  if (tx.status === "void")
    throw new ApiError(`${tx.ref} was excluded. Restore it first.`, "conflict");
  assertOpen(tx.date);
  return tx;
};
const incomeCode = (d: DepartmentId) =>
  d === "ecommerce"
    ? LEDGER.sales
    : d === "events"
      ? LEDGER.tickets
      : d === "real-estate"
        ? LEDGER.rent
        : LEDGER.otherIncome;

/** Books a money-in line against an open invoice: invoice paid, line categorised like the invoice. */
export const matchTransaction = (txId: string, invoiceId: string) =>
  request(() => {
    authorize("transactions", "edit");
    const tx = editableTx(txId);
    const inv =
      getDb().invoices.find((i) => i.id === invoiceId) ?? notFound("Invoice");
    if (inv.status !== "issued")
      throw new ApiError(
        `${inv.ref} is ${inv.status}. Only open invoices can be matched.`,
        "conflict",
      );
    const total = invoiceTotals(inv.lines).total;
    if (tx.direction !== "in")
      throw new ApiError("Only money in can pay an invoice.", "invalid");
    if (tx.amount < total)
      throw new ApiError(
        `${fmt(tx.amount)} RWF is less than the ${fmt(total)} RWF due. Part payments aren't supported yet — categorise it instead.`,
        "invalid",
      );
    const token = snapshot(["transactions", "invoices"]);
    mutate((d) => ({
      transactions: d.transactions.map((t) =>
        t.id === txId
          ? {
              ...t,
              status: "cleared" as const,
              ledgerCode: incomeCode(inv.departmentId),
              departmentId: inv.departmentId,
              source: { type: "invoice", id: inv.id },
            }
          : t,
      ),
      invoices: d.invoices.map((i) =>
        i.id === invoiceId
          ? {
              ...i,
              status: "paid" as const,
              paidAt: tx.date,
              transactionId: txId,
            }
          : i,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "transaction", id: txId },
      entityRef: tx.ref,
      summary: `Matched ${tx.ref} to ${inv.ref}; invoice paid`,
    });
    return { token, invoice: inv, overpaid: tx.amount - total };
  });

export const categoriseTransaction = (
  txId: string,
  input: { ledgerCode: string; departmentId: DepartmentId },
) =>
  request(() => {
    authorize("transactions", "edit");
    const tx = editableTx(txId);
    const la = getDb().ledgerAccounts.find((l) => l.code === input.ledgerCode);
    if (!la) throw new ApiError("Pick a category.", "invalid");
    const token = snapshot(["transactions"]);
    update("transactions", txId, {
      ledgerCode: input.ledgerCode,
      departmentId: input.departmentId,
      status: "cleared",
    });
    audit({
      action: "update",
      entity: { type: "transaction", id: txId },
      entityRef: tx.ref,
      summary: `Booked ${tx.ref} as ${la.name}`,
      diff: { ledgerCode: [tx.ledgerCode, input.ledgerCode] },
    });
    return { token, category: la.name };
  });

/** Pairs the line with its opposite leg on another own account (found ±3 days, or created). */
export const markAsTransfer = (txId: string, counterAccountId: string) =>
  request(() => {
    authorize("transactions", "edit");
    const tx = editableTx(txId);
    const db = getDb();
    if (counterAccountId === tx.accountId)
      throw new ApiError(
        "Pick the other account the money moved to or from.",
        "invalid",
      );
    const counter =
      db.accounts.find((a) => a.id === counterAccountId) ?? notFound("Account");
    const opposite = db.transactions.find(
      (t) =>
        t.accountId === counterAccountId &&
        t.status !== "void" &&
        !t.transferId &&
        t.amount === tx.amount &&
        t.direction !== tx.direction &&
        Math.abs(Date.parse(t.date) - Date.parse(tx.date)) <= 3 * 86_400_000,
    );
    const transferId = newId("trf");
    const token = snapshot(["transactions"]);
    const account = db.accounts.find((a) => a.id === tx.accountId)!;
    mutate((d) => {
      const leg: Transaction | undefined = opposite
        ? undefined
        : {
            ...tx,
            id: newId("tx"),
            ref: txRef(d),
            createdAt: nowIso(),
            accountId: counterAccountId,
            direction: tx.direction === "in" ? "out" : "in",
            counterparty: account.name,
            transferId,
            ledgerCode: LEDGER.transfer,
            status: "cleared",
            source: undefined,
          };
      return {
        transactions: [
          ...d.transactions.map((t) =>
            t.id === txId || t.id === opposite?.id
              ? {
                  ...t,
                  ledgerCode: LEDGER.transfer,
                  departmentId: "finance" as const,
                  status: "cleared" as const,
                  transferId,
                }
              : t,
          ),
          ...(leg ? [leg] : []),
        ],
      };
    });
    audit({
      action: "update",
      entity: { type: "transaction", id: txId },
      entityRef: tx.ref,
      summary: `Marked ${tx.ref} as a transfer with ${counter.name}`,
    });
    return { token, counter: counter.name, found: !!opposite };
  });

export const excludeTransaction = (txId: string) =>
  request(() => {
    authorize("transactions", "edit");
    const tx = editableTx(txId);
    const token = snapshot(["transactions"]);
    update("transactions", txId, { status: "void" });
    audit({
      action: "update",
      entity: { type: "transaction", id: txId },
      entityRef: tx.ref,
      summary: `Excluded ${tx.ref} from the books`,
      diff: { status: [tx.status, "void"] },
    });
    return { token };
  });

export type SplitPart = {
  amount: number;
  ledgerCode: string;
  departmentId: DepartmentId;
};
export const splitTransaction = (txId: string, parts: SplitPart[]) =>
  request(() => {
    authorize("transactions", "edit");
    const tx = editableTx(txId);
    const err = splitErrors(tx.amount, parts);
    if (err) throw new ApiError(err, "invalid");
    const token = snapshot(["transactions"]);
    mutate((d) => {
      const kept = d.transactions.filter((t) => t.id !== txId);
      const legs = parts.map((p, i): Transaction => ({
        ...tx,
        id: i ? newId("tx") : tx.id,
        ref: i ? txRef(d, i - 1) : tx.ref,
        amount: p.amount,
        ledgerCode: p.ledgerCode,
        departmentId: p.departmentId,
        status: "cleared",
        description: `${tx.description} (${i + 1}/${parts.length})`,
      }));
      return { transactions: [...kept, ...legs] };
    });
    audit({
      action: "update",
      entity: { type: "transaction", id: txId },
      entityRef: tx.ref,
      summary: `Split ${tx.ref} into ${parts.length} parts`,
    });
    return { token };
  });

/* ───────────── P&L, aging, budgets ───────────── */

/** P&L by department; department-scoped viewers only see their own column's transactions. */
export const getPnl = (cur: Span, cmp: Span) =>
  request(() => {
    const user = authorize("reports", "view");
    const db = getDb();
    const scoped =
      user.role === "department-manager"
        ? {
            ...db,
            transactions: db.transactions.filter(
              (t) => t.departmentId === user.department,
            ),
          }
        : db;
    return {
      ...pnlByDepartment(scoped, cur, cmp),
      locked: isLocked(db, cur.to),
      scope: user.role === "department-manager" ? user.department : undefined,
    };
  });
/** Company-wide statements (Q3): department managers only see their own P&L. */
function statementsUser() {
  const user = authorize("reports", "view");
  if (user.role === "department-manager")
    throw new ApiError("Company statements are for Finance, the CEO and auditors.", "forbidden");
  return user;
}
/** Trial balance at `asOf` (and the month end before, for the change column). */
export const getTrialBalance = (asOf: string) =>
  request(() => {
    statementsUser();
    const db = getDb();
    return { ...trialBalance(db, asOf), asOf, locked: isLocked(db, asOf) };
  });
export const getBalanceSheet = (asOf: string, compareAsOf: string) =>
  request(() => {
    statementsUser();
    const db = getDb();
    return { current: balanceSheet(db, asOf), compare: balanceSheet(db, compareAsOf), locked: isLocked(db, asOf) };
  });
export const getPnlDrill = (
  code: string,
  col: PnlColumn | "total",
  span: Span,
) =>
  request(() => {
    const user = authorize("reports", "view");
    const db = getDb();
    const rows = pnlDrill(db, code, col, span).filter(
      (t) =>
        user.role !== "department-manager" ||
        t.departmentId === user.department,
    );
    return {
      rows,
      name: db.ledgerAccounts.find((l) => l.code === code)?.name ?? code,
    };
  });

export const getBudgetOverview = (fy: number) =>
  request(() => {
    const user = authorize("budgets", "view");
    const o = budgetOverview(getDb(), fy);
    return user.role === "department-manager"
      ? { ...o, rows: o.rows.filter((r) => r.departmentId === user.department) }
      : o;
  });

export type BudgetChange = {
  departmentId: DepartmentId;
  fiscalYear: number;
  type: "increase" | "decrease" | "move";
  fromCode?: string;
  toCode: string;
  amount: number;
  reason: string;
};
/** Finance and the CEO change budgets directly; department managers send a request to the finance manager. */
export const changeBudget = (c: BudgetChange) =>
  request(() => {
    const user = authorize("budgets", "view", { department: c.departmentId });
    const db = getDb();
    const budget =
      db.budgets.find(
        (b) =>
          b.departmentId === c.departmentId && b.fiscalYear === c.fiscalYear,
      ) ?? notFound("Budget");
    if (!Number.isInteger(c.amount) || c.amount <= 0)
      throw new ApiError("Amount must be more than 0.", "invalid");
    if (!c.reason.trim())
      throw new ApiError("Explain why — approvers see this.", "invalid");
    const usage = budgetOverview(db, c.fiscalYear).rows.find(
      (r) => r.departmentId === c.departmentId,
    );
    const source =
      c.type === "move"
        ? c.fromCode
        : c.type === "decrease"
          ? c.toCode
          : undefined;
    if (source) {
      const left = usage?.lines.find((l) => l.ledgerCode === source)?.left ?? 0;
      if (c.amount > left)
        throw new ApiError(
          `Can't take more than the ${fmt(Math.max(0, left))} left on ${db.ledgerAccounts.find((l) => l.code === source)?.name ?? source}.`,
          "invalid",
        );
    }
    if (c.type === "move" && c.fromCode === c.toCode)
      throw new ApiError("Pick two different lines.", "invalid");
    const direct = check(user, "budgets", "edit").ok;
    if (!direct) {
      const fm = db.users.find(
        (u) => u.role === "finance-manager" && u.status === "active",
      );
      if (fm)
        mutate((d) => ({
          notifications: [
            ...d.notifications,
            {
              id: newId("ntf"),
              createdAt: nowIso(),
              userId: fm.id,
              type: "approval",
              module: "finance" as const,
              title: `Budget change requested: ${c.type} ${fmt(c.amount)} RWF`,
              body: `${user.name}: ${c.reason.trim()}`,
              href: `/finance/budgets/${c.fiscalYear}?expand=${c.departmentId}`,
            } as DB["notifications"][number],
          ],
        }));
      audit({
        action: "create",
        entity: { type: "budget", id: budget.id },
        entityRef: `FY${c.fiscalYear}`,
        summary: `Requested a budget ${c.type} of ${fmt(c.amount)} RWF: ${c.reason.trim()}`,
      });
      return { applied: false as const, approver: fm?.name ?? "Finance" };
    }
    const token = snapshot(["budgets"]);
    const delta =
      (code: string | undefined, n: number) => (lines: typeof budget.lines) =>
        code
          ? lines.some((l) => l.ledgerCode === code)
            ? lines.map((l) =>
                l.ledgerCode === code ? { ...l, amount: l.amount + n } : l,
              )
            : [...lines, { ledgerCode: code, amount: n }]
          : lines;
    const nextLines =
      c.type === "increase"
        ? delta(c.toCode, c.amount)(budget.lines)
        : c.type === "decrease"
          ? delta(c.toCode, -c.amount)(budget.lines)
          : delta(
              c.toCode,
              c.amount,
            )(delta(c.fromCode, -c.amount)(budget.lines));
    update("budgets", budget.id, { lines: nextLines });
    audit({
      action: "update",
      entity: { type: "budget", id: budget.id },
      entityRef: `FY${c.fiscalYear}`,
      summary: `Budget ${c.type} of ${fmt(c.amount)} RWF (${c.departmentId}): ${c.reason.trim()}`,
    });
    return { applied: true as const, token };
  });

/* ───────────── Invoices (S40) ───────────── */

export const listInvoices = () =>
  request(
    () => (
      authorize("invoices", "view"),
      getDb().invoices.map((i) => ({
        invoice: i,
        state: invoiceState(i),
        totals: invoiceTotals(i.lines),
      }))
    ),
  );
export const getInvoice = (ref: string) =>
  request(() => {
    authorize("invoices", "view");
    const db = getDb();
    const invoice =
      db.invoices.find((i) => i.ref === ref) ?? notFound("Invoice");
    const payment = invoice.transactionId
      ? db.transactions.find((t) => t.id === invoice.transactionId)
      : undefined;
    const order =
      invoice.customer.link?.type === "order"
        ? db.orders.find((o) => o.id === invoice.customer.link?.id)
        : undefined;
    return {
      invoice,
      state: invoiceState(invoice),
      totals: invoiceTotals(invoice.lines),
      payment,
      order: order && { ref: order.ref },
    };
  });

export type InvoiceDraft = Pick<
  Invoice,
  "customer" | "departmentId" | "lines" | "dueDate" | "issueDate"
>;
export const createInvoice = (input: InvoiceDraft) =>
  request(() => {
    const user = authorize("invoices", "create", {
      department: input.departmentId,
    });
    const db = getDb();
    if (!input.lines.length)
      throw new ApiError("Add at least one item.", "invalid");
    const inv: Invoice = {
      id: newId("inv"),
      ref: nextRef(db.invoices, "INV"),
      createdAt: nowIso(),
      createdBy: user.id,
      ...input,
      status: "draft",
    };
    mutate((d) => ({ invoices: [...d.invoices, inv] }));
    audit({
      action: "create",
      entity: { type: "invoice", id: inv.id },
      entityRef: inv.ref,
      summary: `Drafted ${inv.ref} for ${inv.customer.name || "a new customer"}`,
    });
    return inv;
  });
const draftOf = (id: string) => {
  const inv = getDb().invoices.find((i) => i.id === id) ?? notFound("Invoice");
  if (inv.status !== "draft")
    throw new ApiError(
      `${inv.ref} is already ${inv.status} and can no longer be edited — only credited.`,
      "conflict",
    );
  return inv;
};
export const saveInvoiceDraft = (id: string, patch: Partial<InvoiceDraft>) =>
  request(() => {
    const inv = draftOf(id);
    authorize("invoices", "edit", {
      department: patch.departmentId ?? inv.departmentId,
    });
    update("invoices", id, patch);
    return { savedAt: nowIso() };
  });
export const discardInvoiceDraft = (id: string) =>
  request(() => {
    const inv = draftOf(id);
    authorize("invoices", "edit", { department: inv.departmentId });
    mutate((d) => ({ invoices: d.invoices.filter((i) => i.id !== id) }));
    audit({
      action: "delete",
      entity: { type: "invoice", id },
      entityRef: inv.ref,
      summary: `Deleted draft ${inv.ref}`,
    });
  });
/** Issues a draft: EBM number from RRA (mocked) and the invoice is locked. Needs Finance (transactions:create). */
export const issueInvoice = (id: string, sentVia: ("email" | "sms")[] = []) =>
  request(() => {
    authorize("transactions", "create");
    const inv = draftOf(id);
    const errs = invoiceIssueErrors(inv);
    const first = Object.values(errs)[0];
    if (first) throw new ApiError(first, "invalid");
    if (sentVia.includes("email") && !inv.customer.email)
      throw new ApiError("Add an email to send to.", "invalid");
    if (sentVia.includes("sms") && !inv.customer.phone)
      throw new ApiError("Add a phone number to send to.", "invalid");
    const n = getDb().invoices.filter((i) => i.ebmNumber).length + 1;
    const ebmNumber = `0219-2026-${String(114_000 + n).padStart(6, "0")}`;
    update("invoices", id, { status: "issued", ebmNumber, sentVia });
    audit({
      action: "update",
      entity: { type: "invoice", id },
      entityRef: inv.ref,
      summary: `Issued ${inv.ref} (EBM ${ebmNumber})`,
      diff: { status: ["draft", "issued"] },
    });
    return { ebmNumber, total: invoiceTotals(inv.lines).total };
  });
export const voidInvoice = (id: string, reason: string) =>
  request(() => {
    authorize("transactions", "create");
    const inv =
      getDb().invoices.find((i) => i.id === id) ?? notFound("Invoice");
    if (inv.status !== "issued")
      throw new ApiError(
        `Only open invoices can be voided. ${inv.ref} is ${inv.status}.`,
        "conflict",
      );
    if (!reason.trim())
      throw new ApiError("Say why the invoice is voided.", "invalid");
    update("invoices", id, { status: "void", voidReason: reason.trim() });
    audit({
      action: "update",
      entity: { type: "invoice", id },
      entityRef: inv.ref,
      summary: `Voided ${inv.ref}: ${reason.trim()}`,
      diff: { status: ["issued", "void"] },
    });
  });

export const recordInvoicePayment = (id: string, accountId: string) =>
  request(() => {
    const user = authorize("invoices", "edit");
    const inv =
      getDb().invoices.find((i) => i.id === id) ?? notFound("Invoice");
    if (inv.status !== "issued")
      throw new ApiError(
        `Only issued invoices can be paid. ${inv.ref} is ${inv.status}.`,
        "conflict",
      );
    assertOpen(today());
    const txId = newId("tx");
    mutate((d) => ({
      invoices: d.invoices.map((i) =>
        i.id === id
          ? {
              ...i,
              status: "paid" as const,
              paidAt: today(),
              transactionId: txId,
            }
          : i,
      ),
      // Shop orders billed by invoice are settled together with their invoice.
      ...(inv.customer.link?.type === "order" && {
        orders: d.orders.map((o) =>
          o.id === inv.customer.link?.id && o.paymentStatus === "unpaid"
            ? {
                ...o,
                paymentStatus: "paid" as const,
                paidAt: nowIso(),
                paymentRef: inv.ref,
                transactionId: txId,
              }
            : o,
        ),
      }),
      transactions: [
        ...d.transactions,
        {
          id: txId,
          ref: txRef(d),
          createdAt: nowIso(),
          createdBy: user.id,
          date: today(),
          amount: invoiceTotals(inv.lines).total,
          direction: "in",
          accountId,
          ledgerCode: incomeCode(inv.departmentId),
          departmentId: inv.departmentId,
          method: "bank",
          description: inv.ref,
          counterparty: inv.customer.name,
          reference: inv.ref,
          status: "cleared",
          source: { type: "invoice", id },
        },
      ],
    }));
    audit({
      action: "update",
      entity: { type: "invoice", id },
      entityRef: inv.ref,
      summary: `Recorded payment for ${inv.ref}`,
      diff: { status: ["issued", "paid"] },
    });
  });

/* ───────────── Bills (S41) ───────────── */

export const listBills = () =>
  request(
    () => (
      authorize("invoices", "view"),
      getDb().bills.map((b) => ({ bill: b, total: billTotal(b) }))
    ),
  );
export const getBills = (view: BillView) =>
  request(() => (authorize("invoices", "view"), billRows(getDb(), view)));
export const getBill = (ref: string) =>
  request(() => {
    authorize("invoices", "view");
    const db = getDb();
    const bill = db.bills.find((b) => b.ref === ref) ?? notFound("Bill");
    const approvals = db.approvals.filter(
      (a) => a.subject.type === "bill" && a.subject.id === bill.id,
    );
    return {
      bill,
      total: billTotal(bill),
      ...duplicateCheck(db, bill),
      approvals,
    };
  });

export type BillPatch = Partial<
  Pick<
    Bill,
    | "supplierName"
    | "supplierRef"
    | "billDate"
    | "dueDate"
    | "net"
    | "vat"
    | "withholding"
    | "departmentId"
    | "ledgerCode"
    | "ebmNumber"
    | "payFromAccountId"
    | "description"
  >
>;
const openBill = (id: string) => {
  const bill = getDb().bills.find((b) => b.id === id) ?? notFound("Bill");
  if (bill.status === "paid" || bill.status === "void")
    throw new ApiError(
      `${bill.supplierRef ?? bill.ref} is ${bill.status === "void" ? "rejected" : "paid"} and can't change.`,
      "conflict",
    );
  return bill;
};
export const saveBill = (id: string, patch: BillPatch) =>
  request(() => {
    authorize("invoices", "edit");
    const bill = openBill(id);
    if (
      patch.net !== undefined &&
      (!Number.isInteger(patch.net) || patch.net < 0)
    )
      throw new ApiError(
        "Amount before VAT must be a whole RWF amount.",
        "invalid",
      );
    update("bills", id, patch);
    audit({
      action: "update",
      entity: { type: "bill", id },
      entityRef: bill.ref,
      summary: `Saved ${bill.supplierRef ?? bill.ref}`,
    });
  });
export const rejectBill = (
  id: string,
  reason: string,
  notifySupplier: boolean,
) =>
  request(() => {
    authorize("invoices", "edit");
    const bill = openBill(id);
    if (!reason.trim())
      throw new ApiError("Say why the bill is rejected.", "invalid");
    const token = snapshot(["bills"]);
    update("bills", id, { status: "void", rejectReason: reason.trim() });
    audit({
      action: "update",
      entity: { type: "bill", id },
      entityRef: bill.ref,
      summary: `Rejected ${bill.supplierRef ?? bill.ref}: ${reason.trim()}${notifySupplier ? " (supplier notified)" : ""}`,
      diff: { status: [bill.status, "void"] },
    });
    return { token };
  });
export const scheduleBill = (id: string, date: string, accountId: string) =>
  request(() => {
    authorize("invoices", "edit");
    const bill = openBill(id);
    if (bill.status !== "approved")
      throw new ApiError("Approve the bill before scheduling it.", "conflict");
    if (date < today())
      throw new ApiError("Pick today or a later date.", "invalid");
    update("bills", id, { scheduledFor: date, payFromAccountId: accountId });
    audit({
      action: "update",
      entity: { type: "bill", id },
      entityRef: bill.ref,
      summary: `Scheduled ${bill.ref} for ${date}`,
    });
  });
export const unscheduleBill = (id: string) =>
  request(() => {
    authorize("invoices", "edit");
    const bill = openBill(id);
    update("bills", id, { scheduledFor: undefined });
    audit({
      action: "update",
      entity: { type: "bill", id },
      entityRef: bill.ref,
      summary: `Unscheduled ${bill.ref}`,
    });
  });

const canApproveDirect = (amount: number) => {
  const u = actor();
  return (
    check(u, "invoices", "approve", { amount }).ok &&
    withinLimit(u.role, amount, u.approvalLimit)
  );
};
/**
 * Approves a reviewed bill. Within the user's limit it's approved now (and paid when `payFrom` is given);
 * above it, the bill goes to the approval route (S37) and waits.
 */
export const approveBill = (id: string, payFrom?: string) =>
  request(() => {
    const user = authorize("invoices", "edit");
    const db = getDb();
    const bill = openBill(id);
    if (bill.status === "pending-approval")
      throw new ApiError(
        "This bill is already waiting for approval.",
        "conflict",
      );
    const first = Object.values(billErrors(bill))[0];
    if (first) throw new ApiError(first, "invalid");
    const total = billTotal(bill);
    if (bill.status === "draft" && !canApproveDirect(total)) {
      const route = resolveApprovalRoute(
        {
          subject: "bill",
          amount: total,
          department: bill.departmentId,
          requesterRole: user.role,
        },
        db.approvalRules,
      );
      const steps: Approval[] = route.map((role, i) => ({
        id: newId("apr"),
        createdAt: nowIso(),
        subject: { type: "bill", id: bill.id, ref: bill.ref },
        title: `${bill.supplierName} – ${bill.description}`,
        amount: total,
        departmentId: bill.departmentId,
        requesterId: user.id,
        step: i + 1,
        approverRole: role,
        decision: "pending",
        dueAt: `${addDays(today(), 2 + i)}T17:00:00+02:00`,
      }));
      mutate((d) => ({
        bills: d.bills.map((b) =>
          b.id === id
            ? {
                ...b,
                status: "pending-approval" as const,
                ...(payFrom && { payFromAccountId: payFrom }),
              }
            : b,
        ),
        approvals: [...d.approvals, ...steps],
      }));
      audit({
        action: "update",
        entity: { type: "bill", id },
        entityRef: bill.ref,
        summary: `Sent ${bill.ref} (${fmt(total)} RWF) for approval`,
      });
      const approver = db.users.find(
        (u) => u.role === route[0] && u.status === "active",
      );
      return {
        status: "pending-approval" as const,
        approver: approver?.name ?? "the next approver",
      };
    }
    if (bill.status === "draft") {
      update("bills", id, { status: "approved" });
      audit({
        action: "update",
        entity: { type: "bill", id },
        entityRef: bill.ref,
        summary: `Approved ${bill.ref} within limit`,
        diff: { status: ["draft", "approved"] },
      });
    }
    if (!payFrom) return { status: "approved" as const };
    const paid = payNow(id, payFrom);
    return { status: "paid" as const, ...paid };
  });
function payNow(id: string, accountId: string) {
  const user = authorize("transactions", "create");
  const db = getDb();
  const bill = db.bills.find((b) => b.id === id) ?? notFound("Bill");
  if (bill.status !== "approved")
    throw new ApiError(
      `${bill.ref} must be approved before it's paid.`,
      "conflict",
    );
  assertOpen(today());
  const total = billTotal(bill);
  const account =
    db.accounts.find((a) => a.id === accountId) ?? notFound("Account");
  const balance = accountBalance(db, accountId);
  if (balance < total)
    throw new ApiError(
      `Insufficient funds in ${account.name} (${fmt(balance)}). Choose another account.`,
      "invalid",
    );
  const txId = newId("tx");
  const n =
    db.transactions.filter((t) => t.reference.startsWith("TRF-2026-")).length +
    220;
  const reference = `TRF-2026-${String(n).padStart(4, "0")}`;
  mutate((d) => ({
    bills: d.bills.map((b) =>
      b.id === id
        ? {
            ...b,
            status: "paid" as const,
            paidAt: today(),
            transactionId: txId,
            scheduledFor: undefined,
            payFromAccountId: accountId,
          }
        : b,
    ),
    transactions: [
      ...d.transactions,
      {
        id: txId,
        ref: txRef(d),
        createdAt: nowIso(),
        createdBy: user.id,
        date: today(),
        amount: total,
        direction: "out",
        accountId,
        ledgerCode: bill.ledgerCode,
        departmentId: bill.departmentId,
        method:
          account.kind === "momo"
            ? "momo"
            : account.kind === "cash"
              ? "cash"
              : "bank",
        description: bill.description,
        counterparty: bill.supplierName,
        reference,
        status: "cleared",
        source: { type: "bill", id },
      },
    ],
  }));
  audit({
    action: "update",
    entity: { type: "bill", id },
    entityRef: bill.ref,
    summary: `Paid ${bill.ref} (${fmt(total)} RWF) from ${account.name}`,
    diff: { status: ["approved", "paid"] },
  });
  return { reference, total };
}
/** Approves (within limit) every selected bill waiting for review. Returns how many were approved vs sent on. */
export const approveBills = async (ids: string[]) => {
  let approved = 0;
  let routed = 0;
  for (const id of ids) {
    const r = await approveBill(id);
    if (r.status === "pending-approval") routed++;
    else approved++;
  }
  return { approved, routed };
};

/* ───────────── Transfers (S42) ───────────── */

export type TransferInput = {
  fromId: string;
  toId: string;
  amount: number;
  purpose: string;
  date?: string;
};
/** Moves money between own accounts: two linked transactions, plus the bank fee charged to the sender. */
export const transfer = (input: TransferInput) =>
  request(() => {
    const user = authorize("accounts", "edit");
    const db = getDb();
    const { fromId, toId, amount } = input;
    const date = input.date ?? today();
    if (fromId === toId)
      throw new ApiError("Pick two different accounts.", "invalid");
    if (!Number.isInteger(amount) || amount <= 0)
      throw new ApiError("Enter an amount.", "invalid");
    if (!input.purpose.trim())
      throw new ApiError("Add a purpose so the books make sense.", "invalid");
    if (date > today())
      throw new ApiError("Date can't be in the future.", "invalid");
    assertOpen(date);
    const from =
      db.accounts.find((a) => a.id === fromId) ?? notFound("Account");
    const to = db.accounts.find((a) => a.id === toId) ?? notFound("Account");
    const fee = transferFee(from, to);
    const available = accountBalance(db, fromId);
    if (amount + fee > available)
      throw new ApiError(
        `Amount is more than the available ${fmt(available - fee)} RWF${fee ? ` (after the ${fmt(fee)} fee)` : ""}.`,
        "invalid",
      );
    const transferId = newId("trf");
    const reference = nextTransferRef(db);
    const leg = (
      accountId: string,
      direction: "in" | "out",
      counterparty: string,
      ref: string,
      amt = amount,
      ledgerCode: string = LEDGER.transfer,
      description = input.purpose.trim(),
    ): Transaction => ({
      id: newId("tx"),
      ref,
      createdAt: nowIso(),
      createdBy: user.id,
      date,
      amount: amt,
      direction,
      accountId,
      ledgerCode,
      departmentId: "finance",
      method: from.kind === "cash" ? "cash" : "bank",
      description,
      counterparty,
      reference,
      status: "cleared",
      transferId,
    });
    mutate((d) => ({
      transactions: [
        ...d.transactions,
        leg(fromId, "out", to.name, txRef(d)),
        leg(toId, "in", from.name, txRef(d, 1)),
        ...(fee
          ? [
              {
                ...leg(
                  fromId,
                  "out",
                  from.institution,
                  txRef(d, 2),
                  fee,
                  LEDGER.bankCharges,
                  `Transfer fee ${reference}`,
                ),
                transferId: undefined,
              },
            ]
          : []),
      ],
    }));
    audit({
      action: "create",
      entity: { type: "transfer", id: transferId },
      entityRef: reference,
      summary: `Moved ${fmt(amount)} RWF from ${from.name} to ${to.name}`,
    });
    return { transferId, reference, fee };
  });
const nextTransferRef = (db: DB) => {
  const nums = db.transactions
    .map((t) => /^TRF-2026-(\d{4})$/.exec(t.reference)?.[1])
    .filter(Boolean)
    .map(Number);
  return `TRF-2026-${String(Math.max(218, ...nums) + 1).padStart(4, "0")}`;
};
/** Undo a transfer: voids both legs and the fee. */
export const reverseTransfer = (transferId: string) =>
  request(() => {
    authorize("accounts", "edit");
    const legs = getDb().transactions.filter(
      (t) => t.transferId === transferId,
    );
    if (!legs.length) notFound("Transfer");
    const ref = legs[0]!.reference;
    mutate((d) => ({
      transactions: d.transactions.map((t) =>
        t.transferId === transferId ||
        (t.reference === ref && t.ledgerCode === LEDGER.bankCharges)
          ? { ...t, status: "void" as const }
          : t,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "transfer", id: transferId },
      entityRef: ref,
      summary: `Reversed transfer ${ref}`,
    });
  });

/* ───────────── Reconciliation (S43) ───────────── */

export const listReconciliations = () =>
  request(() => (authorize("reconciliation", "view"), reconList(getDb())));
export const getReconciliation = (accountSlug: string, period: string) =>
  request(() => {
    authorize("reconciliation", "view");
    const db = getDb();
    const account =
      db.accounts.find((a) => a.slug === accountSlug) ?? notFound("Account");
    const lastDone = db.reconciliations
      .filter(
        (r) =>
          r.accountId === account.id &&
          r.status === "reconciled" &&
          r.period < period,
      )
      .sort((a, b) => b.period.localeCompare(a.period))[0];
    return {
      ...reconWorkspace(db, account.id, period),
      account,
      lastDone,
      lastBy: lastDone?.reconciledById
        ? db.users.find((u) => u.id === lastDone.reconciledById)?.name
        : undefined,
    };
  });
const recOpen = (accountId: string, period: string) => {
  const rec = getDb().reconciliations.find(
    (r) => r.accountId === accountId && r.period === period,
  );
  if (rec?.status === "reconciled")
    throw new ApiError(
      "This reconciliation is finished and locked.",
      "conflict",
    );
};
export const matchStatementLine = (lineId: string, txId: string) =>
  request(() => {
    authorize("reconciliation", "edit");
    const db = getDb();
    const line =
      db.statementLines.find((l) => l.id === lineId) ??
      notFound("Statement line");
    const tx =
      db.transactions.find((t) => t.id === txId) ?? notFound("Transaction");
    recOpen(line.accountId, periodOf(line.date));
    const amt = tx.direction === "in" ? tx.amount : -tx.amount;
    if (amt !== line.amount)
      throw new ApiError(
        `Matched amounts differ by ${fmt(Math.abs(amt - line.amount))} RWF — create an adjustment or pick other lines.`,
        "invalid",
      );
    if (db.statementLines.some((l) => l.matchedTransactionId === txId))
      throw new ApiError(
        `${tx.ref} is already matched to another bank line.`,
        "conflict",
      );
    mutate((d) => ({
      statementLines: d.statementLines.map((l) =>
        l.id === lineId ? { ...l, matchedTransactionId: txId } : l,
      ),
    }));
  });
// The second argument is what undo re-matches in api mode.
export const unmatchStatementLine = (lineId: string, _matchedTxId?: string) =>
  request(() => {
    authorize("reconciliation", "edit");
    const line =
      getDb().statementLines.find((l) => l.id === lineId) ??
      notFound("Statement line");
    recOpen(line.accountId, periodOf(line.date));
    const token = snapshot(["statementLines"]);
    mutate((d) => ({
      statementLines: d.statementLines.map((l) =>
        l.id === lineId ? { ...l, matchedTransactionId: undefined } : l,
      ),
    }));
    return { token };
  });
/** Books a bank-only line (interest, charges) and matches it in one step. */
export const createEntryFromLine = (
  lineId: string,
  input: { ledgerCode: string; departmentId: DepartmentId },
) =>
  request(() => {
    const user = authorize("reconciliation", "edit");
    const db = getDb();
    const line =
      db.statementLines.find((l) => l.id === lineId) ??
      notFound("Statement line");
    recOpen(line.accountId, periodOf(line.date));
    if (line.matchedTransactionId)
      throw new ApiError("This line is already matched.", "conflict");
    const la = db.ledgerAccounts.find((l) => l.code === input.ledgerCode);
    if (!la) throw new ApiError("Pick a category.", "invalid");
    const txId = newId("tx");
    const token = snapshot(["transactions", "statementLines"]);
    mutate((d) => ({
      transactions: [
        ...d.transactions,
        {
          id: txId,
          ref: txRef(d),
          createdAt: nowIso(),
          createdBy: user.id,
          date: line.date,
          amount: Math.abs(line.amount),
          direction: line.amount > 0 ? "in" : "out",
          accountId: line.accountId,
          ledgerCode: input.ledgerCode,
          departmentId: input.departmentId,
          method: "bank",
          description: line.description,
          counterparty:
            db.accounts.find((a) => a.id === line.accountId)?.institution ??
            "Bank",
          reference: `STMT-${line.id}`.toUpperCase(),
          status: "cleared",
        },
      ],
      statementLines: d.statementLines.map((l) =>
        l.id === lineId ? { ...l, matchedTransactionId: txId } : l,
      ),
    }));
    audit({
      action: "create",
      entity: { type: "transaction", id: txId },
      entityRef: line.description,
      summary: `Created ${la.name} ${fmt(Math.abs(line.amount))} from a bank line and matched it`,
    });
    return { token, name: la.name };
  });
/** Mock import: the bank's statement for the month so far, one line per cleared book entry, auto-matched. */
export const importStatement = (accountId: string, period: string) =>
  request(() => {
    authorize("reconciliation", "edit");
    const db = getDb();
    const account =
      db.accounts.find((a) => a.id === accountId) ?? notFound("Account");
    if (
      db.statementLines.some(
        (l) => l.accountId === accountId && periodOf(l.date) === period,
      )
    )
      throw new ApiError(
        `This statement overlaps ${monthLabel(period)} already imported — lines would be duplicated.`,
        "conflict",
      );
    const end =
      periodEnd(period) < today() ? periodEnd(period) : addDays(today(), -1);
    const txs = db.transactions.filter(
      (t) =>
        t.accountId === accountId &&
        t.status === "cleared" &&
        periodOf(t.date) === period &&
        t.date <= end,
    );
    const lines = txs.map((t, i) => ({
      id: newId(`stl${i}`),
      accountId,
      date: t.date,
      amount: t.direction === "in" ? t.amount : -t.amount,
      description: `${t.counterparty} ${t.reference}`.slice(0, 60),
      matchedTransactionId: t.id,
    }));
    const closing = accountBalance(db, accountId, end);
    mutate((d) => ({
      statementLines: [...d.statementLines, ...lines],
      reconciliations: d.reconciliations.some(
        (r) => r.accountId === accountId && r.period === period,
      )
        ? d.reconciliations.map((r) =>
            r.accountId === accountId && r.period === period
              ? { ...r, statementClosing: closing }
              : r,
          )
        : [
            ...d.reconciliations,
            {
              id: newId("rec"),
              createdAt: nowIso(),
              accountId,
              period,
              statementClosing: closing,
              status: "in-progress" as const,
            },
          ],
    }));
    audit({
      action: "create",
      entity: { type: "statement", id: accountId },
      entityRef: `${account.slug}/${period}`,
      summary: `Imported ${lines.length} statement lines for ${account.name}`,
    });
    return { lines: lines.length };
  });
export const finishReconciliation = (accountId: string, period: string) =>
  request(() => {
    const user = authorize("reconciliation", "edit");
    const db = getDb();
    const w = reconWorkspace(db, accountId, period);
    if (w.empty) throw new ApiError("Import a statement first.", "invalid");
    if (w.difference !== 0)
      throw new ApiError(
        `Difference must be 0 (currently ${fmt(w.difference)}).`,
        "conflict",
      );
    if (w.unmatchedBank.length)
      throw new ApiError(
        `${w.unmatchedBank.length} bank lines still need a match.`,
        "conflict",
      );
    mutate((d) => ({
      reconciliations: d.reconciliations.map((r) =>
        r.accountId === accountId && r.period === period
          ? { ...r, status: "reconciled" as const, reconciledById: user.id }
          : r,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "reconciliation", id: `${accountId}-${period}` },
      entityRef: `${w.account!.name} ${period}`,
      summary: `Finished reconciliation of ${w.account!.name} to ${w.end}`,
    });
  });

/* ───────────── Month-end close (S47) ───────────── */

export const getClose = (period: string) =>
  request(() => {
    authorize("reconciliation", "view");
    const db = getDb();
    const v = closeView(db, period);
    const name = (id?: string) =>
      id ? db.users.find((u) => u.id === id)?.name : undefined;
    const activity = db.auditEvents
      .filter((e) => e.entity.type === "month-close" && e.entityRef === period)
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 6)
      .map((e) => ({ ...e, actor: name(e.actorId) ?? "Someone" }));
    return {
      ...v,
      lockedBy: name(v.mc?.lockedById),
      submittedBy: name(v.mc?.submittedById),
      periods: db.monthCloses
        .map((m) => ({ period: m.period, status: m.status }))
        .sort((a, b) => a.period.localeCompare(b.period)),
      activity,
      ownerName: (id?: string) => name(id),
    };
  });
const closeEditable = (period: string) => {
  const mc =
    getDb().monthCloses.find((m) => m.period === period) ??
    notFound("Month close");
  if (mc.status === "locked")
    throw new ApiError(
      `${monthLabel(period)} is locked. Ask the CEO to reopen it.`,
      "conflict",
    );
  return mc;
};
export const setCloseTask = (period: string, taskId: string, done: boolean) =>
  request(() => {
    const user = authorize("reconciliation", "edit");
    const mc = closeEditable(period);
    const checklist = done
      ? [
          ...mc.checklist.filter((c) => c.id !== taskId),
          { id: taskId, label: taskId, doneById: user.id, doneAt: nowIso() },
        ]
      : mc.checklist.filter((c) => c.id !== taskId);
    update("monthCloses", mc.id, { checklist });
    audit({
      action: "update",
      entity: { type: "month-close", id: mc.id },
      entityRef: period,
      summary:
        `${done ? "Marked" : "Reopened"} '${taskId}' ${done ? "done" : ""}`.trim(),
    });
  });
/** S47 petty-cash count: ticks the task and posts the shortage/overage to the cash box so books match the count. */
export const countPettyCash = (period: string, counted: number) =>
  request(() => {
    const user = authorize("reconciliation", "edit");
    const mc = closeEditable(period);
    if (!Number.isFinite(counted) || counted < 0)
      throw new ApiError("Enter the cash you counted.", "invalid");
    const db = getDb();
    const box =
      db.accounts.find((a) => a.kind === "cash") ?? notFound("Petty cash box");
    const date = periodEnd(period) < today() ? periodEnd(period) : today();
    const expected = accountBalance(db, box.id, date);
    const diff = Math.round(counted) - expected;
    const note = !diff
      ? "matches the books"
      : `${diff < 0 ? "short" : "over"} ${fmt(Math.abs(diff))} posted`;
    const token = snapshot(["transactions", "monthCloses"]);
    mutate((d) => ({
      transactions: diff
        ? [
            ...d.transactions,
            {
              id: newId("tx"),
              ref: txRef(d),
              createdAt: nowIso(),
              createdBy: user.id,
              date,
              amount: Math.abs(diff),
              direction: diff > 0 ? ("in" as const) : ("out" as const),
              accountId: box.id,
              ledgerCode: diff > 0 ? "4300" : "5800",
              departmentId: "admin" as const,
              method: "cash" as const,
              description: `Petty cash count ${diff < 0 ? "shortage" : "overage"} – ${period}`,
              counterparty: box.name,
              reference: `COUNT-${period}`,
              status: "cleared" as const,
            },
          ]
        : d.transactions,
      monthCloses: d.monthCloses.map((m) =>
        m.id === mc.id
          ? {
              ...m,
              checklist: [
                ...m.checklist.filter((c) => c.id !== "petty-cash"),
                { id: "petty-cash", label: note, doneById: user.id, doneAt: nowIso() },
              ],
            }
          : m,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "month-close", id: mc.id },
      entityRef: period,
      summary: `Counted petty cash ${fmt(counted)} (books ${fmt(expected)}): ${note}`,
    });
    return { token, expected, diff, note };
  });
/** Finance manager submits for the CEO; the CEO (or a finance manager when they are the only approver) locks. */
export const lockPeriod = (period: string) =>
  request(() => {
    const user = authorize("reconciliation", "edit");
    const mc = closeEditable(period);
    const v = closeView(getDb(), period);
    if (v.open)
      throw new ApiError(
        `Couldn't lock: ${v.open} task${v.open === 1 ? "" : "s"} still open.`,
        "conflict",
      );
    if (user.role !== "ceo") {
      if (mc.status === "in-review")
        throw new ApiError("Already waiting for the CEO to lock.", "conflict");
      update("monthCloses", mc.id, {
        status: "in-review",
        submittedById: user.id,
      });
      audit({
        action: "update",
        entity: { type: "month-close", id: mc.id },
        entityRef: period,
        summary: `Prepared ${monthLabel(period)} and sent it to the CEO to lock`,
      });
      return { status: "in-review" as const };
    }
    update("monthCloses", mc.id, {
      status: "locked",
      lockedById: user.id,
      lockedAt: nowIso(),
    });
    audit({
      action: "update",
      entity: { type: "month-close", id: mc.id },
      entityRef: period,
      summary: `Locked ${monthLabel(period)}`,
    });
    return { status: "locked" as const };
  });
export const reopenPeriod = (period: string, reason: string) =>
  request(() => {
    const user = actor();
    if (user.role !== "ceo")
      throw new ApiError(
        "Only the CEO can reopen a locked month.",
        "forbidden",
      );
    const mc =
      getDb().monthCloses.find((m) => m.period === period) ??
      notFound("Month close");
    if (mc.status !== "locked")
      throw new ApiError(`${monthLabel(period)} isn't locked.`, "conflict");
    if (!reason.trim())
      throw new ApiError("Say why the month is reopened.", "invalid");
    update("monthCloses", mc.id, {
      status: "open",
      reopenReason: reason.trim(),
      lockedById: undefined,
      lockedAt: undefined,
    });
    audit({
      action: "update",
      entity: { type: "month-close", id: mc.id },
      entityRef: period,
      summary: `Reopened ${monthLabel(period)}: ${reason.trim()}`,
    });
  });
/** Starts a close for a month that has none yet (template tasks, all open). */
export const startClose = (period: string) =>
  request(() => {
    authorize("reconciliation", "edit");
    if (getDb().monthCloses.some((m) => m.period === period))
      throw new ApiError("This month's close has already started.", "conflict");
    mutate((d) => ({
      monthCloses: [
        ...d.monthCloses,
        {
          id: `close-${period}`,
          period,
          createdAt: nowIso(),
          status: "open" as const,
          checklist: [],
        },
      ],
    }));
  });

export type NewAccount = { name: string; kind: "bank" | "momo" | "cash"; institution: string; number: string; openingBalance: number };
export const createAccount = (input: NewAccount) =>
  request(() => {
    const user = authorize("accounts", "edit");
    const db = getDb();
    if (input.name.trim().length < 2) throw new ApiError("Give the account a name.", "invalid");
    if (!input.institution.trim()) throw new ApiError("Pick the bank or provider.", "invalid");
    if (!Number.isInteger(input.openingBalance) || input.openingBalance < 0) throw new ApiError("Opening balance must be a whole RWF amount.", "invalid");
    const slug = input.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (db.accounts.some((a) => a.slug === slug)) throw new ApiError("An account with that name already exists.", "conflict");
    const digits = input.number.replace(/\D/g, "");
    const account = { id: newId("acc"), slug, createdAt: nowIso(), createdBy: user.id, name: input.name.trim(), kind: input.kind, institution: input.institution.trim(), numberMasked: digits ? `••${digits.slice(-4)}` : "—", openingBalance: input.openingBalance, openingDate: today() };
    mutate((d) => ({ accounts: [...d.accounts, account] }));
    audit({ action: "create", entity: { type: "account", id: account.id }, entityRef: slug, summary: `Added account ${account.name}` });
    return account;
  });
/** Names and balances the finance screens label rows with. */
export const getFinanceRefs = () =>
  request(() => {
    const db = getDb();
    const rows = cashPosition(db).rows.map((r) => ({ ...r, trend: balanceSeries(db, r.account.id) }));
    return { rows, ledgerAccounts: db.ledgerAccounts };
  });
/** Companies an invoice can be billed to. */
export const getBillingParties = () =>
  request(() => {
    authorize("invoices", "view");
    const db = getDb();
    return [
      ...db.customers.filter((c) => c.kind === "company").map((c) => ({ type: "customer" as "customer" | "tenant", id: c.id, name: c.name, tin: c.tin, email: c.contact.email, phone: c.contact.phone, address: c.address })),
      ...db.tenants.filter((t) => t.kind === "company").map((t) => ({ type: "tenant" as const, id: t.id, name: t.name, tin: t.tin, email: t.contact.email, phone: t.contact.phone, address: undefined as string | undefined })),
    ];
  });
export const getAccounts = () =>
  request(() => {
    authorize("accounts", "view");
    const db = getDb();
    const cash = cashPosition(db);
    return { ...cash, rows: cash.rows.map((r) => ({ ...r, trend: balanceSeries(db, r.account.id) })) };
  });

export type InvoiceTab = "all" | "draft" | "issued" | "overdue" | "paid" | "void";
export const pageInvoices = async (p: { q?: string; tab: InvoiceTab; sort?: string; cursor?: string; limit?: number }) => {
  const all = (await listInvoices()).sort((a, b) => b.invoice.ref.localeCompare(a.invoice.ref));
  const inTab = (r: (typeof all)[number], tab: string) => tab === "all" || r.state === tab || (tab === "issued" && r.state === "overdue");
  const base = all.filter((r) => matches(p.q, r.invoice.ref, r.invoice.customer.name));
  const sum = (rows: typeof all) => ({ amount: rows.reduce((s, r) => s + r.totals.total, 0), count: rows.length });
  return {
    ...paged(
      base.filter((r) => inTab(r, p.tab)),
      p,
      { ref: (r) => r.invoice.ref, customer: (r) => r.invoice.customer.name, dept: (r) => r.invoice.departmentId, issued: (r) => r.invoice.issueDate, due: (r) => r.invoice.dueDate, total: (r) => r.totals.total, status: (r) => r.state },
      "-ref",
    ),
    counts: Object.fromEntries(["all", "draft", "issued", "overdue", "paid", "void"].map((t) => [t, base.filter((r) => inTab(r, t)).length])) as Record<InvoiceTab, number>,
    summary: {
      open: sum(all.filter((r) => r.state === "issued" || r.state === "overdue")),
      overdue: sum(all.filter((r) => r.state === "overdue")),
      drafts: all.filter((r) => r.state === "draft").length,
    },
  };
};

export const pageBills = async (p: { q?: string; view: BillView; sort?: string; cursor?: string; limit?: number }) => {
  const { rows, counts } = await getBills(p.view);
  const found = rows.filter((b) => matches(p.q, b.supplierName, b.supplierRef ?? "", b.ref, b.description));
  const page = paged(found, p, { supplierName: (b) => b.supplierName, no: (b) => b.supplierRef ?? b.ref, dueDate: (b) => b.dueDate, amount: (b) => billTotal(b) }, "");
  return {
    ...page,
    counts,
    summary: { total: found.reduce((s, b) => s + billTotal(b), 0), owed: billsOwed({ bills: (await getBills("all")).rows }) },
  };
};
