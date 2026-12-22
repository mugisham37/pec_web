import type { Bill, Budget, BankStatementLine, Invoice, MonthClose, Reconciliation } from "../../domain/index.ts";
import { invoiceTotals, vatOnNet, withholding } from "../../domain/rules.ts";
import { addDays, at, lastPeriods, periodEnd, today } from "../clock.ts";
import { accountBalance } from "../selectors/finance.ts";
import { ACCOUNT, accounts, LEDGER, ledgerAccounts, type Ledger } from "./ledger.ts";
import { pad, type Rng } from "./rng.ts";
import { userId } from "./people.ts";

const FM = userId("Diane Kamanzi");
const ACC = userId("Jeanne Uwamahoro");
import { PAYROLL } from "./payroll.ts";
export { PAYROLL };

/** Company-wide running costs: payroll, office, utilities, bank charges, transfers. */
export function seedRunningCosts(rng: Rng, ledger: Ledger) {
  const bills: Bill[] = [];
  for (const period of lastPeriods(6)) {
    const end = periodEnd(period);
    if (end <= today() || period === lastPeriods(1)[0]) {
      const payday = addDays(end, -2) <= today() ? addDays(end, -2) : undefined;
      if (payday) {
        const net = PAYROLL.gross - PAYROLL.paye - PAYROLL.rssbEmployee;
        const transferId = `trf-payroll-${period}`;
        ledger.add({ date: addDays(payday, -1), amount: net, direction: "out", accountId: ACCOUNT.bk, ledgerCode: LEDGER.transfer, departmentId: "finance", method: "bank", description: `Transfer to payroll ${period}`, counterparty: "I&M Payroll", transferId });
        ledger.add({ date: addDays(payday, -1), amount: net, direction: "in", accountId: ACCOUNT.im, ledgerCode: LEDGER.transfer, departmentId: "finance", method: "bank", description: `Transfer from BK Main ${period}`, counterparty: "BK Main", transferId });
        // Salaries split by department headcount so department P&Ls carry their own staff.
        const split: [string, number][] = [["real-estate", 0.28], ["events", 0.22], ["ecommerce", 0.22], ["finance", 0.16], ["admin", 0.12]];
        for (const [dept, share] of split) ledger.add({ date: payday, amount: Math.round(PAYROLL.gross * share), direction: "out", accountId: ACCOUNT.im, ledgerCode: LEDGER.salaries, departmentId: dept as "finance", method: "bank", description: `Salaries ${period}`, counterparty: "Staff payroll", source: { type: "payroll", id: period } });
        // Gross salary expense; PAYE and RSSB withheld are paid to RRA/RSSB on the 15th, so back them out of the bank leg.
        ledger.add({ date: payday, amount: PAYROLL.paye + PAYROLL.rssbEmployee, direction: "in", accountId: ACCOUNT.im, ledgerCode: LEDGER.paye, departmentId: "finance", method: "bank", description: `PAYE and RSSB withheld ${period}`, counterparty: "Staff payroll" });
      }
    }
    const first = `${period}-01`;
    if (first > today()) continue;
    const fixed: [string, string, number, string, boolean][] = [
      ["Kigali Heights Management", LEDGER.officeRent, 2_200_000, "Office rent", true],
      ["REG (electricity)", LEDGER.utilities, rng.money(380_000, 460_000, 5_000), "Electricity", false],
      ["WASAC", LEDGER.utilities, rng.money(90_000, 130_000, 5_000), "Water", false],
      ["Liquid Telecom Rwanda", LEDGER.utilities, 450_000, "Internet", true],
      ["KK Security Ltd", LEDGER.supplies, 600_000, "Office security", false],
    ];
    fixed.forEach(([supplier, code, net, label, vatable], i) => {
      const billDate = addDays(first, 2 + i);
      if (billDate > today()) return;
      const due = addDays(billDate, 14);
      const wht = supplier === "KK Security Ltd" ? withholding(net) : 0;
      const paid = due < today() || (period !== "2026-12" && true);
      const bill: Bill = {
        id: `bill-run-${period}-${i}`, ref: "BILL-2026-0000", createdAt: at(billDate), createdBy: ACC, supplierName: supplier, departmentId: "admin", ledgerCode: code,
        description: `${label} ${period}`, net, vat: vatable ? vatOnNet(net) : 0, withholding: wht, billDate, dueDate: due, status: paid ? "paid" : i === 0 ? "approved" : "pending-approval",
      };
      if (paid) {
        bill.paidAt = due > today() ? today() : due;
        bill.transactionId = ledger.add({ date: bill.paidAt, amount: net + bill.vat - wht, direction: "out", accountId: ACCOUNT.bk, ledgerCode: code, departmentId: "admin", method: "bank", description: bill.description, counterparty: supplier, source: { type: "bill", id: bill.id } });
      }
      bills.push(bill);
    });
    // Monthly bank and MoMo charges.
    for (const acc of [ACCOUNT.bk, ACCOUNT.equity, ACCOUNT.mtn]) {
      const d = periodEnd(period) <= today() ? periodEnd(period) : undefined;
      if (d) ledger.add({ date: d, time: "23:00", amount: rng.money(8_000, 45_000, 500), direction: "out", accountId: acc, ledgerCode: LEDGER.bankCharges, departmentId: "finance", method: acc === ACCOUNT.mtn ? "momo" : "bank", description: "Monthly charges", counterparty: acc === ACCOUNT.mtn ? "MTN Rwanda" : "Bank" });
    }
    // Sweep MoMo and Airtel float into BK so wallets stay operational, not savings.
    for (const [acc, d] of [ACCOUNT.mtn, ACCOUNT.airtel].flatMap((a) => [[a, `${period}-15`], [a, addDays(periodEnd(period), -1)]] as const)) {
      if (d > today()) continue;
      const amount = Math.max(0, Math.floor(accountBalance({ accounts, transactions: ledger.txs }, acc, d) * 0.85 / 100_000) * 100_000);
      if (!amount) continue;
      const transferId = `trf-sweep-${acc}-${d}`;
      ledger.add({ date: d, time: "17:00", amount, direction: "out", accountId: acc, ledgerCode: LEDGER.transfer, departmentId: "finance", method: acc === ACCOUNT.mtn ? "momo" : "airtel", description: "Sweep to BK Main", counterparty: "BK Main", transferId });
      ledger.add({ date: d, time: "17:00", amount, direction: "in", accountId: ACCOUNT.bk, ledgerCode: LEDGER.transfer, departmentId: "finance", method: "bank", description: `Sweep from ${acc === ACCOUNT.mtn ? "MTN MoMo" : "Airtel Money"}`, counterparty: acc === ACCOUNT.mtn ? "MTN MoMo" : "Airtel Money", transferId });
    }
  }
  return { bills };
}

