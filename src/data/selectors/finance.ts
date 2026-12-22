import { inclusiveTotals, invoiceTotals, netFromGross, orderVat } from "../../domain/rules.ts";
import type { Bill, Invoice, Transaction } from "../../domain/index.ts";
import { daysBetween, periodOf, today } from "../clock.ts";
import type { DB } from "../schema.ts";

const signed = (t: Pick<Transaction, "direction" | "amount">) => (t.direction === "in" ? t.amount : -t.amount);
const live = (t: Transaction) => t.status !== "void";

/** Balance = opening balance + every non-void transaction on or after the opening date, up to `asOf`. */
export function accountBalance(db: Pick<DB, "accounts" | "transactions">, accountId: string, asOf = today()): number {
  const acc = db.accounts.find((a) => a.id === accountId);
  if (!acc) return 0;
  return db.transactions.reduce((s, t) => (t.accountId === accountId && live(t) && t.date >= acc.openingDate && t.date <= asOf ? s + signed(t) : s), acc.openingBalance);
}
export function cashPosition(db: Pick<DB, "accounts" | "transactions">, asOf = today()) {
  const rows = db.accounts.map((a) => ({ account: a, balance: accountBalance(db, a.id, asOf) }));
  return { rows, total: rows.reduce((s, r) => s + r.balance, 0) };
}

export type PnlRow = { code: string; name: string; type: "income" | "expense"; amount: number };
/**
 * Profit & loss from transactions in [from, to] (inclusive). Income rows are net of their own
 * reversals (refunds book against income); liability and transfer codes are excluded.
 */
export function profitAndLoss(db: Pick<DB, "transactions" | "ledgerAccounts">, from: string, to: string, departmentId?: string) {
  const byCode = new Map<string, number>();
  for (const t of db.transactions) {
    if (!live(t) || t.date < from || t.date > to || (departmentId && t.departmentId !== departmentId)) continue;
    byCode.set(t.ledgerCode, (byCode.get(t.ledgerCode) ?? 0) + signed(t));
  }
  const rows: PnlRow[] = [];
  for (const la of db.ledgerAccounts) {
    if (la.type !== "income" && la.type !== "expense") continue;
    const v = byCode.get(la.code) ?? 0;
    if (v) rows.push({ code: la.code, name: la.name, type: la.type, amount: la.type === "income" ? v : -v });
  }
  const income = rows.filter((r) => r.type === "income").reduce((s, r) => s + r.amount, 0);
  const expenses = rows.filter((r) => r.type === "expense").reduce((s, r) => s + r.amount, 0);
  return { rows, income, expenses, net: income - expenses, margin: income ? (income - expenses) / income : 0 };
}

/** Monthly income/expense series for charts. */
export function monthlySeries(db: Pick<DB, "transactions" | "ledgerAccounts">, periods: string[], departmentId?: string) {
  return periods.map((p) => {
    const r = profitAndLoss(db, `${p}-01`, `${p}-31`, departmentId);
    return { period: p, income: r.income, expenses: r.expenses, net: r.net };
  });
}

export const invoiceTotal = (inv: Pick<Invoice, "lines">) => invoiceTotals(inv.lines);
export const billTotal = (b: Pick<Bill, "net" | "vat" | "withholding">) => b.net + b.vat - b.withholding;

export type InvoiceState = "draft" | "issued" | "overdue" | "paid" | "void";
export function invoiceState(inv: Invoice, asOf = today()): InvoiceState {
  return inv.status === "issued" && inv.dueDate < asOf ? "overdue" : inv.status;
}

type Aging = { current: number; d1_30: number; d31_60: number; d60plus: number; total: number };
const bucket = (a: Aging, amount: number, due: string, asOf: string) => {
  const late = daysBetween(due, asOf);
  if (late <= 0) a.current += amount;
  else if (late <= 30) a.d1_30 += amount;
  else if (late <= 60) a.d31_60 += amount;
  else a.d60plus += amount;
  a.total += amount;
};
const emptyAging = (): Aging => ({ current: 0, d1_30: 0, d31_60: 0, d60plus: 0, total: 0 });

/** Open customer invoices by age. */
export function receivables(db: Pick<DB, "invoices">, asOf = today()): Aging {
  const a = emptyAging();
  for (const inv of db.invoices) if (inv.status === "issued") bucket(a, invoiceTotal(inv).total, inv.dueDate, asOf);
  return a;
}
/** Approved/pending bills not yet paid, by age. */
export function payables(db: Pick<DB, "bills">, asOf = today()): Aging {
  const a = emptyAging();
  for (const b of db.bills) if (b.status === "approved" || b.status === "pending-approval") bucket(a, billTotal(b), b.dueDate, asOf);
  return a;
}

/** VAT return for a month: output VAT on sales minus input VAT on bills. */
export function vatReturn(db: Pick<DB, "orders" | "ticketSales" | "invoices" | "bills" | "returns">, period: string) {
  let output = 0;
  for (const o of db.orders) if (o.paidAt && periodOf(o.paidAt.slice(0, 10)) === period) output += orderVat(o);
  for (const s of db.ticketSales) if (s.status === "paid" && periodOf(s.soldAt.slice(0, 10)) === period) output += inclusiveTotals([{ quantity: s.qty, unitPrice: s.total / s.qty, vat: "standard" }]).vat;
  for (const inv of db.invoices) if ((inv.status === "issued" || inv.status === "paid") && periodOf(inv.issueDate) === period) output += invoiceTotal(inv).vat;
  for (const r of db.returns) if (r.refundedAt && periodOf(r.refundedAt.slice(0, 10)) === period) output -= netFromGross(r.refundAmount).vat;
  let input = 0;
  for (const b of db.bills) if (b.status !== "draft" && b.status !== "void" && periodOf(b.billDate) === period) input += b.vat;
  return { output, input, payable: output - input };
}

/** Withholding tax held on bills paid in the period. */
export function whtForPeriod(db: Pick<DB, "bills">, period: string): number {
  return db.bills.reduce((s, b) => (b.paidAt && periodOf(b.paidAt) === period ? s + b.withholding : s), 0);
}

/** Budget vs actual per ledger line for a department and fiscal year. */
export function budgetVsActual(db: Pick<DB, "budgets" | "transactions">, departmentId: string, fiscalYear: number) {
  const budget = db.budgets.find((b) => b.departmentId === departmentId && b.fiscalYear === fiscalYear);
  if (!budget) return [];
  return budget.lines.map((l) => {
    const actual = db.transactions.reduce((s, t) => (live(t) && t.departmentId === departmentId && t.ledgerCode === l.ledgerCode && t.date.startsWith(String(fiscalYear)) ? s - signed(t) : s), 0);
    return { ledgerCode: l.ledgerCode, budget: l.amount, actual, remaining: l.amount - actual, used: l.amount ? actual / l.amount : 0 };
  });
}
