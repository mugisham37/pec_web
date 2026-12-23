import { matches, paged, picked } from "./paging.ts";
import type { Landlord, Lease, MaintenanceTicket, PaymentMethod, Property, RentInvoice, RentPayment, Tenant, Unit } from "../../domain/index.ts";
import { rentSchedule } from "../../domain/rules.ts";
import { addDays, addMonths, at, lastPeriods, nowIso, periodEnd, periodOf, today } from "../clock.ts";
import { getDb, mutate, nextRef, nextRefs, update } from "../db.ts";

import { profitAndLoss } from "../selectors/finance.ts";
import { isActiveLease, leasesExpiring, occupancy, rentCollection, rentInvoiceBalance, unitStatus } from "../selectors/real-estate.ts";
import { arrearsRows, commissionBpsFor, commissionEarned, invoiceLabel, leaseArrears, leaseOpenItems, occupancyByType, propertyMonth, propertyStats, receiptOf, rentReceipts, rentSeries, uniqueSlug, unitRows } from "../selectors/real-estate-views.ts";
import { ACCOUNT, accountForMethod, LEDGER } from "../seed/ledger.ts";
import { ApiError, audit, authorize, newId, notFound, request } from "./client.ts";
import { unitErrors, propertyBasicsErrors, leaseTermsErrors, remindedLeases } from "../rules/real-estate.ts";
export { unitErrors, propertyBasicsErrors, leaseTermsErrors, remindedLeases };

export const listProperties = () =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    return db.properties.map((p) => ({ property: p, landlord: db.landlords.find((l) => l.id === p.landlordId)!, occupancy: occupancy(db, p.id) }));
  });

export const getExpiringLeases = (days = 60) => request(() => (authorize("real-estate", "view"), leasesExpiring(getDb(), days)));

export type RecordRentInput = { rentInvoiceId: string; amount: number; method: PaymentMethod; reference: string; paidOn?: string };
// ───────────────────────── P2a: properties, units, leases, rent receipts ─────────────────────────

const RE_DEPT = { department: "real-estate" } as const;
const fmt = (n: number) => n.toLocaleString("en-US");

/** S08: everything the overview shows for one month. */
export const getOverview = (period: string, months = 6) =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const asOf = today();
    const prev = periodOf(addMonths(`${period}-01`, -1));
    const end = period < periodOf(asOf) ? periodEnd(period) : asOf;
    const col = rentCollection(db, period, asOf);
    const occ = occupancy(db, undefined, end);
    const prevOcc = occupancy(db, undefined, periodEnd(prev));
    const arrears = arrearsRows(db, asOf);
    const pnl = profitAndLoss(db, `${period}-01`, periodEnd(period), "real-estate");
    const pnlPrev = profitAndLoss(db, `${prev}-01`, periodEnd(prev), "real-estate");
    const live = db.properties.filter((p) => p.status === "active");
    const tickets = db.maintenance;
    const resolvedIn = (m: MaintenanceTicket) => m.status === "done" && m.resolvedAt && periodOf(m.resolvedAt.slice(0, 10)) === period;
    const top = live
      .map((p) => {
        const now = propertyMonth(db, p.id, period, asOf);
        const before = propertyMonth(db, p.id, prev, asOf);
        return { property: p, collected: now.collected, delta: before.collected ? (now.collected - before.collected) / before.collected : 0 };
      })
      .sort((a, b) => b.collected - a.collected);
    return {
      properties: live.length,
      kpis: {
        billed: col.billed,
        collected: col.collected,
        rate: col.rate,
        occupancy: occ,
        occupancyDeltaPts: Math.round((occ.rate - prevOcc.rate) * 100),
        overdue: { amount: arrears.reduce((s, r) => s + r.balance, 0), tenants: arrears.length, over30: arrears.filter((r) => r.daysLate > 30).length },
        commission: commissionEarned(db, period),
        commissionPrev: commissionEarned(db, prev),
        income: pnl.income,
        expenses: pnl.expenses,
        net: pnl.net,
        netPrev: pnlPrev.net,
        commissionTrend: lastPeriods(6, `${period}-01`).map((p) => commissionEarned(db, p)),
        netTrend: lastPeriods(6, `${period}-01`).map((p) => profitAndLoss(db, `${p}-01`, periodEnd(p), "real-estate").net),
      },
      series: rentSeries(db, period, months, asOf),
      byType: occupancyByType(db, end),
      arrears,
      expiring: leasesExpiring(db, 60, asOf).map((l) => {
        const unit = db.units.find((u) => u.id === l.unitId)!;
        return { lease: l, tenant: db.tenants.find((t) => t.id === l.tenantId)!, unit, property: db.properties.find((p) => p.id === unit.propertyId)! };
      }),
      maintenance: {
        counts: { open: tickets.filter((m) => m.status === "open").length, assigned: tickets.filter((m) => m.status === "assigned").length, inProgress: tickets.filter((m) => m.status === "in-progress").length, done: tickets.filter(resolvedIn).length },
        rows: tickets
          .filter((m) => m.status === "open" || m.status === "assigned" || m.status === "in-progress")
          .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.reportedAt.localeCompare(a.reportedAt))
          .map((m) => ({ ticket: m, property: db.properties.find((p) => p.id === m.propertyId)!, unit: db.units.find((u) => u.id === m.unitId), assignee: db.users.find((u) => u.id === m.assigneeId) })),
      },
      top,
    };
  });
