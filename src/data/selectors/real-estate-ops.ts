import type {
  Deal,
  DealStage,
  Landlord,
  Lease,
  MaintenanceTicket,
  Payout,
  Property,
} from "../../domain/index.ts";
import { commission } from "../../domain/rules.ts";
import {
  addDays,
  addMonths,
  daysBetween,
  lastPeriods,
  periodEnd,
  periodOf,
  today,
} from "../clock.ts";
import type { DB } from "../schema.ts";
import { isActiveLease, rentInvoiceBalance } from "./real-estate.ts";
import { commissionBpsFor, leaseArrears } from "./real-estate-views.ts";

/** Statements start with the demo ledger (decisions: 1 Jul 2026); nothing carries from before. */
export const LEDGER_START = "2026-07";
export const prevPeriod = (p: string) => periodOf(addMonths(`${p}-01`, -1));

type StatementDb = Pick<
  DB,
  | "landlords"
  | "properties"
  | "units"
  | "leases"
  | "rentInvoices"
  | "rentPayments"
  | "maintenance"
  | "payouts"
>;

export type StatementProperty = {
  property: Property;
  collected: number;
  payments: number;
  rateBps: number;
};
export type Statement = {
  landlord: Landlord;
  period: string;
  collected: number;
  byProperty: StatementProperty[];
  commission: number;
  /** Repairs closed in the period and charged to the landlord. */
  expenses: MaintenanceTicket[];
  expensesTotal: number;
  /** Owed from earlier periods (negative = the landlord owes PEC). */
  carried: number;
  owed: number;
  payouts: Payout[];
  /** Net of every payout raised for the period (any status). */
  raised: number;
  remaining: number;
  dueDate: string;
};

/**
 * Landlord statement for a month (cash basis): rent collected (deposits excluded) − commission
 * per rate − repairs charged to the landlord ± carry-over = owed; payouts already raised reduce it.
 */
export function landlordStatement(
  db: StatementDb,
  landlordId: string,
  period: string,
  asOf = today(),
): Statement {
  const landlord = db.landlords.find((l) => l.id === landlordId)!;
  const props = db.properties.filter((p) => p.landlordId === landlordId);
  const propIds = new Set(props.map((p) => p.id));
  const unitProp = new Map(
    db.units
      .filter((u) => propIds.has(u.propertyId))
      .map((u) => [u.id, u.propertyId]),
  );
  const leaseProp = new Map(
    db.leases
      .filter((l) => unitProp.has(l.unitId))
      .map((l) => [l.id, unitProp.get(l.unitId)!]),
  );
  const deposit = new Set(
    db.rentInvoices.filter((i) => i.kind === "deposit").map((i) => i.id),
  );
  const sums = new Map<string, { collected: number; refs: Set<string> }>();
  for (const p of db.rentPayments) {
    const pid = leaseProp.get(p.leaseId);
    if (
      !pid ||
      deposit.has(p.rentInvoiceId) ||
      p.paidAt.slice(0, 10) > asOf ||
      periodOf(p.paidAt.slice(0, 10)) !== period
    )
      continue;
    const s = sums.get(pid) ?? { collected: 0, refs: new Set() };
    s.collected += p.amount;
    s.refs.add(p.ref);
    sums.set(pid, s);
  }
  const byProperty = props
    .map((property) => ({
      property,
      collected: sums.get(property.id)?.collected ?? 0,
      payments: sums.get(property.id)?.refs.size ?? 0,
      rateBps: commissionBpsFor(property, landlord),
    }))
    .filter((r) => r.collected > 0 || r.property.status === "active")
    .sort((a, b) => b.collected - a.collected);
  // Commission per rate (not per property) so rounding matches the payout rule.
  const byRate = new Map<number, number>();
  for (const r of byProperty)
    byRate.set(r.rateBps, (byRate.get(r.rateBps) ?? 0) + r.collected);
  const fee = [...byRate].reduce((s, [bps, b]) => s + commission(b, bps), 0);
  const collected = byProperty.reduce((s, r) => s + r.collected, 0);
  const expenses = db.maintenance.filter(
    (m) =>
      propIds.has(m.propertyId) &&
      m.status === "done" &&
      m.cost &&
      (m.chargeTo ?? "landlord") === "landlord" &&
      m.resolvedAt &&
      periodOf(m.resolvedAt.slice(0, 10)) === period,
  );
  const expensesTotal = expenses.reduce((s, m) => s + m.cost!, 0);
  const carried =
    period <= LEDGER_START
      ? 0
      : landlordStatement(db, landlordId, prevPeriod(period), asOf).remaining;
  const owed = collected - fee - expensesTotal + carried;
  const payouts = db.payouts.filter(
    // rejected payouts never left the account, so the amount is still owed
    (p) =>
      p.landlordId === landlordId &&
      p.period === period &&
      p.status !== "rejected",
  );
  const raised = payouts.reduce((s, p) => s + p.net, 0);
  return {
    landlord,
    period,
    collected,
    byProperty,
    commission: fee,
    expenses,
    expensesTotal,
    carried,
    owed,
    payouts,
    raised,
    remaining: owed - raised,
    dueDate: addDays(periodEnd(period), landlord.paymentDay),
  };
}

