import type { OperatingDepartment } from "../../domain/index.ts";
import { addDays, kigaliDate, today } from "../clock.ts";
import type { DB } from "../schema.ts";
import { contractState, taxReturnAmount } from "./compliance.ts";
import { productStock } from "./ecommerce.ts";
import {
  cashPosition,
  invoiceState,
  monthlySeries,
  profitAndLoss,
  receivables,
} from "./finance.ts";
import { requisitionTotal } from "./operations.ts";
import { arrearsAging, occupancy } from "./real-estate.ts";

export type Span = { from: string; to: string };
const within = (d: string, s: Span) => d >= s.from && d <= s.to;
const change = (now: number, before: number) =>
  before ? (now - before) / Math.abs(before) : undefined;

/** S07 KPI row: revenue, expenses, net profit (with margin), cash by account kind, money owed to us. */
export function companyKpis(db: DB, cur: Span, prev: Span) {
  const p = profitAndLoss(db, cur.from, cur.to);
  const q = profitAndLoss(db, prev.from, prev.to);
  const cash = cashPosition(db, cur.to < today() ? cur.to : today());
  const byKind = { bank: 0, momo: 0, cash: 0 };
  for (const r of cash.rows) byKind[r.account.kind] += r.balance;
  const arrears = arrearsAging(db);
  const invoices = receivables(db);
  const overdueInvoices = db.invoices.filter(
    (i) => invoiceState(i) === "overdue",
  ).length;
  return {
    revenue: p.income,
    expenses: p.expenses,
    net: p.net,
    margin: p.margin,
    deltas: {
      revenue: change(p.income, q.income),
      expenses: change(p.expenses, q.expenses),
      net: change(p.net, q.net),
    },
    cash: {
      total: cash.total,
      byKind,
      accounts: cash.rows.length,
      rows: cash.rows,
    },
    owed: {
      total: arrears.total + invoices.total,
      tenants: arrears.total,
      customers: invoices.total,
      overdue: arrears.rows.length + overdueInvoices,
    },
  };
}

/** Revenue / expenses / profit per month for the chart, `n` months ending at `anchor` ("2026-12"). */
export function companySeries(db: DB, anchor: string, n: number) {
  const [y, m] = anchor.split("-").map(Number) as [number, number];
  const periods = Array.from({ length: n }, (_, i) => {
    const t = y * 12 + (m - 1) - (n - 1 - i);
    return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
  });
  return monthlySeries(db, periods).map((r) => ({ ...r, profit: r.net }));
}

export type UnitResult = {
  department: OperatingDepartment;
  revenue: number;
  expenses: number;
  profit: number;
  margin: number;
  marginDelta?: number;
  footnote: { text: string; alert?: { text: string; href: string } };
};

/** One card per business unit (S07 row 3): P&L for the period, margin vs the previous period, and its own footnote. */
export function unitResults(db: DB, cur: Span, prev: Span): UnitResult[] {
  const depts: OperatingDepartment[] = ["real-estate", "events", "ecommerce"];
  return depts.map((d) => {
    const p = profitAndLoss(db, cur.from, cur.to, d);
    const q = profitAndLoss(db, prev.from, prev.to, d);
    let footnote: UnitResult["footnote"];
    if (d === "real-estate") {
      const late = arrearsAging(db).rows.length;
      footnote = {
        text: `Occupancy ${Math.round(occupancy(db).rate * 100)}%`,
        alert: late
          ? {
              text: `${late} tenants overdue`,
              href: "/real-estate/rent?status=overdue",
            }
          : undefined,
      };
    } else if (d === "events") {
      const evs = db.events.filter((e) => within(kigaliDate(e.startsAt), cur));
      const sold = db.ticketSales
        .filter((s) => s.status === "paid" && within(kigaliDate(s.soldAt), cur))
        .reduce((n, s) => n + s.qty, 0);
      footnote = {
        text: `${evs.length} event${evs.length === 1 ? "" : "s"} · ${sold.toLocaleString("en-US")} tickets sold`,
      };
    } else {
      const orders = db.orders.filter((o) =>
        within(kigaliDate(o.placedAt), cur),
      ).length;
      const low = productStock(db).filter((s) => s.state !== "in-stock").length;
      footnote = {
        text: `${orders} orders`,
        alert: low
          ? {
              text: `${low} products low on stock`,
              href: "/ecommerce/inventory?stock=low",
            }
          : undefined,
      };
    }
    return {
      department: d,
      revenue: p.income,
      expenses: p.expenses,
      profit: p.net,
      margin: p.margin,
      marginDelta: q.income ? p.margin - q.margin : undefined,
      footnote,
    };
  });
}