const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 } as const;

/** S09: every property with its card stats. */
export const listPropertyCards = () =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    return db.properties.map((p) => ({ property: p, landlord: db.landlords.find((l) => l.id === p.landlordId), stats: propertyStats(db, p.id) }));
  });

/** S11: one property with units, money, attention items and activity. */
export const getPropertyDetail = (slug: string) =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const property = db.properties.find((p) => p.slug === slug) ?? notFound("Property");
    const rows = unitRows(db, property.id);
    const leaseIds = new Set(db.units.filter((u) => u.propertyId === property.id).flatMap((u) => db.leases.filter((l) => l.unitId === u.id).map((l) => l.id)));
    const ids = new Set([property.id, ...leaseIds, ...db.units.filter((u) => u.propertyId === property.id).map((u) => u.id)]);
    const contracts = db.contracts.filter((c) => c.parties.some((p) => p.link && leaseIds.has(p.link.id)));
    const contractIds = new Set(contracts.map((c) => c.id));
    const paymentIds = new Set(db.rentPayments.filter((p) => leaseIds.has(p.leaseId)).map((p) => p.id));
    return {
      property,
      landlord: db.landlords.find((l) => l.id === property.landlordId),
      stats: propertyStats(db, property.id),
      rows,
      arrears: arrearsRows(db, today(), property.id),
      tickets: db.maintenance
        .filter((m) => m.propertyId === property.id)
        .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt))
        .map((m) => ({ ...m, assigneeName: db.users.find((u) => u.id === m.assigneeId)?.name })),
      leases: db.leases.filter((l) => leaseIds.has(l.id)).map((l) => ({ lease: l, tenant: db.tenants.find((t) => t.id === l.tenantId)!, unit: db.units.find((u) => u.id === l.unitId)! })),
      receipts: rentReceipts(db).filter((r) => r.property.id === property.id),
      documents: db.documents.filter((d) => d.link && (contractIds.has(d.link.id) || ids.has(d.link.id))),
      activity: db.auditEvents.filter((e) => ids.has(e.entity.id) || paymentIds.has(e.entity.id)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30).map((e) => ({ ...e, actor: db.users.find((u) => u.id === e.actorId)?.name ?? "System" })),
      months: lastPeriods(6).map((p) => propertyMonth(db, property.id, p)),
    };
  });

/** S11 / S13 unit panel: unit, its lease and tenant, what's owed and past receipts. */
export const getUnitDetail = (propertySlug: string, label: string) =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const property = db.properties.find((p) => p.slug === propertySlug) ?? notFound("Property");
    const row = unitRows(db, property.id).find((r) => r.unit.label === label) ?? notFound(`Unit ${label}`);
    return {
      property,
      landlord: db.landlords.find((l) => l.id === property.landlordId),
      ...row,
      arrears: row.lease ? leaseArrears(db, row.lease.id) : undefined,
      receipts: row.lease ? rentReceipts(db).filter((r) => r.leaseRef === row.lease!.ref) : [],
      history: db.leases.filter((l) => l.unitId === row.unit.id && l.id !== row.lease?.id).map((l) => ({ lease: l, tenant: db.tenants.find((t) => t.id === l.tenantId)! })),
    };
  });

export type NewUnitInput = { label: string; type: Unit["type"]; floor: number; sizeSqm: number; rent: number; hold?: Unit["hold"] };

const toUnit = (propertyId: string, slug: string, u: NewUnitInput): Unit => ({
  id: `unit-${slug}-${u.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${newId("u").slice(-4)}`,
  createdAt: nowIso(),
  propertyId,
  label: u.label.trim(),
  type: u.type,
  floor: u.floor,
  sizeSqm: u.sizeSqm,
  rent: u.rent,
  ...(u.hold && { hold: u.hold }),
});

export type PropertyInput = {
  name: string;
  type: Property["type"];
  district: string;
  sector: string;
  street: string;
  upi: string;
  description?: string;
  amenities: string[];
  landlordId: string;
  commissionBps?: number;
  units: NewUnitInput[];
};