export type PayoutState =
  "ready" | "awaiting" | "approved" | "paid" | "nothing" | "negative";
/** What the "Ready to pay" card shows for a statement. */
export function payoutState(s: Statement): {
  state: PayoutState;
  payout?: Payout;
} {
  const open = s.payouts.find((p) => p.status !== "paid");
  if (open)
    return {
      state: open.status === "approved" ? "approved" : "awaiting",
      payout: open,
    };
  if (s.remaining > 0) return { state: "ready" };
  if (s.remaining < 0) return { state: "negative" };
  const paid = s.payouts.at(-1);
  return paid ? { state: "paid", payout: paid } : { state: "nothing" };
}

// ───────────── Commissions (S16) ─────────────

export type CommissionRow = {
  id: string;
  ref: string;
  source: "rent" | "sale";
  period: string;
  party: string;
  landlordSlug?: string;
  basis: number;
  rateBps: number;
  amount: number;
  status: "received" | "outstanding";
  /** Rent commission is kept from the payout; a sale fee is paid in directly. */
  settledVia: "payout" | "direct";
  receivedOn?: string;
  sourceRef?: string;
  sourceHref?: string;
  commissionId?: string;
  pendingAdjustment?: { amount: number; reason: string };
  byProperty?: {
    name: string;
    basis: number;
    amount: number;
    payments: number;
  }[];
};

/** Every commission in the given months: rent per landlord per month (derived) and sale fees. */
export function commissionLedger(
  db: StatementDb & Pick<DB, "commissions" | "deals">,
  periods: string[],
  asOf = today(),
): CommissionRow[] {
  const rows: CommissionRow[] = [];
  const want = new Set(periods);
  for (const period of periods) {
    if (period < LEDGER_START) continue;
    db.landlords.forEach((l, i) => {
      const s = landlordStatement(db, l.id, period, asOf);
      if (!s.collected) return;
      const paid = s.payouts.find((p) => p.status === "paid");
      rows.push({
        id: `rent-${l.id}-${period}`,
        ref: `COM-${period.replace("-", "")}-${String(i + 1).padStart(2, "0")}`,
        source: "rent",
        period,
        party: l.name,
        landlordSlug: l.slug,
        basis: s.collected,
        rateBps: s.collected
          ? Math.round((s.commission / s.collected) * 10_000)
          : l.commissionBps,
        amount: s.commission,
        status: paid ? "received" : "outstanding",
        settledVia: "payout",
        ...(paid && {
          receivedOn: paid.paidAt?.slice(0, 10),
          sourceRef: paid.ref,
        }),
        sourceHref: `/real-estate/landlords/${l.slug}?period=${period}`,
        byProperty: s.byProperty
          .filter((p) => p.collected)
          .map((p) => ({
            name: p.property.name,
            basis: p.collected,
            amount: commission(p.collected, p.rateBps),
            payments: p.payments,
          })),
      });
    });
  }
  for (const c of db.commissions) {
    if (c.source !== "sale" || !want.has(c.period)) continue;
    const deal = db.deals.find((d) => d.id === c.sourceId);
    const landlord = db.landlords.find((l) => l.id === c.landlordId);
    rows.push({
      id: c.id,
      ref: c.ref,
      source: "sale",
      period: c.period,
      party: deal
        ? `${deal.title} · ${deal.seller}`
        : (landlord?.name ?? "Sale"),
      landlordSlug: landlord?.slug,
      basis: c.basis,
      rateBps: c.rateBps,
      amount: c.amount,
      status: c.status === "paid" ? "received" : "outstanding",
      settledVia: "direct",
      receivedOn: c.receivedAt,
      sourceRef: deal?.ref,
      sourceHref: deal && `/real-estate/sales/${deal.ref}`,
      commissionId: c.id,
      pendingAdjustment: c.pendingAdjustment,
    });
  }
  return rows.sort(
    (a, b) => b.period.localeCompare(a.period) || b.amount - a.amount,
  );
}