export type ReqGroup = {
  id: "pending" | "approved" | "paid" | "rejected";
  label: string;
  count: number;
  amount: number;
};
/** Requisitions submitted in the period, by outcome (S07 "Requisitions this month"). */
export function requisitionGroups(db: DB, cur: Span): ReqGroup[] {
  const groups: ReqGroup[] = [
    { id: "pending", label: "Pending", count: 0, amount: 0 },
    { id: "approved", label: "Approved", count: 0, amount: 0 },
    { id: "paid", label: "Paid", count: 0, amount: 0 },
    { id: "rejected", label: "Rejected", count: 0, amount: 0 },
  ];
  const of = {
    "pending-approval": 0,
    "changes-requested": 0,
    approved: 1,
    paid: 2,
    "receipts-submitted": 2,
    reconciled: 2,
    rejected: 3,
  } as Record<string, number | undefined>;
  for (const r of db.requisitions) {
    const i = of[r.status];
    if (
      i === undefined ||
      !r.submittedAt ||
      !within(kigaliDate(r.submittedAt), cur)
    )
      continue;
    groups[i]!.count++;
    groups[i]!.amount += requisitionTotal(r);
  }
  return groups;
}

/** Open tax returns due in the next 60 days, with their (estimated) amount. */
export function taxDeadlines(db: DB, asOf = today()) {
  return db.taxReturns
    .filter((t) => t.status !== "paid" && t.dueDate <= addDays(asOf, 60))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map((t) => ({
      taxReturn: t,
      amount: t.filedAmount ?? taxReturnAmount(db, t),
      estimate: t.status === "draft",
    }));
}

export type CompanyAlert = {
  id: string;
  tone: "danger" | "warning" | "info";
  title: string;
  href: string;
};
/** Cross-business risks: expiring contracts, rent arrears, low stock, unfinished reconciliation and close. */
export function companyAlerts(db: DB, asOf = today()): CompanyAlert[] {
  const out: CompanyAlert[] = [];
  const expiring = db.contracts.filter(
    (c) =>
      contractState(c, asOf) === "expiring" &&
      c.end &&
      c.end <= addDays(asOf, 30),
  ).length;
  if (expiring)
    out.push({
      id: "contracts",
      tone: "warning",
      title: `${expiring} contract${expiring === 1 ? "" : "s"} expire within 30 days`,
      href: "/contracts?status=expiring",
    });
  const arrears = arrearsAging(db, asOf);
  if (arrears.rows.length)
    out.push({
      id: "arrears",
      tone: "danger",
      title: `${arrears.rows.length} tenants overdue on rent · ${(arrears.total / 1e6).toFixed(1)}M RWF`,
      href: "/real-estate/rent?status=overdue",
    });
  const low = productStock(db).filter((s) => s.state !== "in-stock").length;
  if (low)
    out.push({
      id: "stock",
      tone: "warning",
      title: `${low} products below minimum stock`,
      href: "/ecommerce/inventory?stock=low",
    });
  const [y, m] = asOf.split("-").map(Number) as [number, number];
  const prevPeriod =
    m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
  const open = db.reconciliations.filter(
    (r) => r.period === prevPeriod && r.status !== "reconciled",
  ).length;
  if (open)
    out.push({
      id: "recon",
      tone: "info",
      title: `Bank reconciliation for ${prevPeriod} not finished (${open} account${open === 1 ? "" : "s"})`,
      href: "/finance/reconciliation",
    });
  const close = db.monthCloses.find((c) => c.period === prevPeriod);
  if (close && close.status !== "locked")
    out.push({
      id: "close",
      tone: "info",
      title: `Month-end close for ${prevPeriod} isn't locked`,
      href: `/finance/close/${prevPeriod}`,
    });
  return out;
}

const TAX_NAME: Record<string, string> = { vat: "VAT", paye: "PAYE", rssb: "RSSB", wht: "Withholding tax", cit: "Corporate income tax", "cit-prepayment": "CIT prepayment" };
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "VAT – December", "CIT prepayment – Q4 2026", "Corporate income tax – 2026". */
export function taxLabel(t: { type: string; period: string }): string {
  const p = /^\d{4}-\d{2}$/.test(t.period) ? MONTH[Number(t.period.slice(5)) - 1] : t.period.replace(/^(\d{4})-(Q\d)$/, "$2 $1");
  return `${TAX_NAME[t.type] ?? t.type.toUpperCase()} – ${p}`;
}
/** Where a tax return lives: VAT has its own worksheet, the rest are designed next. */
export const taxHref = (t: { type: string; period: string }) => (t.type === "vat" ? `/taxes/vat/${t.period}` : "/taxes");