/** S10 finish: creates the property and its units. */
export const createProperty = (input: PropertyInput) =>
  request(() => {
    const user = authorize("real-estate", "create", RE_DEPT);
    const db = getDb();
    const errs = propertyBasicsErrors(input, db.properties);
    const first = Object.values(errs)[0];
    if (first) throw new ApiError(first, "invalid");
    const uerr = unitErrors(input.units);
    if (uerr) throw new ApiError(uerr, "invalid");
    if (!db.landlords.some((l) => l.id === input.landlordId)) throw new ApiError("Choose a landlord.", "invalid");
    if (input.commissionBps !== undefined && (input.commissionBps < 0 || input.commissionBps > 3000)) throw new ApiError("Commission must be between 0 and 30%.", "invalid");
    const slug = uniqueSlug(input.name, db.properties.map((p) => p.slug));
    const property: Property = {
      id: `prop-${slug}`,
      slug,
      createdAt: nowIso(),
      createdBy: user.id,
      name: input.name.trim(),
      landlordId: input.landlordId,
      type: input.type,
      neighbourhood: input.sector.trim(),
      address: `${input.street.trim()}, ${input.sector.trim()}, ${input.district}`,
      district: input.district,
      sector: input.sector.trim(),
      upi: input.upi.trim(),
      amenities: input.amenities,
      ...(input.commissionBps !== undefined && { commissionBps: input.commissionBps }),
      description: input.description?.trim() ?? "",
      photos: [],
      status: "active",
    };
    const units = input.units.map((u) => toUnit(property.id, slug, u));
    mutate((d) => ({ properties: [...d.properties, property], units: [...d.units, ...units] }));
    audit({ action: "create", entity: { type: "property", id: property.id }, entityRef: property.name, summary: `Created ${property.name} with ${units.length} units` });
    return property;
  });

/** S11 units tab / S10 step 2 on an existing property. */
export const addUnits = (propertyId: string, units: NewUnitInput[]) =>
  request(() => {
    authorize("real-estate", "create", RE_DEPT);
    const db = getDb();
    const property = db.properties.find((p) => p.id === propertyId) ?? notFound("Property");
    const err = unitErrors(units, db.units.filter((u) => u.propertyId === propertyId).map((u) => u.label));
    if (err) throw new ApiError(err, "invalid");
    const rows = units.map((u) => toUnit(propertyId, property.slug, u));
    mutate((d) => ({ units: [...d.units, ...rows] }));
    audit({ action: "create", entity: { type: "property", id: propertyId }, entityRef: property.name, summary: `Added ${rows.length} unit${rows.length === 1 ? "" : "s"}` });
    return rows;
  });

export const updateUnit = (unitId: string, patch: Partial<Pick<Unit, "rent" | "type" | "sizeSqm" | "floor" | "label">> & { hold?: Unit["hold"] | null }) =>
  request(() => {
    authorize("real-estate", "edit", RE_DEPT);
    const db = getDb();
    const unit = db.units.find((u) => u.id === unitId) ?? notFound("Unit");
    if (patch.rent !== undefined && (!Number.isInteger(patch.rent) || patch.rent <= 0)) throw new ApiError("Rent must be a whole amount in RWF above 0.", "invalid");
    if (patch.label && db.units.some((u) => u.propertyId === unit.propertyId && u.id !== unitId && u.label.toLowerCase() === patch.label!.trim().toLowerCase())) throw new ApiError(`Unit ${patch.label} already exists.`, "conflict");
    if (patch.hold && unitStatus(unit, db.leases) === "occupied") throw new ApiError(`${unit.label} has a tenant. End the lease before putting it on hold.`, "conflict");
    const { hold, ...rest } = patch;
    mutate((d) => ({ units: d.units.map((u) => (u.id === unitId ? (hold === undefined ? { ...u, ...rest } : hold === null ? { ...u, ...rest, hold: undefined } : { ...u, ...rest, hold }) : u)) }));
    audit({ action: "update", entity: { type: "unit", id: unitId }, entityRef: unit.label, summary: `Updated unit ${unit.label}` });
  });

export const removeUnit = (unitId: string) =>
  request(() => {
    authorize("real-estate", "edit", RE_DEPT);
    const db = getDb();
    const unit = db.units.find((u) => u.id === unitId) ?? notFound("Unit");
    if (db.leases.some((l) => l.unitId === unitId)) throw new ApiError(`${unit.label} has lease history, so it can't be deleted. Put it on hold instead.`, "conflict");
    mutate((d) => ({ units: d.units.filter((u) => u.id !== unitId) }));
    audit({ action: "delete", entity: { type: "unit", id: unitId }, entityRef: unit.label, summary: `Deleted unit ${unit.label}` });
    return unit;
  });