/** Commission per month split rent / sale, for the chart. */
export function commissionSeries(
  db: Parameters<typeof commissionLedger>[0],
  months: number,
  endPeriod = periodOf(today()),
) {
  const periods = lastPeriods(months, `${endPeriod}-01`);
  const rows = commissionLedger(db, periods);
  return periods.map((p) => ({
    period: p,
    rent: rows
      .filter((r) => r.period === p && r.source === "rent")
      .reduce((s, r) => s + r.amount, 0),
    sale: rows
      .filter((r) => r.period === p && r.source === "sale")
      .reduce((s, r) => s + r.amount, 0),
  }));
}

// ───────────── Tenants & leases (S14) ─────────────

export type TenancyStatus =
  | "overdue"
  | "partial"
  | "upcoming"
  | "notice"
  | "ending"
  | "renewed"
  | "active"
  | "ended";
/** One lease's standing today; arrears win over the calendar. */
export function tenancyStatus(
  db: Pick<DB, "leases" | "rentInvoices" | "rentPayments">,
  lease: Lease,
  asOf = today(),
): { status: TenancyStatus; owed: number; overdue: number; daysLate: number } {
  const a = leaseArrears(db, lease.id, asOf);
  const base = { owed: a.owedNow, overdue: a.overdue, daysLate: a.daysLate };
  const running = lease.status === "active" && lease.end >= asOf;
  if (a.overdue > 0 && running)
    return { status: a.partial ? "partial" : "overdue", ...base };
  if (!running) return { status: "ended", ...base };
  if (lease.start > asOf) return { status: "upcoming", ...base };
  if (lease.notice) return { status: "notice", ...base };
  if (db.leases.some((l) => l.renewalOf === lease.id && l.status === "active"))
    return { status: "renewed", ...base };
  if (daysBetween(asOf, lease.end) <= 60) return { status: "ending", ...base };
  return { status: "active", ...base };
}

/** Deposit paid in on a lease (held as a liability until refunded). */
export function depositHeld(
  db: Pick<DB, "leases" | "rentInvoices" | "rentPayments">,
  leaseId: string,
  asOf = today(),
): number {
  const invs = db.rentInvoices.filter(
    (i) => i.leaseId === leaseId && i.kind === "deposit",
  );
  if (!invs.length) {
    const l = db.leases.find((x) => x.id === leaseId);
    // A renewal keeps the original deposit; seeded leases have none on file (collected at signing).
    return !l
      ? 0
      : l.renewalOf
        ? depositHeld(db, l.renewalOf, asOf)
        : l.deposit;
  }
  return invs.reduce((s, i) => s + rentInvoiceBalance(i, db, asOf).paid, 0);
}

