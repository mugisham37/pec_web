import type { Lease, RentInvoice, Unit } from "../../domain/index.ts";
import { daysBetween, today, addDays } from "../clock.ts";
import type { DB } from "../schema.ts";

export const isActiveLease = (l: Lease, asOf = today()) => l.status === "active" && l.start <= asOf && l.end >= asOf;

export type UnitStatus = "occupied" | "vacant" | "maintenance" | "reserved";
/** Occupied by a running lease; reserved by a signed lease that hasn't started yet (or a hold). */
export function unitStatus(unit: Unit, leases: Lease[], asOf = today()): UnitStatus {
  if (leases.some((l) => l.unitId === unit.id && isActiveLease(l, asOf))) return "occupied";
  if (leases.some((l) => l.unitId === unit.id && l.status === "active" && l.start > asOf)) return "reserved";
  return unit.hold ?? "vacant";
}

/** Occupancy over active properties' units. */
export function occupancy(db: Pick<DB, "units" | "leases" | "properties">, propertyId?: string, asOf = today()) {
  const active = new Set(db.properties.filter((p) => p.status === "active").map((p) => p.id));
  const units = db.units.filter((u) => active.has(u.propertyId) && (!propertyId || u.propertyId === propertyId));
  const counts: Record<UnitStatus, number> = { occupied: 0, vacant: 0, maintenance: 0, reserved: 0 };
  for (const u of units) counts[unitStatus(u, db.leases, asOf)]++;
  return { total: units.length, ...counts, rate: units.length ? counts.occupied / units.length : 0 };
}

export type RentState = "paid" | "partial" | "overdue" | "due" | "upcoming";
export function rentInvoiceBalance(inv: RentInvoice, db: Pick<DB, "rentPayments">, asOf = today()) {
  const paid = db.rentPayments.reduce((s, p) => (p.rentInvoiceId === inv.id && p.paidAt.slice(0, 10) <= asOf ? s + p.amount : s), 0);
  const outstanding = Math.max(0, inv.amount - paid);
  const state: RentState = outstanding === 0 ? "paid" : inv.dueDate < asOf ? (paid ? "partial" : "overdue") : inv.dueDate === asOf ? "due" : "upcoming";
  return { paid, outstanding, state, daysLate: Math.max(0, daysBetween(inv.dueDate, asOf)) };
}

/** Arrears (unpaid rent past due) by age bucket, plus per-lease rows sorted by amount. */
export function arrearsAging(db: Pick<DB, "rentInvoices" | "rentPayments">, asOf = today()) {
  const buckets = { d1_30: 0, d31_60: 0, d61_90: 0, d90plus: 0, total: 0 };
  const byLease = new Map<string, { leaseId: string; amount: number; oldestDue: string }>();
  for (const inv of db.rentInvoices) {
    if (inv.dueDate >= asOf) continue;
    const { outstanding, daysLate } = rentInvoiceBalance(inv, db, asOf);
    if (!outstanding) continue;
    if (daysLate <= 30) buckets.d1_30 += outstanding;
    else if (daysLate <= 60) buckets.d31_60 += outstanding;
    else if (daysLate <= 90) buckets.d61_90 += outstanding;
    else buckets.d90plus += outstanding;
    buckets.total += outstanding;
    const row = byLease.get(inv.leaseId) ?? { leaseId: inv.leaseId, amount: 0, oldestDue: inv.dueDate };
    row.amount += outstanding;
    if (inv.dueDate < row.oldestDue) row.oldestDue = inv.dueDate;
    byLease.set(inv.leaseId, row);
  }
  const rows = [...byLease.values()].map((r) => ({ ...r, daysLate: daysBetween(r.oldestDue, asOf) })).sort((a, b) => b.amount - a.amount);
  return { ...buckets, rows };
}

/** Rent billed vs collected for a period. */
export function rentCollection(db: Pick<DB, "rentInvoices" | "rentPayments">, period: string, asOf = today()) {
  const invs = db.rentInvoices.filter((i) => i.period === period && i.kind === "rent");
  const billed = invs.reduce((s, i) => s + i.amount, 0);
  const collected = invs.reduce((s, i) => s + rentInvoiceBalance(i, db, asOf).paid, 0);
  return { billed, collected, rate: billed ? collected / billed : 0 };
}

export function leasesExpiring(db: Pick<DB, "leases">, withinDays = 60, asOf = today()) {
  const limit = addDays(asOf, withinDays);
  return db.leases.filter((l) => isActiveLease(l, asOf) && l.end <= limit).sort((a, b) => a.end.localeCompare(b.end));
}
