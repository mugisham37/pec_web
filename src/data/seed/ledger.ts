import type { Account, DepartmentId, EntityLink, LedgerAccount, PaymentMethod, Transaction } from "../../domain/index.ts";
import { at } from "../clock.ts";

export const OPENING_DATE = "2026-07-01";
const T0 = "2024-01-15T09:00:00+02:00";

export const ACCOUNT = { bk: "acc-bk-main", equity: "acc-equity-ops", im: "acc-im-payroll", mtn: "acc-mtn-momo", airtel: "acc-airtel-money", petty: "acc-petty-cash" } as const;

export const accounts: Account[] = [
  { id: ACCOUNT.bk, slug: "bk-main", createdAt: T0, name: "BK Main", kind: "bank", institution: "Bank of Kigali", numberMasked: "••4471", openingBalance: 41_800_000, openingDate: OPENING_DATE },
  { id: ACCOUNT.equity, slug: "equity-operations", createdAt: T0, name: "Equity Operations", kind: "bank", institution: "Equity Bank Rwanda", numberMasked: "••2290", openingBalance: 9_650_000, openingDate: OPENING_DATE },
  { id: ACCOUNT.im, slug: "im-payroll", createdAt: T0, name: "I&M Payroll", kind: "bank", institution: "I&M Bank Rwanda", numberMasked: "••8812", openingBalance: 1_250_000, openingDate: OPENING_DATE },
  { id: ACCOUNT.mtn, slug: "mtn-momo", createdAt: T0, name: "MTN MoMo Company Main", kind: "momo", institution: "MTN Rwanda", numberMasked: "••3307", openingBalance: 2_340_000, openingDate: OPENING_DATE },
  { id: ACCOUNT.airtel, slug: "airtel-money", createdAt: T0, name: "Airtel Money Merchant", kind: "momo", institution: "Airtel Rwanda", numberMasked: "••5521", openingBalance: 610_000, openingDate: OPENING_DATE },
  { id: ACCOUNT.petty, slug: "petty-cash", createdAt: T0, name: "Petty cash – Finance office", kind: "cash", institution: "Cash box", numberMasked: "Safe 1", openingBalance: 420_000, openingDate: OPENING_DATE, custodianId: "usr-jeanne-uwamahoro" },
];

export const LEDGER = {
  rent: "4000", saleCommission: "4010", tickets: "4100", sales: "4200", salesReturns: "4290", otherIncome: "4300",
  purchases: "5000", payouts: "5100", repairs: "5200", eventCosts: "5300", salaries: "5400", officeRent: "5500",
  utilities: "5510", marketing: "5600", transport: "5700", supplies: "5800", bankCharges: "5900", equipment: "5950",
  deposits: "2600", buyerFunds: "2610", paye: "2100", vat: "2200", wht: "2300", rssb: "2400", cit: "2500", transfer: "1900",
} as const;

export const ledgerAccounts: LedgerAccount[] = [
  { code: "3000", name: "Opening balance equity", type: "equity" },
  { code: "4000", name: "Rent collected", type: "income" },
  { code: "4010", name: "Sale commissions", type: "income" },
  { code: "4100", name: "Ticket sales", type: "income" },
  { code: "4200", name: "Shop sales", type: "income" },
  { code: "4290", name: "Sales returns & refunds", type: "income" },
  { code: "4300", name: "Sponsorship & other income", type: "income" },
  { code: "5000", name: "Stock purchases", type: "expense" },
  { code: "5100", name: "Landlord payouts", type: "expense" },
  { code: "5200", name: "Repairs & maintenance", type: "expense" },
  { code: "5300", name: "Event production costs", type: "expense" },
  { code: "5400", name: "Salaries & wages", type: "expense" },
  { code: "5500", name: "Office rent", type: "expense" },
  { code: "5510", name: "Utilities & internet", type: "expense" },
  { code: "5600", name: "Marketing", type: "expense" },
  { code: "5700", name: "Transport & logistics", type: "expense" },
  { code: "5800", name: "Supplies", type: "expense" },
  { code: "5900", name: "Bank & MoMo charges", type: "expense" },
  { code: "5950", name: "Equipment", type: "expense" },
  { code: "1900", name: "Internal transfers", type: "asset" },
  { code: "2100", name: "PAYE payable", type: "liability" },
  { code: "2600", name: "Tenant deposits held", type: "liability" },
  { code: "2610", name: "Buyer funds held for sellers", type: "liability" },
  { code: "2200", name: "VAT payable", type: "liability" },
  { code: "2300", name: "Withholding tax payable", type: "liability" },
  { code: "2400", name: "RSSB contributions payable", type: "liability" },
  { code: "2500", name: "Corporate income tax", type: "liability" },
];

export const accountForMethod = (m: PaymentMethod): string =>
  m === "momo" ? ACCOUNT.mtn : m === "airtel" ? ACCOUNT.airtel : m === "cash" ? ACCOUNT.petty : m === "card" ? ACCOUNT.equity : ACCOUNT.bk;

export type TxInput = {
  date: string;
  time?: string;
  amount: number;
  direction: "in" | "out";
  accountId: string;
  ledgerCode: string;
  departmentId: DepartmentId;
  method: PaymentMethod;
  description: string;
  counterparty: string;
  reference?: string;
  status?: Transaction["status"];
  source?: EntityLink;
  transferId?: string;
};

/** Collects transactions from every module; refs are assigned in date order at the end. */
export function createLedger() {
  const txs: Transaction[] = [];
  return {
    txs,
    add(t: TxInput): string {
      const id = `tx-${txs.length + 1}`;
      const { time, reference, status, ...rest } = t;
      txs.push({ id, ref: "TX-2026-000000", createdAt: at(t.date, time), reference: reference ?? id.toUpperCase(), status: status ?? "cleared", ...rest });
      return id;
    },
    finish(): Transaction[] {
      txs.sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
      txs.forEach((t, i) => (t.ref = `TX-${t.date.slice(0, 4)}-${String(i + 1).padStart(6, "0")}`));
      return txs;
    },
  };
}
export type Ledger = ReturnType<typeof createLedger>;