const CLIENTS: [string, string, string, Invoice["departmentId"], number][] = [
  ["MTN Rwanda", "100003412", "Sponsorship – Kigali Jazz Night", "events", 8_000_000],
  ["Bank of Kigali", "100003188", "Corporate tickets – Kigali Tech Summit (40)", "events", 2_000_000],
  ["RwandAir", "100004501", "Branding package – New Year Countdown", "events", 5_500_000],
  ["Kigali Hub Ltd", "102345678", "Office supplies bulk order", "ecommerce", 1_240_000],
  ["Inyange Industries", "100229931", "Booth rental – Kigali Food Festival", "events", 1_500_000],
  ["Bright Tech Ltd", "108334512", "Fit-out recharge – Kimihurura O-2", "real-estate", 950_000],
  ["Umubano Hotel", "101998273", "Corporate gift hampers (60)", "ecommerce", 2_100_000],
  ["Primus Rwanda", "100771230", "Sponsorship – Gospel Night", "events", 3_000_000],
  ["Akagera Logistics", "107245566", "Parking bays rental Q4 – Remera Plaza", "real-estate", 1_800_000],
  ["Visit Rwanda", "100000123", "Kwita Izina after-party partnership", "events", 9_000_000],
];

export function seedInvoices(rng: Rng, ledger: Ledger): Invoice[] {
  const invoices: Invoice[] = [];
  for (let i = 0; i < 25; i++) {
    const [name, ctin, desc, dept, base] = CLIENTS[i % CLIENTS.length];
    const issue = addDays("2026-07-03", Math.round(i * 6.9));
    const status: Invoice["status"] = i === 24 || i === 23 ? "draft" : i === 12 ? "void" : issue < "2026-11-10" ? "paid" : "issued";
    const amount = Math.round((base * (0.6 + rng.next() * 0.6)) / 10_000) * 10_000;
    const inv: Invoice = {
      id: `inv-${pad(388 + i)}`, ref: `INV-2026-${pad(388 + i)}`, createdAt: at(issue), createdBy: i % 2 ? FM : ACC,
      customer: { name, tin: ctin }, departmentId: dept, lines: [{ id: "l1", description: desc, quantity: 1, unitPrice: amount, vat: "standard" }],
      issueDate: issue, dueDate: addDays(issue, 30), status, ...(status !== "draft" && { ebmNumber: `EBM-${rng.int(10000000, 99999999)}` }),
    };
    if (status === "paid") {
      inv.paidAt = addDays(issue, rng.int(10, 32));
      inv.transactionId = ledger.add({ date: inv.paidAt, amount: invoiceTotals(inv.lines).total, direction: "in", accountId: ACCOUNT.bk, ledgerCode: dept === "ecommerce" ? LEDGER.sales : LEDGER.otherIncome, departmentId: dept, method: "bank", description: `${inv.ref} – ${desc}`, counterparty: name, source: { type: "invoice", id: inv.id } });
    }
    invoices.push(inv);
  }
  return invoices;
}