export const restoreUnit = (unit: Unit) => request(() => (authorize("real-estate", "edit", RE_DEPT), mutate((d) => ({ units: [...d.units, unit] }))));

/** Hides a property from lists; blocked while leases are running. */
export const setPropertyArchived = (propertyId: string, archived: boolean) =>
  request(() => {
    authorize("real-estate", archived ? "delete" : "edit", RE_DEPT);
    const db = getDb();
    const p = db.properties.find((x) => x.id === propertyId) ?? notFound("Property");
    if (archived) {
      const running = propertyStats(db, propertyId).occupancy.occupied;
      if (running) throw new ApiError(`End ${running} active lease${running === 1 ? "" : "s"} first.`, "conflict");
    }
    update("properties", propertyId, { status: archived ? "archived" : "active" });
    audit({ action: archived ? "delete" : "update", entity: { type: "property", id: propertyId }, entityRef: p.name, summary: archived ? `Archived ${p.name}` : `Restored ${p.name}` });
  });

export const listLandlords = () => request(() => (authorize("real-estate", "view"), getDb().landlords));

export type LandlordInput = { name: string; kind: "person" | "company"; phone?: string; email?: string; tin?: string; commissionBps?: number; paymentDay?: number; bankName?: string; account?: string };
export const createLandlord = (input: LandlordInput) =>
  request(() => {
    const user = authorize("real-estate", "create", RE_DEPT);
    const db = getDb();
    if (input.name.trim().length < 2) throw new ApiError("Enter the landlord's name.", "invalid");
    if (input.tin && !/^\d{9}$/.test(input.tin)) throw new ApiError("Enter a valid TIN (9 digits).", "invalid");
    const slug = uniqueSlug(input.name, db.landlords.map((l) => l.slug));
    const l: Landlord = {
      id: `ll-${slug}`,
      slug,
      createdAt: nowIso(),
      createdBy: user.id,
      name: input.name.trim(),
      contact: { ...(input.phone && { phone: input.phone }), ...(input.email && { email: input.email }) },
      ...(input.tin && { tin: input.tin }),
      commissionBps: input.commissionBps ?? 1000,
      paymentDay: input.paymentDay ?? 10,
      bank: { name: input.bankName ?? "Bank of Kigali", accountMasked: input.account ? `••${input.account.replace(/\D/g, "").slice(-4)}` : "••0000" },
    };
    mutate((d) => ({ landlords: [...d.landlords, l] }));
    audit({ action: "create", entity: { type: "landlord", id: l.id }, entityRef: l.name, summary: `Added landlord ${l.name}` });
    return l;
  });

export type TenantInput = { name: string; kind: "person" | "company"; phone?: string; email?: string; idNumber?: string; tin?: string };
export const createTenant = (input: TenantInput) =>
  request(() => {
    const user = authorize("real-estate", "create", RE_DEPT);
    const db = getDb();
    if (input.name.trim().length < 2) throw new ApiError("Enter the tenant's full name.", "invalid");
    if (input.tin && !/^\d{9}$/.test(input.tin)) throw new ApiError("Enter a valid TIN (9 digits).", "invalid");
    if (input.email && !/^\S+@\S+\.\S+$/.test(input.email)) throw new ApiError("Enter a valid email address.", "invalid");
    const slug = `${uniqueSlug(input.name, [])}-${String(db.tenants.length + 1).padStart(3, "0")}`;
    const t: Tenant = {
      id: `ten-${slug}`,
      slug,
      createdAt: nowIso(),
      createdBy: user.id,
      name: input.name.trim(),
      kind: input.kind,
      contact: { ...(input.phone && { phone: input.phone }), ...(input.email && { email: input.email }) },
      ...(input.idNumber && { idNumber: input.idNumber }),
      ...(input.tin && { tin: input.tin }),
    };
    mutate((d) => ({ tenants: [...d.tenants, t] }));
    audit({ action: "create", entity: { type: "tenant", id: t.id }, entityRef: t.name, summary: `Added tenant ${t.name}` });
    return t;
  });

export type LeaseInput = {
  unitId: string;
  tenantId: string;
  start: string;
  months: number;
  rent: number;
  serviceCharge?: number;
  frequency: Lease["frequency"];
  dueDay: number;
  deposit: number;
  lateFee?: { bps: number; afterDays: number };
  renewalReminderDays?: number;
  notes?: string;
  moveIn?: Lease["moveIn"];
};

