import type {
  Landlord,
  Lease,
  MaintenanceTicket,
  Property,
  RentInvoice,
  RentPayment,
  Tenant,
  Unit,
} from "../../domain/index.ts";
import { commission } from "../../domain/rules.ts";
import { addDays, lastPeriods, periodEnd, periodOf, today } from "../clock.ts";
import type { DB } from "../schema.ts";
import {
  isActiveLease,
  occupancy,
  rentInvoiceBalance,
  unitStatus,
  type UnitStatus,
} from "./real-estate.ts";

type RE = Pick<
  DB,
  | "properties"
  | "units"
  | "leases"
  | "tenants"
  | "landlords"
  | "rentInvoices"
  | "rentPayments"
  | "maintenance"
>;

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
/** "2026-12" → "December 2026". */
export const monthName = (period: string) =>
  `${MONTHS[Number(period.slice(5, 7)) - 1]} ${period.slice(0, 4)}`;
export const shortMonth = (period: string) =>
  `${MONTHS[Number(period.slice(5, 7)) - 1]!.slice(0, 3)} ${period.slice(0, 4)}`;

export const PROPERTY_TYPE_LABEL: Record<Property["type"], string> = {
  apartments: "Apartments",
  houses: "Houses",
  offices: "Offices",
  commercial: "Commercial",
  mixed: "Mixed use",
};
export const UNIT_TYPE_LABEL: Record<Unit["type"], string> = {
  studio: "Studio",
  "1-bed": "1 bedroom",
  "2-bed": "2 bedrooms",
  "3-bed": "3 bedrooms",
  house: "House",
  office: "Office",
  shop: "Shop",
};

/** Commission rate for a property: its own agreement, else the landlord's default. */
export const commissionBpsFor = (
  p: Pick<Property, "commissionBps">,
  l: Pick<Landlord, "commissionBps"> | undefined,
) => p.commissionBps ?? l?.commissionBps ?? 0;

export function invoiceLabel(
  inv: Pick<RentInvoice, "kind" | "period">,
): string {
  if (inv.kind === "deposit") return "Security deposit";
  if (inv.kind === "late-fee") return `Late fee · ${monthName(inv.period)}`;
  return `${monthName(inv.period)} rent`;
}

export type OpenItem = {
  id: string;
  label: string;
  dueDate: string;
  balance: number;
  period: string;
  kind: RentInvoice["kind"];
  amount: number;
  paid: number;
  daysLate: number;
};

/**
 * What a tenant can pay now: every unpaid charge due up to the end of this month. A lease that
 * hasn't started yet also shows its deposit and first period (collected at move-in).
 */
export function leaseOpenItems(
  db: Pick<DB, "leases" | "rentInvoices" | "rentPayments">,
  leaseId: string,
  asOf = today(),
): OpenItem[] {
  const lease = db.leases.find((l) => l.id === leaseId);
  if (!lease) return [];
  const monthEnd = periodEnd(periodOf(asOf));
  const upcoming = lease.start > asOf;
  return db.rentInvoices
    .filter(
      (i) =>
        i.leaseId === leaseId &&
        (i.dueDate <= monthEnd ||
          (upcoming &&
            (i.kind === "deposit" || i.period === periodOf(lease.start)))),
    )
    .map((i) => {
      const b = rentInvoiceBalance(i, db, asOf);
      return {
        id: i.id,
        label: invoiceLabel(i),
        dueDate: i.dueDate,
        balance: b.outstanding,
        period: i.period,
        kind: i.kind,
        amount: i.amount,
        paid: b.paid,
        daysLate: i.dueDate < asOf ? b.daysLate : 0,
      };
    })
    .filter((i) => i.balance > 0)
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) || (a.kind === "deposit" ? -1 : 1),
    );
}

/** Balance now owed (past due) and the age of the oldest unpaid charge. */
export function leaseArrears(
  db: Pick<DB, "leases" | "rentInvoices" | "rentPayments">,
  leaseId: string,
  asOf = today(),
) {
  const items = leaseOpenItems(db, leaseId, asOf);
  const late = items.filter((i) => i.dueDate < asOf);
  return {
    owedNow: items.reduce((s, i) => s + i.balance, 0),
    overdue: late.reduce((s, i) => s + i.balance, 0),
    daysLate: late.reduce((m, i) => Math.max(m, i.daysLate), 0),
    partial: late.some((i) => i.paid > 0),
    items,
  };
}