/** Deposit back to the tenant at move-out: deposit held minus anything still owed. */
export function depositRefund(
  db: Pick<DB, "leases" | "rentInvoices" | "rentPayments">,
  lease: Lease,
  asOf = today(),
) {
  const held = depositHeld(db, lease.id, asOf);
  const owed = leaseArrears(db, lease.id, asOf).overdue;
  return { held, owed, refund: Math.max(0, held - owed) };
}

// ───────────── Maintenance (S17) ─────────────

export const MAINTENANCE_LIMIT = 500_000;
export type TicketColumn = "open" | "assigned" | "in-progress" | "done";
/** SLA: urgent 1 day, high 3, medium 7, low 14. */
export const SLA_DAYS: Record<MaintenanceTicket["priority"], number> = {
  urgent: 1,
  high: 3,
  medium: 7,
  low: 14,
};

export function ticketSla(
  t: MaintenanceTicket,
  asOf = today(),
): { late: number; dueToday: boolean } | undefined {
  if (t.status === "done" || t.status === "cancelled") return undefined;
  const due =
    t.dueAt ?? addDays(t.reportedAt.slice(0, 10), SLA_DAYS[t.priority]);
  const d = daysBetween(due, asOf);
  return { late: Math.max(0, d), dueToday: d === 0 };
}

export function maintenanceKpis(
  db: Pick<DB, "maintenance" | "budgets">,
  asOf = today(),
) {
  const open = db.maintenance.filter(
    (m) => m.status !== "done" && m.status !== "cancelled",
  );
  const fixDays = (from: string, to: string) => {
    const done = db.maintenance.filter(
      (m) =>
        m.status === "done" &&
        m.resolvedAt &&
        m.resolvedAt.slice(0, 10) > from &&
        m.resolvedAt.slice(0, 10) <= to,
    );
    return done.length
      ? done.reduce(
          (s, m) =>
            s +
            Math.max(
              0,
              daysBetween(
                m.reportedAt.slice(0, 10),
                m.resolvedAt!.slice(0, 10),
              ),
            ),
          0,
        ) / done.length
      : undefined;
  };
  const period = periodOf(asOf);
  const spent = db.maintenance
    .filter(
      (m) =>
        m.status === "done" &&
        m.cost &&
        m.resolvedAt &&
        periodOf(m.resolvedAt.slice(0, 10)) === period,
    )
    .reduce((s, m) => s + m.cost!, 0);
  const year = Number(asOf.slice(0, 4));
  const annual = db.budgets
    .filter((b) => b.departmentId === "real-estate" && b.fiscalYear === year)
    .flatMap((b) => b.lines)
    .filter((l) => l.ledgerCode === "5200")
    .reduce((s, l) => s + l.amount, 0);
  return {
    open: open.length,
    urgent: open.filter((m) => m.priority === "urgent").length,
    late: open.filter((m) => (ticketSla(m, asOf)?.late ?? 0) > 0).length,
    avgDays: fixDays(addDays(asOf, -90), asOf),
    avgDaysPrev: fixDays(addDays(asOf, -180), addDays(asOf, -90)),
    spent,
    budget: Math.round(annual / 12),
  };
}

// ───────────── Sales pipeline (S18) ─────────────

export const DEAL_FLOW: DealStage[] = [
  "listed",
  "offer",
  "under-contract",
  "completed",
];
export type DealMoveInput = {
  buyer?: string;
  offerAmount?: number;
  offerExpires?: string;
  agreedPrice?: number;
  agreementDocument?: string;
  titleTransferOn?: string;
  reason?: string;
};