/** S12 finish: creates the lease, its deposit charge and rent schedule. */
export const createLease = (input: LeaseInput) =>
  request(() => {
    const user = authorize("real-estate", "create", RE_DEPT);
    const db = getDb();
    const unit = db.units.find((u) => u.id === input.unitId) ?? notFound("Unit");
    const tenant = db.tenants.find((t) => t.id === input.tenantId) ?? notFound("Tenant");
    const first = Object.values(leaseTermsErrors(input))[0];
    if (first) throw new ApiError(first, "invalid");
    const end = addDays(addMonths(input.start, input.months), -1);
    const clash = db.leases.find((l) => l.unitId === unit.id && l.status === "active" && l.start <= end && l.end >= input.start);
    if (clash) throw new ApiError(`${unit.label} was just leased by someone else (${clash.ref}). Pick another unit.`, "conflict");
    if (unit.hold === "maintenance") throw new ApiError(`${unit.label} is under maintenance. Take it off hold first.`, "conflict");
    const lease: Lease = {
      id: newId("lse"),
      ref: nextRef(db.leases, "LSE"),
      createdAt: nowIso(),
      createdBy: user.id,
      unitId: unit.id,
      tenantId: tenant.id,
      start: input.start,
      end,
      rent: input.rent,
      frequency: input.frequency,
      deposit: input.deposit,
      dueDay: input.dueDay,
      status: "active",
      ...(input.serviceCharge && { serviceCharge: input.serviceCharge }),
      ...(input.lateFee && { lateFee: input.lateFee }),
      ...(input.renewalReminderDays !== undefined && { renewalReminderDays: input.renewalReminderDays }),
      ...(input.notes?.trim() && { notes: input.notes.trim() }),
      ...(input.moveIn && { moveIn: input.moveIn }),
    };
    const schedule = rentSchedule({ ...lease, rent: input.rent + (input.serviceCharge ?? 0) });
    const refs = nextRefs(db.rentInvoices, "rent-invoice", schedule.length + 1);
    const ref = () => refs.shift()!;
    const invoices: RentInvoice[] = [];
    if (input.deposit > 0) invoices.push({ id: `ri-${lease.id}-deposit`, ref: ref(), createdAt: nowIso(), leaseId: lease.id, period: periodOf(input.start), amount: input.deposit, dueDate: input.start, kind: "deposit" });
    for (const row of schedule) invoices.push({ id: `ri-${lease.id}-${row.period}`, ref: ref(), createdAt: nowIso(), leaseId: lease.id, period: row.period, amount: row.amount, dueDate: row.dueDate < input.start ? input.start : row.dueDate, kind: "rent" });
    mutate((d) => ({ leases: [...d.leases, lease], rentInvoices: [...d.rentInvoices, ...invoices] }));
    audit({ action: "create", entity: { type: "lease", id: lease.id }, entityRef: lease.ref, summary: `Created lease ${lease.ref} for ${tenant.name} · ${unit.label}` });
    return { lease, schedule: invoices.filter((i) => i.kind === "rent") };
  });

/** S12 lease page. */
export const getLease = (ref: string) =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const lease = db.leases.find((l) => l.ref === ref) ?? notFound("Lease");
    const unit = db.units.find((u) => u.id === lease.unitId)!;
    const property = db.properties.find((p) => p.id === unit.propertyId)!;
    return {
      lease,
      unit,
      property,
      tenant: db.tenants.find((t) => t.id === lease.tenantId)!,
      landlord: db.landlords.find((l) => l.id === property.landlordId),
      schedule: db.rentInvoices
        .filter((i) => i.leaseId === lease.id)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || (a.kind === "deposit" ? -1 : 1))
        .map((i) => ({ invoice: i, label: invoiceLabel(i), ...rentInvoiceBalance(i, db) })),
      arrears: leaseArrears(db, lease.id),
      receipts: rentReceipts(db).filter((r) => r.leaseRef === lease.ref),
    };
  });

export type LeasePaymentInput = {
  /** Api mode only: the company account that received it. */
  accountId?: string; leaseId: string; amount: number; method: PaymentMethod; reference: string; date?: string; phone?: string; note?: string };

/**
 * S13: records money from a tenant against what the lease owes now (oldest first) as one
 * receipt (lines share the ref) and one bank/MoMo transaction per ledger code.
 */