/** The running lease on a unit, else the next signed one. */
export function currentLease(
  db: Pick<DB, "leases">,
  unitId: string,
  asOf = today(),
): Lease | undefined {
  const ls = db.leases.filter(
    (l) => l.unitId === unitId && l.status === "active",
  );
  return (
    ls.find((l) => isActiveLease(l, asOf)) ??
    ls
      .filter((l) => l.start > asOf)
      .sort((a, b) => a.start.localeCompare(b.start))[0]
  );
}

export type UnitRow = {
  unit: Unit;
  status: UnitStatus;
  lease?: Lease;
  tenant?: Tenant;
  overdue: number;
  daysLate: number;
  ticket?: MaintenanceTicket;
};

const OPEN_TICKET = new Set<MaintenanceTicket["status"]>([
  "open",
  "assigned",
  "in-progress",
]);

/** One row per unit with its tenancy and the flags shown on the unit map. */
export function unitRows(
  db: RE,
  propertyId: string,
  asOf = today(),
): UnitRow[] {
  return db.units
    .filter((u) => u.propertyId === propertyId)
    .map((unit) => {
      const lease = currentLease(db, unit.id, asOf);
      const a = lease ? leaseArrears(db, lease.id, asOf) : undefined;
      return {
        unit,
        status: unitStatus(unit, db.leases, asOf),
        lease,
        tenant: lease && db.tenants.find((t) => t.id === lease.tenantId),
        overdue: a?.overdue ?? 0,
        daysLate: a?.daysLate ?? 0,
        ticket: db.maintenance.find(
          (m) => m.unitId === unit.id && OPEN_TICKET.has(m.status),
        ),
      };
    })
    .sort(
      (a, b) =>
        b.unit.floor - a.unit.floor ||
        a.unit.label.localeCompare(b.unit.label, "en", { numeric: true }),
    );
}

const propertyLeases = (
  db: Pick<DB, "units" | "leases">,
  propertyId: string,
) => {
  const units = new Set(
    db.units.filter((u) => u.propertyId === propertyId).map((u) => u.id),
  );
  return db.leases.filter((l) => units.has(l.unitId));
};

/** This month's money for one property (invoice basis): due, collected, outstanding, expenses, commission, landlord payout. */
export function propertyMonth(
  db: RE,
  propertyId: string,
  period: string,
  asOf = today(),
) {
  const property = db.properties.find((p) => p.id === propertyId)!;
  const bps = commissionBpsFor(
    property,
    db.landlords.find((l) => l.id === property.landlordId),
  );
  const leaseIds = new Set(propertyLeases(db, propertyId).map((l) => l.id));
  const invs = db.rentInvoices.filter(
    (i) => leaseIds.has(i.leaseId) && i.period === period && i.kind === "rent",
  );
  const due = invs.reduce((s, i) => s + i.amount, 0);
  const collected = invs.reduce(
    (s, i) => s + rentInvoiceBalance(i, db, asOf).paid,
    0,
  );
  const expenses = db.maintenance
    .filter(
      (m) =>
        m.propertyId === propertyId &&
        m.cost &&
        m.resolvedAt &&
        periodOf(m.resolvedAt.slice(0, 10)) === period,
    )
    .reduce((s, m) => s + m.cost!, 0);
  const fee = commission(collected, bps);
  return {
    period,
    due,
    collected,
    outstanding: due - collected,
    expenses,
    commission: fee,
    bps,
    payout: collected - fee - expenses,
  };
}

/** Everything a property card or header shows. */
export function propertyStats(db: RE, propertyId: string, asOf = today()) {
  const rows = unitRows(db, propertyId, asOf);
  const occ = occupancy(
    {
      ...db,
      properties: db.properties.map((p) =>
        p.id === propertyId ? { ...p, status: "active" as const } : p,
      ),
    },
    propertyId,
    asOf,
  );
  const running = rows.filter((r) => r.status === "occupied" && r.lease);
  const soon = addDays(asOf, 60);
  return {
    occupancy: occ,
    rentRoll: running.reduce((s, r) => s + r.lease!.rent, 0),
    listedRent: rows.reduce((s, r) => s + r.unit.rent, 0),
    month: propertyMonth(db, propertyId, periodOf(asOf), asOf),
    overdueTenants: rows.filter((r) => r.overdue > 0).length,
    overdueAmount: rows.reduce((s, r) => s + r.overdue, 0),
    openTickets: db.maintenance.filter(
      (m) => m.propertyId === propertyId && OPEN_TICKET.has(m.status),
    ).length,
    endingSoon: running.filter((r) => r.lease!.end <= soon).length,
    floors: new Set(rows.map((r) => r.unit.floor)).size,
  };
}