/** FY2026 budgets: the demo ledger starts 1 Jul 2026, so each line is that spend + 8% headroom (≈93% used on 21 Dec). */
export function seedBudgets(ledger: Ledger): Budget[] {
  const depts = ["real-estate", "events", "ecommerce", "finance", "admin"] as const;
  return depts.map((d) => {
    const spend = new Map<string, number>();
    for (const t of ledger.txs) if (t.departmentId === d && t.direction === "out" && ledgerAccounts.find((l) => l.code === t.ledgerCode)?.type === "expense") spend.set(t.ledgerCode, (spend.get(t.ledgerCode) ?? 0) + t.amount);
    return {
      id: `bud-2026-${d}`, createdAt: "2025-12-15T10:00:00+02:00", createdBy: FM, fiscalYear: 2026, departmentId: d, status: "approved",
      lines: [...spend].map(([ledgerCode, v]) => ({ ledgerCode, amount: Math.round((v * 1.08) / 100_000) * 100_000 })),
    } satisfies Budget;
  });
}

export function seedClose(ledger: Ledger) {
  const periods = lastPeriods(6);
  const monthCloses: MonthClose[] = periods.map((p) => {
    const locked = p < "2026-12";
    const steps = ["Bank reconciliations", "Rent and sales posted", "Bills and accruals", "VAT worksheet", "Payroll posted", "Manager review"];
    return {
      id: `close-${p}`, period: p, createdAt: at(addDays(periodEnd(p), 1)), status: locked ? "locked" : "open", ...(locked && { lockedById: userId("Patrick Nshuti") }),
      checklist: steps.map((label, i) => ({ id: `s${i + 1}`, label, ...((locked || i < 2) && { doneById: i % 2 ? FM : ACC, doneAt: at(addDays(periodEnd(p), locked ? 3 + i : -20 + i)) }) })),
    };
  });
  const reconciliations: Reconciliation[] = [];
  for (const acc of accounts.filter((a) => a.kind !== "cash")) {
    for (const p of periods) {
      const open = p === "2026-12";
      reconciliations.push({ id: `rec-${acc.slug}-${p}`, createdAt: at(addDays(periodEnd(p), 2)), accountId: acc.id, period: p, statementClosing: accountBalance({ accounts, transactions: ledger.txs }, acc.id, open ? (acc.id === ACCOUNT.bk ? "2026-12-19" : today()) : periodEnd(p)) + (open && acc.id === ACCOUNT.bk ? -15_500 : 0), status: open ? "in-progress" : "reconciled", ...(!open && { reconciledById: ACC }) });
    }
  }
  // BK statement for December: cleared lines match transactions; two bank-only lines are unmatched.
  const statementLines: BankStatementLine[] = ledger.txs
    .filter((t) => t.accountId === ACCOUNT.bk && t.date >= "2026-12-01" && t.date < "2026-12-20")
    .map((t, i) => ({ id: `stl-${i + 1}`, accountId: ACCOUNT.bk, date: t.date, amount: t.direction === "in" ? t.amount : -t.amount, description: `${t.counterparty} ${t.reference}`.slice(0, 60), matchedTransactionId: t.id }));
  statementLines.push({ id: "stl-x1", accountId: ACCOUNT.bk, date: "2026-12-18", amount: -12_500, description: "SMS banking fee" }, { id: "stl-x2", accountId: ACCOUNT.bk, date: "2026-12-19", amount: -3_000, description: "Cheque book" });
  return { monthCloses, reconciliations, statementLines };
}