export const recordLeasePayment = (input: LeasePaymentInput) =>
  request(() => {
    const user = authorize("real-estate", "create", RE_DEPT);
    const db = getDb();
    const lease = db.leases.find((l) => l.id === input.leaseId) ?? notFound("Lease");
    const unit = db.units.find((u) => u.id === lease.unitId)!;
    const tenant = db.tenants.find((t) => t.id === lease.tenantId)!;
    const date = input.date ?? today();
    if (!Number.isInteger(input.amount) || input.amount <= 0) throw new ApiError("Amount must be a whole number of RWF above 0.", "invalid");
    if (date > today()) throw new ApiError("Date can't be in the future.", "invalid");
    if ((input.method === "bank" || input.method === "card") && !input.reference.trim()) throw new ApiError("Enter the bank or card reference.", "invalid");
    if (input.note && input.note.length > 200) throw new ApiError("Keep the note under 200 characters.", "invalid");
    const items = leaseOpenItems(db, lease.id);
    const owed = items.reduce((s, i) => s + i.balance, 0);
    if (!owed) throw new ApiError(`Nothing is due on ${unit.label} right now.`, "conflict");
    if (input.amount > owed) throw new ApiError(`Amount can't be more than the ${fmt(owed)} RWF owed.`, "invalid");
    const ref = nextRef(db.rentPayments, "PAY", "2026", 5);
    const paidAt = at(date, nowIso().slice(11, 16));
    let left = input.amount;
    const lines: RentPayment[] = [];
    for (const it of items) {
      if (!left) break;
      const amount = Math.min(left, it.balance);
      left -= amount;
      lines.push({ id: newId("rp"), ref, createdAt: nowIso(), createdBy: user.id, leaseId: lease.id, rentInvoiceId: it.id, amount, method: input.method, paidAt, reference: input.reference.trim(), ...(input.phone && { payerPhone: input.phone }), ...(input.note?.trim() && { note: input.note.trim() }) });
    }
    const kinds = new Map(items.map((i) => [i.id, i.kind]));
    const deposit = lines.filter((l) => kinds.get(l.rentInvoiceId) === "deposit").reduce((s, l) => s + l.amount, 0);
    const parts = [
      { code: LEDGER.rent, amount: input.amount - deposit, what: "Rent" },
      { code: LEDGER.deposits, amount: deposit, what: "Deposit" },
    ].filter((p) => p.amount > 0);
    const txRefs = nextRefs(db.transactions, "transaction", parts.length);
    const txs = parts.map((p) => ({
      id: newId("tx"),
      ref: txRefs.shift()!,
      createdAt: nowIso(),
      createdBy: user.id,
      date,
      amount: p.amount,
      direction: "in" as const,
      accountId: input.method === "cash" ? ACCOUNT.bk : accountForMethod(input.method),
      ledgerCode: p.code,
      departmentId: "real-estate" as const,
      method: input.method,
      description: `${p.what} ${ref} – ${unit.label}`,
      counterparty: tenant.name,
      reference: input.reference.trim() || ref,
      status: "cleared" as const,
      source: { type: "rent-payment", id: lines[0]!.id },
    }));
    for (const l of lines) l.transactionId = txs.find((t) => t.ledgerCode === (kinds.get(l.rentInvoiceId) === "deposit" ? LEDGER.deposits : LEDGER.rent))?.id;
    mutate((d) => ({ rentPayments: [...d.rentPayments, ...lines], transactions: [...d.transactions, ...txs] }));
    audit({ action: "create", entity: { type: "rent-payment", id: lines[0]!.id }, entityRef: ref, summary: `Recorded ${fmt(input.amount)} RWF from ${tenant.name} for ${unit.label}` });
    return { ref, amount: input.amount, lines, balanceAfter: owed - input.amount };
  });

/** Undo (10 s) or reversal: removes a receipt's lines and its transactions. */
export const reverseReceipt = (ref: string, reason?: string) =>
  request(() => {
    const db = getDb();
    const lines = db.rentPayments.filter((p) => p.ref === ref);
    if (!lines.length) notFound("Payment");
    const recent = Date.parse(nowIso()) - Date.parse(lines[0]!.createdAt) < 60_000;
    // Undo right after recording is the recorder's; a later reversal is Finance's call.
    if (recent) authorize("real-estate", "create", RE_DEPT);
    else authorize("transactions", "approve");
    const tx = new Set(lines.map((l) => l.transactionId));
    mutate((d) => ({ rentPayments: d.rentPayments.filter((p) => p.ref !== ref), transactions: d.transactions.filter((t) => !tx.has(t.id)) }));
    audit({ action: "delete", entity: { type: "rent-payment", id: lines[0]!.id }, entityRef: ref, summary: recent ? `Undid payment ${ref}` : `Reversed payment ${ref}${reason ? `: ${reason}` : ""}` });
  });

export const getReceipt = (ref: string) => request(() => (authorize("real-estate", "view"), receiptOf(getDb(), ref) ?? notFound("Payment")));
export const listReceipts = () => request(() => (authorize("real-estate", "view"), rentReceipts(getDb())));
export const listArrears = (propertyId?: string) => request(() => (authorize("real-estate", "view"), arrearsRows(getDb(), today(), propertyId)));