/** Occupancy per property type across active properties. */
export function occupancyByType(
  db: Pick<DB, "properties" | "units" | "leases">,
  asOf = today(),
) {
  const types = [
    ...new Set(
      db.properties.filter((p) => p.status === "active").map((p) => p.type),
    ),
  ];
  return types
    .map((type) => {
      const ids = new Set(
        db.properties
          .filter((p) => p.type === type && p.status === "active")
          .map((p) => p.id),
      );
      const units = db.units.filter((u) => ids.has(u.propertyId));
      const occupied = units.filter(
        (u) => unitStatus(u, db.leases, asOf) === "occupied",
      ).length;
      return {
        type,
        label: PROPERTY_TYPE_LABEL[type],
        occupied,
        total: units.length,
        rate: units.length ? occupied / units.length : 0,
      };
    })
    .filter((t) => t.total > 0)
    .sort((a, b) => b.total - a.total);
}

/** Rent due vs collected per month (invoice basis); overdue = due − collected for past-due months. */
export function rentSeries(
  db: Pick<DB, "rentInvoices" | "rentPayments">,
  endPeriod: string,
  months: number,
  asOf = today(),
) {
  return lastPeriods(months, `${endPeriod}-01`).map((period) => {
    let due = 0;
    let collected = 0;
    let overdue = 0;
    for (const i of db.rentInvoices) {
      if (i.period !== period || i.kind !== "rent") continue;
      const b = rentInvoiceBalance(i, db, asOf);
      due += i.amount;
      collected += b.paid;
      if (i.dueDate < asOf) overdue += b.outstanding;
    }
    return { period, label: shortMonth(period), due, collected, overdue };
  });
}

export type AgingBucket = "1-15" | "16-30" | "30+";
export const agingBucket = (days: number): AgingBucket =>
  days > 30 ? "30+" : days > 15 ? "16-30" : "1-15";

export type ArrearsRow = {
  leaseId: string;
  leaseRef: string;
  tenant: Tenant;
  unit: Unit;
  property: Property;
  rent: number;
  balance: number;
  partial: boolean;
  daysLate: number;
  bucket: AgingBucket;
  lastPaidAt?: string;
};

/** Tenants with rent past due, largest age first. */
export function arrearsRows(
  db: RE,
  asOf = today(),
  propertyId?: string,
): ArrearsRow[] {
  const byLease = new Map<string, RentInvoice[]>();
  for (const i of db.rentInvoices)
    if (i.dueDate < asOf)
      byLease.set(i.leaseId, [...(byLease.get(i.leaseId) ?? []), i]);
  const rows: ArrearsRow[] = [];
  for (const [leaseId] of byLease) {
    const a = leaseArrears(db, leaseId, asOf);
    if (a.overdue <= 0) continue;
    const lease = db.leases.find((l) => l.id === leaseId)!;
    const unit = db.units.find((u) => u.id === lease.unitId)!;
    if (propertyId && unit.propertyId !== propertyId) continue;
    const last = db.rentPayments
      .filter((p) => p.leaseId === leaseId)
      .reduce<string | undefined>(
        (m, p) => (!m || p.paidAt > m ? p.paidAt : m),
        undefined,
      );
    rows.push({
      leaseId,
      leaseRef: lease.ref,
      tenant: db.tenants.find((t) => t.id === lease.tenantId)!,
      unit,
      property: db.properties.find((p) => p.id === unit.propertyId)!,
      rent: lease.rent,
      balance: a.overdue,
      partial: a.partial,
      daysLate: a.daysLate,
      bucket: agingBucket(a.daysLate),
      lastPaidAt: last,
    });
  }
  return rows.sort((a, b) => b.daysLate - a.daysLate || b.balance - a.balance);
}

export type Receipt = {
  ref: string;
  lines: (RentPayment & { label: string })[];
  total: number;
  paidAt: string;
  method: RentPayment["method"];
  reference: string;
  payerPhone?: string;
  note?: string;
  lease: Lease;
  tenant: Tenant;
  unit: Unit;
  property: Property;
  landlord?: Landlord;
  /** Still owed on the lease right after this receipt (as of today). */
  balanceAfter: number;
};