/**
 * Work waiting for Finance on 21 Dec (S39, S41): bank/MoMo lines nobody has categorised yet and
 * supplier bills captured from email. Added after budgets and tax so earlier figures don't move.
 */
export function seedFinanceInbox(ledger: Ledger, invoices: Invoice[], bills: Bill[]) {
  const open = invoices.find((i) => i.ref === "INV-2026-0408")!;
  const lines = [
    { date: "2026-12-20", time: "15:44", amount: invoiceTotals(open.lines).total, direction: "in", accountId: ACCOUNT.mtn, method: "momo", description: "MoMo deposit", counterparty: open.customer.name, reference: "MP261220.1544.K07" },
    { date: "2026-12-20", time: "11:02", amount: 300_000, direction: "in", accountId: ACCOUNT.mtn, method: "momo", description: "MoMo deposit – rent dec", counterparty: "078•••4412 NIYONSABA ERIC", reference: "MP261220.1102.A11" },
    { date: "2026-12-21", time: "08:31", amount: 45_000, direction: "in", accountId: ACCOUNT.airtel, method: "airtel", description: "Airtel deposit", counterparty: "073•••1180", reference: "AM261221.0831.Q2" },
    { date: "2026-12-20", time: "17:20", amount: 86_500, direction: "out", accountId: ACCOUNT.bk, method: "card", description: "POS purchase – Simba Supermarket", counterparty: "Simba Supermarket Kacyiru", reference: "POS-77120" },
  ] as const;
  for (const l of lines) ledger.add({ ...l, ledgerCode: "", departmentId: "finance", status: "pending" });
  const n = bills.length;
  const captured = (i: number, b: Omit<Bill, "id" | "ref" | "createdAt" | "status" | "withholding" | "capturedFrom">): Bill => ({ id: `bill-inbox-${i}`, ref: `BILL-2026-${pad(n + i)}`, createdAt: at(b.billDate, "09:14"), status: "draft", withholding: 0, capturedFrom: "email", ...b });
  bills.push(
    captured(1, { supplierName: "Kigali Clean Services Ltd", supplierRef: "KCS-2026-0911", departmentId: "real-estate", ledgerCode: LEDGER.repairs, description: "Monthly cleaning – PEC Plaza – December 2026", net: 550_000, vat: vatOnNet(550_000), billDate: "2026-12-18", dueDate: "2026-12-24", ebmNumber: "0219-2026-114380" }),
    captured(2, { supplierName: "Gasabo Generator Hire", supplierRef: "GGH-0412", departmentId: "events", ledgerCode: LEDGER.eventCosts, description: "Generator hire – Kigali Jazz Night", net: 162_000, vat: vatOnNet(162_000), billDate: "2026-12-19", dueDate: "2026-12-27" }),
  );
}

/** Q3 WHT return: TINs of service suppliers that aren't in the shop supplier list. Umurava Staffing is left without one (S61-b "missing TIN" row). */
export const SERVICE_SUPPLIER_TIN: Record<string, string> = { "KK Security Ltd": "102847391" };