/** Logs reminders (SMS/email are simulated) and returns how many went out. */
export const sendRentReminders = (leaseIds: string[], channel: "sms" | "email", message: string) =>
  request(() => {
    authorize("real-estate", "edit", RE_DEPT);
    const db = getDb();
    let sent = 0;
    for (const id of leaseIds) {
      const lease = db.leases.find((l) => l.id === id);
      const tenant = lease && db.tenants.find((t) => t.id === lease.tenantId);
      if (!lease || !tenant || !(channel === "sms" ? tenant.contact.phone : tenant.contact.email)) continue;
      audit({ action: "update", entity: { type: "lease", id }, entityRef: lease.ref, summary: `Sent rent reminder by ${channel.toUpperCase()} to ${tenant.name}`, diff: { reminder: [null, message.slice(0, 160)] } });
      sent++;
    }
    return { sent, skipped: leaseIds.length - sent };
  });

export const getRemindedLeases = () => request(() => (authorize("real-estate", "view"), remindedLeases(getDb())));
/** Company block printed on receipts, statements and reports. */
export const getLetterhead = () => request((): { name: string; tin: string; address: string } => getDb().company);
/** Null in demo mode: there is no stored file to link to. */
export const getDocumentUrl = (id: string) => request<string | null>(() => (void id, null));

/** S12: units that can be let now (vacant or reserved by hold only) and tenants to pick from. */
export const getLeaseSetup = () =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const props = new Map(db.properties.filter((p) => p.status === "active").map((p) => [p.id, p]));
    const units = db.units
      .filter((u) => props.has(u.propertyId) && unitStatus(u, db.leases) === "vacant")
      .map((u) => {
        const property = props.get(u.propertyId)!;
        const landlord = db.landlords.find((l) => l.id === property.landlordId);
        return { unit: u, property, landlord, commissionBps: commissionBpsFor(property, landlord) };
      })
      .sort((a, b) => a.property.name.localeCompare(b.property.name) || a.unit.label.localeCompare(b.unit.label, "en", { numeric: true }));
    const active = new Map(db.leases.filter((l) => isActiveLease(l)).map((l) => [l.tenantId, l]));
    const tenants = db.tenants.map((t) => ({ tenant: t, activeLease: active.get(t.id), unitLabel: active.get(t.id) && db.units.find((u) => u.id === active.get(t.id)!.unitId)?.label }));
    return { units, tenants };
  });

export type PropertyPatch = Partial<Pick<Property, "name" | "description" | "address" | "amenities">> & { commissionPct?: number | null };
/** S11 "Edit details" (short form). */
export const updateProperty = (propertyId: string, patch: PropertyPatch) =>
  request(() => {
    authorize("real-estate", "edit", RE_DEPT);
    const db = getDb();
    const p = db.properties.find((x) => x.id === propertyId) ?? notFound("Property");
    if (patch.name !== undefined && !patch.name.trim()) throw new ApiError("Enter a property name.", "invalid");
    if (patch.commissionPct != null && (patch.commissionPct < 0 || patch.commissionPct > 30)) throw new ApiError("Commission must be between 0 and 30%.", "invalid");
    const { commissionPct, ...rest } = patch;
    mutate((d) => ({
      properties: d.properties.map((x) => {
        if (x.id !== propertyId) return x;
        const next = { ...x, ...rest, ...(rest.name && { name: rest.name.trim() }) };
        if (commissionPct === null) delete next.commissionBps;
        else if (commissionPct !== undefined) next.commissionBps = Math.round(commissionPct * 100);
        return next;
      }),
    }));
    audit({ action: "update", entity: { type: "property", id: propertyId }, entityRef: p.name, summary: `Edited ${p.name}` });
  });

/** Running and upcoming leases with what they owe now (S13 "Record payment" picker). */
export const listPayableLeases = () =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    return db.leases
      .filter((l) => l.status === "active" && l.end >= today())
      .map((l) => {
        const unit = db.units.find((u) => u.id === l.unitId)!;
        return { lease: l, unit, property: db.properties.find((p) => p.id === unit.propertyId)!, tenant: db.tenants.find((t) => t.id === l.tenantId)!, owed: leaseArrears(db, l.id).owedNow };
      })
      .filter((r) => r.property.status === "active")
      .sort((a, b) => b.owed - a.owed || a.tenant.name.localeCompare(b.tenant.name));
  });

export * from "./real-estate-ops.ts";