/** A receipt groups the payment lines recorded together (they share one ref). */
export function receiptOf(
  db: RE,
  ref: string,
  asOf = today(),
): Receipt | undefined {
  const lines = db.rentPayments.filter((p) => p.ref === ref);
  const first = lines[0];
  if (!first) return undefined;
  const lease = db.leases.find((l) => l.id === first.leaseId)!;
  const unit = db.units.find((u) => u.id === lease.unitId)!;
  const property = db.properties.find((p) => p.id === unit.propertyId)!;
  const invs = new Map(db.rentInvoices.map((i) => [i.id, i]));
  return {
    ref,
    lines: lines.map((l) => ({
      ...l,
      label: invs.get(l.rentInvoiceId)
        ? invoiceLabel(invs.get(l.rentInvoiceId)!)
        : "Rent",
    })),
    total: lines.reduce((s, l) => s + l.amount, 0),
    paidAt: first.paidAt,
    method: first.method,
    reference: first.reference,
    payerPhone: first.payerPhone,
    note: first.note,
    lease,
    tenant: db.tenants.find((t) => t.id === lease.tenantId)!,
    unit,
    property,
    landlord: db.landlords.find((l) => l.id === property.landlordId),
    balanceAfter: leaseArrears(db, lease.id, asOf).owedNow,
  };
}

export type ReceiptRow = {
  ref: string;
  paidAt: string;
  amount: number;
  method: RentPayment["method"];
  reference: string;
  leaseRef: string;
  tenant: Tenant;
  unit: Unit;
  property: Property;
  periods: string[];
  createdBy?: string;
};

/** Payments grouped per receipt, newest first. */
export function rentReceipts(db: RE): ReceiptRow[] {
  const leases = new Map(db.leases.map((l) => [l.id, l]));
  const units = new Map(db.units.map((u) => [u.id, u]));
  const props = new Map(db.properties.map((p) => [p.id, p]));
  const tenants = new Map(db.tenants.map((t) => [t.id, t]));
  const invs = new Map(db.rentInvoices.map((i) => [i.id, i]));
  const groups = new Map<string, ReceiptRow>();
  for (const p of db.rentPayments) {
    const g = groups.get(p.ref);
    const period = invs.get(p.rentInvoiceId)?.period;
    if (g) {
      g.amount += p.amount;
      if (period && !g.periods.includes(period)) g.periods.push(period);
      continue;
    }
    const lease = leases.get(p.leaseId)!;
    const unit = units.get(lease.unitId)!;
    groups.set(p.ref, {
      ref: p.ref,
      paidAt: p.paidAt,
      amount: p.amount,
      method: p.method,
      reference: p.reference,
      leaseRef: lease.ref,
      tenant: tenants.get(lease.tenantId)!,
      unit,
      property: props.get(unit.propertyId)!,
      periods: period ? [period] : [],
      createdBy: p.createdBy,
    });
  }
  return [...groups.values()].sort(
    (a, b) => b.paidAt.localeCompare(a.paidAt) || b.ref.localeCompare(a.ref),
  );
}

/** Rent collected in a period (cash basis, by payment date) and the PEC commission on it. */
export function commissionEarned(db: RE, period: string) {
  const leases = new Map(db.leases.map((l) => [l.id, l]));
  const units = new Map(db.units.map((u) => [u.id, u]));
  const props = new Map(db.properties.map((p) => [p.id, p]));
  const landlords = new Map(db.landlords.map((l) => [l.id, l]));
  const invs = new Map(db.rentInvoices.map((i) => [i.id, i]));
  const basis = new Map<string, number>();
  for (const p of db.rentPayments) {
    if (
      periodOf(p.paidAt.slice(0, 10)) !== period ||
      invs.get(p.rentInvoiceId)?.kind === "deposit"
    )
      continue;
    const prop = props.get(
      units.get(leases.get(p.leaseId)!.unitId)!.propertyId,
    )!;
    basis.set(prop.id, (basis.get(prop.id) ?? 0) + p.amount);
  }
  let total = 0;
  for (const [pid, b] of basis)
    total += commission(
      b,
      commissionBpsFor(
        props.get(pid)!,
        landlords.get(props.get(pid)!.landlordId),
      ),
    );
  return total;
}

/** URL-safe unique slug from a name ("Kiyovu Residence" → "kiyovu-residence", then "-2"). */
export function uniqueSlug(name: string, taken: readonly string[]): string {
  const base =
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "property";
  if (!taken.includes(base)) return base;
  let n = 2;
  while (taken.includes(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}
