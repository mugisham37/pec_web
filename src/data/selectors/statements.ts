/**
 * Q3 statements: trial balance and balance sheet, derived from the cash book.
 * Each transaction is read as double entry: the bank/MoMo/cash account on one side, its ledger code
 * on the other. Opening balances sit against "Opening balance equity", so debits always equal credits.
 * shortcut: cash basis, no year-end close (income/expense are cumulative since the books start); upgrade with accrual journals in pec_server.
 */
import type { Transaction } from "../../domain/index.ts";
import type { DB } from "../schema.ts";
import { accountBalance } from "./finance.ts";

type StDb = Pick<DB, "accounts" | "transactions" | "ledgerAccounts">;
const live = (t: Transaction) => t.status !== "void";
const signed = (t: Pick<Transaction, "direction" | "amount">) => (t.direction === "in" ? t.amount : -t.amount);

export const OPENING_EQUITY = { code: "3000", name: "Opening balance equity" } as const;
export type TbType = "asset" | "liability" | "equity" | "income" | "expense";
export type TbRow = { code: string; name: string; type: TbType; debit: number; credit: number };

/** Net debit (positive) per ledger code up to `asOf`, inside each account's books window. */
function ledgerNet(db: StDb, asOf: string): Map<string, number> {
  const open = new Map(db.accounts.map((a) => [a.id, a.openingDate]));
  const m = new Map<string, number>();
  for (const t of db.transactions) {
    const from = open.get(t.accountId);
    if (!live(t) || from === undefined || t.date < from || t.date > asOf) continue;
    m.set(t.ledgerCode, (m.get(t.ledgerCode) ?? 0) - signed(t));
  }
  return m;
}

const side = (net: number) => (net >= 0 ? { debit: net, credit: 0 } : { debit: 0, credit: -net });

export function trialBalance(db: StDb, asOf: string) {
  const rows: TbRow[] = db.accounts.map((a, i) => ({
    code: `10${String(i + 1).padStart(2, "0")}`,
    name: a.name,
    type: "asset" as const,
    ...side(accountBalance(db, a.id, asOf)),
  }));
  const net = ledgerNet(db, asOf);
  for (const l of [...db.ledgerAccounts].sort((a, b) => a.code.localeCompare(b.code))) {
    const n = net.get(l.code) ?? 0;
    if (n) rows.push({ code: l.code, name: l.name, type: l.type, ...side(n) });
    net.delete(l.code);
  }
  // Codes missing from the chart of accounts still count, so the totals never drift.
  for (const [code, n] of net) if (n) rows.push({ code, name: code ? `Unmapped code ${code}` : "Not categorised yet", type: n > 0 ? "expense" : "income", ...side(n) });
  const opening = db.accounts.filter((a) => a.openingDate <= asOf).reduce((s, a) => s + a.openingBalance, 0);
  if (opening) rows.push({ ...OPENING_EQUITY, type: "equity", ...side(-opening) });
  rows.sort((a, b) => a.code.localeCompare(b.code));
  const debit = rows.reduce((s, r) => s + r.debit, 0);
  const credit = rows.reduce((s, r) => s + r.credit, 0);
  return { rows, totals: { debit, credit }, balanced: debit === credit };
}

export type BsLine = { code: string; name: string; amount: number };
/** Assets = liabilities + equity (retained earnings = income − expenses since the books start). */
export function balanceSheet(db: StDb, asOf: string) {
  const tb = trialBalance(db, asOf).rows;
  const bal = (r: TbRow) => r.debit - r.credit;
  const pick = (t: TbType, sign: 1 | -1): BsLine[] =>
    tb.filter((r) => r.type === t).map((r) => ({ code: r.code, name: r.name, amount: sign * bal(r) }));
  // Cash basis: a tax account paid more than it accrued has a debit balance; show it as an asset, not a negative liability.
  const owed = pick("liability", -1);
  const assets = [...pick("asset", 1), ...owed.filter((l) => l.amount < 0).map((l) => ({ ...l, name: `${l.name.replace(/ payable$/, "")} paid`, amount: -l.amount }))];
  const liabilities = owed.filter((l) => l.amount >= 0);
  const income = tb.filter((r) => r.type === "income").reduce((s, r) => s - bal(r), 0);
  const expense = tb.filter((r) => r.type === "expense").reduce((s, r) => s + bal(r), 0);
  const equity = [...pick("equity", -1), { code: "3900", name: "Retained earnings", amount: income - expense }];
  const sum = (x: BsLine[]) => x.reduce((s, l) => s + l.amount, 0);
  const totals = { assets: sum(assets), liabilities: sum(liabilities), equity: sum(equity) };
  return { assets, liabilities, equity, totals, balanced: totals.assets === totals.liabilities + totals.equity };
}