export const pageReceipts = async (p: { q?: string; month?: string; property?: string; method?: string; sort?: string; cursor?: string; limit?: number }) => {
  const all = await listReceipts();
  const rows = all.filter(
    (r) =>
      (!p.month || r.paidAt.startsWith(p.month)) &&
      picked(p.property, r.property.slug) &&
      picked(p.method, r.method) &&
      matches(p.q, r.ref, r.tenant.name, r.unit.label, r.property.name, r.reference),
  );
  const month = all.filter((r) => r.paidAt.startsWith(p.month ?? today().slice(0, 7)));
  const sum = (list: typeof all) => list.reduce((s, r) => s + r.amount, 0);
  return {
    ...paged(rows, p, { paidAt: (r) => r.paidAt + r.ref, ref: (r) => r.ref, tenant: (r) => r.tenant.name, amount: (r) => r.amount, method: (r) => r.method, reference: (r) => r.reference }, "-paidAt"),
    summary: {
      month: { count: month.length, amount: sum(month) },
      total: sum(rows),
      receipts: all.length,
      properties: [...new Map(all.map((r) => [r.property.slug, r.property.name]))].map(([slug, name]) => ({ slug, name })),
    },
  };
};

export type CardsQuery = { tab?: string; q?: string; location?: string; landlord?: string; vacancy?: string; sort?: string; cursor?: string; limit?: number };
export const pagePropertyCards = async (p: CardsQuery) => {
  const all = await listPropertyCards();
  const inTab = (r: (typeof all)[number], tab: string) =>
    tab === "archived" ? r.property.status === "archived" : r.property.status === "active" && (tab === "all" || r.property.type === tab);
  const found = all.filter((r) => {
    const o = r.stats.occupancy;
    return (
      (!p.tab || inTab(r, p.tab)) &&
      matches(p.q, r.property.name, r.property.neighbourhood, r.property.address, r.landlord?.name ?? "", r.property.upi ?? "") &&
      picked(p.location, r.property.neighbourhood) &&
      picked(p.landlord, r.property.landlordId) &&
      (!p.vacancy ||
        p.vacancy.split(",").some((v) => (v === "vacant" ? o.vacant > 0 : v === "full" ? o.total > 0 && o.occupied === o.total : v === "maintenance" ? o.maintenance > 0 : o.reserved > 0)))
    );
  });
  const rate = (r: (typeof all)[number]) => (r.stats.month.due ? r.stats.month.collected / r.stats.month.due : 0);
  // Each key already points the way the screen reads it; `-` reverses.
  const page = paged(found, p, { occupancy: (r) => -r.stats.occupancy.rate, name: (r) => r.property.name, rent: (r) => -r.stats.rentRoll, collected: (r) => -rate(r), overdue: (r) => -r.stats.overdueAmount }, "occupancy");
  const active = all.filter((r) => r.property.status === "active");
  const sum = (rows: typeof all, f: (r: (typeof all)[number]) => number) => rows.reduce((n, r) => n + f(r), 0);
  return {
    ...page,
    counts: Object.fromEntries(["all", "apartments", "houses", "offices", "commercial", "archived"].map((t) => [t, all.filter((r) => inTab(r, t)).length])),
    summary: {
      active: active.length,
      units: sum(active, (r) => r.stats.occupancy.total),
      occupied: sum(active, (r) => r.stats.occupancy.occupied),
      vacant: sum(active, (r) => r.stats.occupancy.vacant),
      overdue: sum(active, (r) => r.stats.overdueAmount),
      locations: [...new Set(active.map((r) => r.property.neighbourhood))].sort(),
      landlords: [...new Map(active.flatMap((r) => (r.landlord ? [[r.landlord.id, r.landlord.name] as const] : []))).entries()].map(([id, name]) => ({ id, name })),
    },
    totals: { rent: sum(found, (r) => r.stats.rentRoll), overdue: sum(found, (r) => r.stats.overdueAmount) },
  };
};

export type ArrearsQuery = { q?: string; property?: string; bucket?: string; sort?: string; cursor?: string; limit?: number };
export const pageArrears = async (p: ArrearsQuery) => {
  const base = (await listArrears()).filter((r) => matches(p.q, r.tenant.name, r.leaseRef, r.unit.label, r.property.name));
  const inProperty = base.filter((r) => picked(p.property, r.property.id));
  const found = inProperty.filter((r) => !p.bucket || r.bucket === p.bucket);
  const count = (b: string) => inProperty.filter((r) => r.bucket === b).length;
  return {
    ...paged(found, p, { daysLate: (r) => r.daysLate, balance: (r) => r.balance, tenant: (r) => r.tenant.name }, "-daysLate"),
    amount: found.reduce((n, r) => n + r.balance, 0),
    counts: { all: inProperty.length, "1-15": count("1-15"), "16-30": count("16-30"), "30+": count("30+") },
    properties: [...new Map(base.map((r) => [r.property.id, r.property.name])).entries()].map(([id, name]) => ({ id, name })),
  };
};