/** Why a deal can't move to a stage with the given details, or undefined if it can. */
export function dealMoveError(
  d: Deal,
  to: DealStage,
  input: DealMoveInput = {},
  asOf = today(),
): string | undefined {
  if (d.stage === to) return "The deal is already in this stage.";
  if (d.stage === "completed") return "A completed sale can't be moved.";
  if (to === "withdrawn")
    return input.reason?.trim()
      ? undefined
      : "Add a reason for withdrawing the listing.";
  if (d.stage === "withdrawn")
    return to === "listed" ? undefined : "Relist the property first.";
  const from = DEAL_FLOW.indexOf(d.stage);
  const target = DEAL_FLOW.indexOf(to);
  if (target < from)
    return to === "listed" && d.stage === "offer"
      ? undefined
      : "Deals can only go back from Offer to Listed (offer declined).";
  if (target > from + 1)
    return `Move to ${STAGE_NAME[DEAL_FLOW[from + 1]!]} first.`;
  if (to === "offer") {
    if (!(input.buyer ?? d.buyer)?.trim()) return "Choose the buyer.";
    if (!input.offerAmount || input.offerAmount <= 0)
      return "Offer can't be 0.";
    if (!input.offerExpires || input.offerExpires <= asOf)
      return "Offer expiry must be in the future.";
  }
  if (to === "under-contract") {
    if (!input.agreedPrice || input.agreedPrice <= 0)
      return "Enter the agreed price.";
    if (!(input.agreementDocument ?? d.agreementDocument))
      return "Upload the signed sale agreement to move to Under contract.";
  }
  if (to === "completed") {
    const owed = (d.agreedPrice ?? d.price) - d.paid;
    if (owed > 0)
      return `Buyer still owes ${owed.toLocaleString("en-US")} RWF.`;
    if (!input.titleTransferOn) return "Enter the title transfer date.";
    if (input.titleTransferOn > asOf)
      return "Title transfer date can't be in the future.";
  }
  return undefined;
}

export const STAGE_NAME: Record<DealStage, string> = {
  listed: "Listed",
  offer: "Offer",
  "under-contract": "Under contract",
  completed: "Completed",
  withdrawn: "Withdrawn",
};
export const dealValue = (d: Deal) =>
  d.agreedPrice ?? d.offer?.amount ?? d.price;
export const dealCommission = (d: Deal) =>
  commission(dealValue(d), d.commissionBps);

export function pipelineKpis(db: Pick<DB, "deals">, asOf = today()) {
  const active = db.deals.filter(
    (d) =>
      d.stage === "listed" ||
      d.stage === "offer" ||
      d.stage === "under-contract",
  );
  const done = db.deals.filter((d) => d.stage === "completed" && d.closedAt);
  const year = asOf.slice(0, 4);
  const daysToClose = (list: Deal[]) =>
    list.length
      ? list.reduce(
          (s, d) => s + daysBetween(d.createdAt.slice(0, 10), d.closedAt!),
          0,
        ) / list.length
      : undefined;
  return {
    active: active.length,
    pipeline: active.reduce((s, d) => s + dealValue(d), 0),
    expectedCommission: active.reduce((s, d) => s + dealCommission(d), 0),
    receivedFromBuyers: active.reduce((s, d) => s + d.paid, 0),
    contractValue: active
      .filter((d) => d.stage === "under-contract")
      .reduce((s, d) => s + (d.agreedPrice ?? d.price), 0),
    completedThisYear: done.filter((d) => d.closedAt!.startsWith(year)),
    avgDaysToClose: daysToClose(done),
  };
}

/** Running leases on a landlord's properties, for the landlords list. */
export function landlordSummary(
  db: StatementDb,
  landlord: Landlord,
  asOf = today(),
) {
  const props = db.properties.filter(
    (p) => p.landlordId === landlord.id && p.status === "active",
  );
  const ids = new Set(props.map((p) => p.id));
  const units = db.units.filter((u) => ids.has(u.propertyId));
  const occupied = units.filter((u) =>
    db.leases.some((l) => l.unitId === u.id && isActiveLease(l, asOf)),
  ).length;
  const period = periodOf(asOf);
  const current = landlordStatement(db, landlord.id, period, asOf);
  const last = landlordStatement(db, landlord.id, prevPeriod(period), asOf);
  return {
    properties: props,
    units: units.length,
    occupied,
    current,
    last,
    state: payoutState(last),
  };
}
