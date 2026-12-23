import { matches, paged, picked } from "./paging.ts";
import type {
  Approval,
  Commission,
  Deal,
  DealStage,
  Lease,
  MaintenanceTicket,
  PaymentMethod,
  Payout,
  Requisition,
} from "../../domain/index.ts";
import { check } from "../../domain/permissions.ts";
import {
  commission,
  resolveApprovalRoute,
  withinLimit,
} from "../../domain/rules.ts";
import {
  addDays,
  addMonths,
  lastPeriods,
  nowIso,
  periodOf,
  today } from "../clock.ts";
import { getDb, mutate, nextRef } from "../db.ts";
import { isActiveLease, occupancy } from "../selectors/real-estate.ts";
import { leaseArrears, rentReceipts } from "../selectors/real-estate-views.ts";
import { requisitionTotal } from "../selectors/operations.ts";
import {
  commissionLedger,
  commissionSeries,
  dealMoveError,
  depositHeld,
  depositRefund,
  landlordStatement,
  landlordSummary,
  LEDGER_START,
  MAINTENANCE_LIMIT,
  maintenanceKpis,
  payoutState,
  pipelineKpis,
  STAGE_NAME,
  tenancyStatus,
  ticketSla,
  type DealMoveInput,
} from "../selectors/real-estate-ops.ts";
import { ACCOUNT, accountForMethod, LEDGER } from "../seed/ledger.ts";
import {
  ApiError,
  actor,
  audit,
  authorize,
  newId,
  notFound,
  request,
} from "./client.ts";
import { createLease, leaseTermsErrors } from "./real-estate.ts";
import { canEditCommissionRules, issueErrors, listingErrors } from "../rules/real-estate-ops.ts";
export { canEditCommissionRules, issueErrors, listingErrors };

const RE_DEPT = { department: "real-estate" } as const;
const fmt = (n: number) => n.toLocaleString("en-US");
const txRef = (rows: { ref: string }[]) => nextRef(rows, "transaction");

// ───────────── S14 tenants & leases ─────────────

/** One row per lease (a tenant with two leases has two rows), newest first per tenant. */
export const listTenancies = () =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const tenants = new Map(db.tenants.map((t) => [t.id, t]));
    const units = new Map(db.units.map((u) => [u.id, u]));
    const props = new Map(db.properties.map((p) => [p.id, p]));
    return db.leases
      .filter((l) => l.status !== "draft")
      .map((lease) => {
        const unit = units.get(lease.unitId)!;
        return {
          lease,
          tenant: tenants.get(lease.tenantId)!,
          unit,
          property: props.get(unit.propertyId)!,
          deposit: depositHeld(db, lease.id),
          ...tenancyStatus(db, lease),
        };
      });
  });

/** /real-estate/tenants/[slug]: the tenant, every lease with its standing, receipts and activity. */
export const getTenantDetail = (slug: string) =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const tenant =
      db.tenants.find((t) => t.slug === slug) ?? notFound("Tenant");
    const leases = db.leases
      .filter((l) => l.tenantId === tenant.id)
      .sort((a, b) => b.start.localeCompare(a.start))
      .map((lease) => {
        const unit = db.units.find((u) => u.id === lease.unitId)!;
        return {
          lease,
          unit,
          property: db.properties.find((p) => p.id === unit.propertyId)!,
          arrears: leaseArrears(db, lease.id),
          deposit: depositHeld(db, lease.id),
          refund: depositRefund(db, lease),
          ...tenancyStatus(db, lease),
        };
      });
    const refs = new Set(leases.map((l) => l.lease.ref));
    const ids = new Set([tenant.id, ...leases.map((l) => l.lease.id)]);
    return {
      tenant,
      leases,
      receipts: rentReceipts(db).filter((r) => refs.has(r.leaseRef)),
      activity: db.auditEvents.filter((e) => ids.has(e.entity.id)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30).map((e) => ({ ...e, actor: db.users.find((u) => u.id === e.actorId)?.name ?? "System" })),
    };
  });

export type RenewInput = { months: number; rent: number; dueDay?: number };
/** Signs a follow-on lease starting the day after this one ends (same unit, same tenant). */
export const renewLease = (leaseId: string, input: RenewInput) =>
  request(async () => {
    const db = getDb();
    const old = db.leases.find((l) => l.id === leaseId) ?? notFound("Lease");
    authorize("real-estate", "edit", RE_DEPT);
    if (old.notice)
      throw new ApiError(
        "Notice has been given on this lease. Withdraw it before renewing.",
        "conflict",
      );
    if (db.leases.some((l) => l.renewalOf === old.id && l.status === "active"))
      throw new ApiError("This lease was already renewed.", "conflict");
    if (old.end < today())
      throw new ApiError(
        "This lease has ended. Create a new lease instead.",
        "conflict",
      );
    const start = addDays(old.end, 1);
    const err = Object.values(
      leaseTermsErrors({
        start,
        months: input.months,
        rent: input.rent,
        dueDay: input.dueDay ?? old.dueDay,
        deposit: 0,
      }),
    )[0];
    if (err) throw new ApiError(err, "invalid");
    const { lease } = await createLease({
      unitId: old.unitId,
      tenantId: old.tenantId,
      start,
      months: input.months,
      rent: input.rent,
      frequency: old.frequency,
      dueDay: input.dueDay ?? old.dueDay,
      deposit: 0,
      ...(old.serviceCharge && { serviceCharge: old.serviceCharge }),
      ...(old.lateFee && { lateFee: old.lateFee }),
    });
    mutate((d) => ({
      leases: d.leases.map((l) =>
        l.id === lease.id ? { ...l, renewalOf: old.id } : l,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "lease", id: old.id },
      entityRef: old.ref,
      summary: `Renewed ${old.ref} as ${lease.ref} until ${lease.end}`,
    });
    return { ...lease, renewalOf: old.id } as Lease;
  });

export type EndLeaseInput = {
  moveOut: string;
  reason: string;
  by: "tenant" | "landlord";
};
/**
 * Notice / end of lease. Charges after the move-out month are cancelled. A move-out today or earlier
 * ends the lease now; a later one leaves it running with "Notice given".
 */
export const endLease = (leaseId: string, input: EndLeaseInput) =>
  request(() => {
    authorize("real-estate", "edit", RE_DEPT);
    const db = getDb();
    const lease = db.leases.find((l) => l.id === leaseId) ?? notFound("Lease");
    if (lease.status !== "active" || lease.end < today())
      throw new ApiError("This lease has already ended.", "conflict");
    if (!input.reason.trim())
      throw new ApiError("Add a reason for ending the lease.", "invalid");
    if (!input.moveOut)
      throw new ApiError("Choose the move-out date.", "invalid");
    if (input.moveOut < lease.start)
      throw new ApiError(
        "Move-out can't be before the lease starts.",
        "invalid",
      );
    if (input.moveOut > lease.end)
      throw new ApiError(
        `Move-out can't be after the lease end (${lease.end}).`,
        "invalid",
      );
    if (input.moveOut < addDays(today(), -30))
      throw new ApiError("Move-out can't be more than 30 days ago.", "invalid");
    const now = input.moveOut <= today();
    const lastPeriod = periodOf(input.moveOut);
    const paid = new Set(db.rentPayments.map((p) => p.rentInvoiceId));
    const drop = new Set(
      db.rentInvoices
        .filter(
          (i) =>
            i.leaseId === lease.id &&
            i.kind === "rent" &&
            i.period > lastPeriod &&
            !paid.has(i.id),
        )
        .map((i) => i.id),
    );
    const next: Lease = {
      ...lease,
      end: input.moveOut,
      notice: {
        givenOn: today(),
        moveOut: input.moveOut,
        reason: input.reason.trim(),
        by: input.by,
      },
      ...(now && { status: "ended" as const }),
    };
    mutate((d) => ({
      leases: d.leases.map((l) => (l.id === lease.id ? next : l)),
      rentInvoices: d.rentInvoices.filter((i) => !drop.has(i.id)),
    }));
    audit({
      action: "update",
      entity: { type: "lease", id: lease.id },
      entityRef: lease.ref,
      summary: now
        ? `Ended lease ${lease.ref} on ${input.moveOut}: ${input.reason.trim()}`
        : `Notice given on ${lease.ref}, move-out ${input.moveOut}`,
      diff: { end: [lease.end, input.moveOut] },
    });
    return { lease: next, ended: now, cancelledCharges: drop.size };
  });

// ───────────── S15 landlords, statement, payout ─────────────

export const listLandlordSummaries = () =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    return db.landlords.map((landlord) => ({
      landlord,
      ...landlordSummary(db, landlord),
    }));
  });

/** Landlord page: one month's statement, the payout card state, payout history and properties. */
export const getLandlordStatement = (slug: string, period: string) =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const landlord =
      db.landlords.find((l) => l.slug === slug) ?? notFound("Landlord");
    if (!/^\d{4}-\d{2}$/.test(period))
      throw new ApiError("Pick a month.", "invalid");
    const statement = landlordStatement(db, landlord.id, period);
    const prev =
      period > LEDGER_START
        ? landlordStatement(
            db,
            landlord.id,
            periodOf(addMonths(`${period}-01`, -1)),
          )
        : undefined;
    const card = payoutState(statement);
    return {
      landlord,
      statement,
      prev,
      card,
      route: resolveApprovalRoute({ subject: "payout", amount: statement.remaining, department: "real-estate", requesterRole: actor().role }, db.approvalRules),
      transactionRef: db.transactions.find((t) => t.id === card.payout?.transactionId)?.ref,
      approvals: card.payout
        ? db.approvals
            .filter((a) => a.subject.id === card.payout!.id)
            .sort((a, b) => a.step - b.step)
        : [],
      history: db.payouts
        .filter((p) => p.landlordId === landlord.id)
        .sort(
          (a, b) =>
            b.period.localeCompare(a.period) ||
            b.createdAt.localeCompare(a.createdAt),
        ),
      properties: db.properties
        .filter((p) => p.landlordId === landlord.id)
        .map((p) => ({ property: p, occupancy: occupancy(db, p.id) })),
      months: lastPeriods(6).map((p) => ({
        ...(p >= LEDGER_START
          ? landlordStatement(db, landlord.id, p)
          : { collected: 0, owed: 0, commission: 0 }),
        period: p,
      })),
      tenants: db.leases.filter(
        (l) =>
          isActiveLease(l) &&
          db.properties.some(
            (p) =>
              p.landlordId === landlord.id &&
              db.units.some((u) => u.id === l.unitId && u.propertyId === p.id),
          ),
      ).length,
    };
  });

/** Whether the current user may pay this amount straight away (no approval route). */
const canPayDirect = (user: ReturnType<typeof authorize>, amount: number) =>
  check(user, "transactions", "approve", { amount }).ok &&
  withinLimit(user.role, amount, user.approvalLimit);

export type PayoutRequest = {
  landlordId: string;
  period: string;
  amount?: number;
  method: "bank" | "momo";
  note?: string;
};
/**
 * Raises a payout for a statement. Within the requester's own approval limit (Finance up to 5M,
 * CEO any amount) it is approved at once; otherwise it routes for approval (rules.ts) and
 * a department manager's request goes to Finance.
 */
export const requestPayout = (input: PayoutRequest) =>
  request(() => {
    const db = getDb();
    const landlord =
      db.landlords.find((l) => l.id === input.landlordId) ??
      notFound("Landlord");
    const me = actor();
    // Property managers raise payouts; Finance can raise one straight from the statement too.
    const user = check(me, "real-estate", "create", RE_DEPT).ok ? me : authorize("transactions", "create");
    const s = landlordStatement(db, landlord.id, input.period);
    if (s.payouts.some((p) => p.status !== "paid"))
      throw new ApiError(
        "A payout for this month is already waiting. Finish that one first.",
        "conflict",
      );
    if (s.remaining <= 0)
      throw new ApiError(
        s.remaining < 0
          ? `${landlord.name} owes PEC ${fmt(-s.remaining)} RWF. It will be deducted next month.`
          : "Nothing is owed for this month.",
        "conflict",
      );
    const amount = input.amount ?? s.remaining;
    if (!Number.isInteger(amount) || amount < 1 || amount > s.remaining)
      throw new ApiError(
        `Amount must be between 1 and ${fmt(s.remaining)} RWF.`,
        "invalid",
      );
    if (amount < s.remaining && !input.note?.trim())
      throw new ApiError("Add a reason for the partial payment.", "invalid");
    const direct = canPayDirect(user, amount);
    const route = direct
      ? []
      : resolveApprovalRoute({
          subject: "payout",
          amount,
          department: "real-estate",
          requesterRole: user.role,
        }, getDb().approvalRules);
    const payout: Payout = {
      id: newId("po"),
      ref: nextRef(db.payouts, "payout"),
      createdAt: nowIso(),
      createdBy: user.id,
      landlordId: landlord.id,
      period: input.period,
      gross: s.collected,
      commission: s.commission,
      deductions: s.expensesTotal,
      ...(s.carried && { carried: s.carried }),
      net: amount,
      method: input.method,
      ...(input.note?.trim() && { note: input.note.trim() }),
      status: route.length ? "pending-approval" : "approved",
    };
    const title = `Landlord payout – ${landlord.name} (${input.period})`;
    const steps: Approval[] = route.map((role, i) => ({
      id: newId("apr"),
      createdAt: nowIso(),
      subject: { type: "payout", id: payout.id, ref: payout.ref },
      title,
      amount,
      departmentId: "real-estate",
      requesterId: user.id,
      step: i + 1,
      approverRole: role,
      decision: "pending",
      dueAt: `${addDays(today(), 2 + i)}T17:00:00+02:00`,
    }));
    mutate((d) => ({
      payouts: [...d.payouts, payout],
      approvals: [...d.approvals, ...steps],
    }));
    audit({
      action: "create",
      entity: { type: "payout", id: payout.id },
      entityRef: payout.ref,
      summary: route.length
        ? `Requested approval for ${fmt(amount)} RWF payout to ${landlord.name}`
        : `Approved ${fmt(amount)} RWF payout to ${landlord.name} within limit`,
    });
    return { payout, route };
  });

/** Pays an approved payout: one bank/MoMo transaction out (5100 Landlord payouts). */
// `_accountId`: api mode only.
export const payPayout = (payoutId: string, _accountId?: string) =>
  request(() => {
    const user = authorize("transactions", "create");
    const db = getDb();
    const p = db.payouts.find((x) => x.id === payoutId) ?? notFound("Payout");
    const landlord = db.landlords.find((l) => l.id === p.landlordId)!;
    if (p.status === "paid")
      throw new ApiError("This payout was already paid.", "conflict");
    if (p.status !== "approved")
      throw new ApiError(
        "This payout is still waiting for approval.",
        "conflict",
      );
    const date = today();
    const tx = {
      id: newId("tx"),
      ref: txRef(db.transactions),
      createdAt: nowIso(),
      createdBy: user.id,
      date,
      amount: p.net,
      direction: "out" as const,
      accountId: p.method === "momo" ? ACCOUNT.mtn : ACCOUNT.bk,
      ledgerCode: LEDGER.payouts,
      departmentId: "real-estate" as const,
      method: p.method ?? ("bank" as const),
      description: `Landlord payout ${p.period} – ${landlord.name}`,
      counterparty: landlord.name,
      reference: p.ref,
      status: "cleared" as const,
      source: { type: "payout", id: p.id },
    };
    mutate((d) => ({
      transactions: [...d.transactions, tx],
      payouts: d.payouts.map((x) =>
        x.id === p.id
          ? {
              ...x,
              status: "paid" as const,
              paidAt: nowIso(),
              transactionId: tx.id,
            }
          : x,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "payout", id: p.id },
      entityRef: p.ref,
      summary: `Paid ${fmt(p.net)} RWF to ${landlord.name}`,
      diff: { status: [p.status, "paid"] },
    });
    return {
      ref: p.ref,
      amount: p.net,
      landlord: landlord.name,
      transactionRef: tx.ref,
    };
  });

// ───────────── S16 commissions ─────────────

export const getCommissions = (periods: string[], chartMonths = 6) =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const end = periods.reduce(
      (m, p) => (p > m ? p : m),
      periods[0] ?? periodOf(today()),
    );
    return {
      rows: commissionLedger(db, periods),
      series: commissionSeries(db, chartMonths, end),
      prevRows: commissionLedger(
        db,
        periods.map((p) => periodOf(addMonths(`${p}-01`, -periods.length))),
      ),
    };
  });

/** A sale fee paid in directly: books the receipt (4010) and marks the commission received. */
export const markCommissionReceived = (
  commissionId: string,
  input: { date: string; method: "bank" | "momo"; reference: string; accountId?: string },
) =>
  request(() => {
    const user = authorize("transactions", "create");
    const db = getDb();
    const c =
      db.commissions.find((x) => x.id === commissionId) ??
      notFound("Commission");
    if (c.status === "paid")
      throw new ApiError("This commission was already received.", "conflict");
    if (!input.date || input.date > today())
      throw new ApiError("Date can't be in the future.", "invalid");
    if (!input.reference.trim())
      throw new ApiError("Enter the bank or MoMo reference.", "invalid");
    const deal = db.deals.find((d) => d.id === c.sourceId);
    const tx = {
      id: newId("tx"),
      ref: txRef(db.transactions),
      createdAt: nowIso(),
      createdBy: user.id,
      date: input.date,
      amount: c.amount,
      direction: "in" as const,
      accountId: input.method === "momo" ? ACCOUNT.mtn : ACCOUNT.bk,
      ledgerCode: LEDGER.saleCommission,
      departmentId: "real-estate" as const,
      method: input.method,
      description: `Sale commission – ${deal?.title ?? c.ref}`,
      counterparty: deal?.seller ?? "Seller",
      reference: input.reference.trim(),
      status: "cleared" as const,
      source: { type: "deal", id: c.sourceId },
    };
    mutate((d) => ({
      transactions: [...d.transactions, tx],
      commissions: d.commissions.map((x) =>
        x.id === c.id
          ? {
              ...x,
              status: "paid" as const,
              receivedAt: input.date,
              transactionId: tx.id,
            }
          : x,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "commission", id: c.id },
      entityRef: c.ref,
      summary: `Commission ${c.ref} received · ${fmt(c.amount)} RWF`,
    });
    return { amount: c.amount };
  });

/**
 * S18 "Adjust": a corrected commission amount waits for approval (finance manager; the CEO when
 * the finance manager asks). The shared decision path applies it (operations.decideOne).
 */
export const requestCommissionAdjustment = (
  commissionId: string,
  amount: number,
  reason: string,
) =>
  request(() => {
    const user = authorize("real-estate", "edit");
    const db = getDb();
    const c =
      db.commissions.find((x) => x.id === commissionId) ??
      notFound("Commission");
    if (c.status === "paid")
      throw new ApiError("This commission was already received; adjust it with a journal.", "conflict");
    if (c.pendingAdjustment)
      throw new ApiError("An adjustment is already waiting for approval.", "conflict");
    if (!Number.isInteger(amount) || amount < 0)
      throw new ApiError("Enter a whole amount in RWF.", "invalid");
    if (amount === c.amount)
      throw new ApiError("The new amount is the same as the current one.", "invalid");
    if (reason.trim().length < 5)
      throw new ApiError("Say why (at least 5 characters).", "invalid");
    const role = user.role === "finance-manager" ? "ceo" : "finance-manager";
    const at = nowIso();
    const step: Approval = {
      id: newId("apr"),
      createdAt: at,
      subject: { type: "commission-adjustment", id: c.id, ref: c.ref },
      title: `Commission ${c.ref}: ${fmt(c.amount)} → ${fmt(amount)} RWF`,
      amount: Math.abs(amount - c.amount),
      departmentId: "real-estate",
      requesterId: user.id,
      step: 1,
      approverRole: role,
      decision: "pending",
      comment: reason.trim(),
      dueAt: `${addDays(today(), 2)}T17:00:00+02:00`,
    };
    mutate((d) => ({
      approvals: [...d.approvals, step],
      commissions: d.commissions.map((x) =>
        x.id === c.id
          ? { ...x, pendingAdjustment: { amount, reason: reason.trim(), byId: user.id, at } }
          : x,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "commission", id: c.id },
      entityRef: c.ref,
      summary: `Asked to adjust commission ${c.ref} to ${fmt(amount)} RWF: ${reason.trim()}`,
      diff: { amount: [c.amount, amount] },
    });
    return { approverRole: role };
  });

/** Commission rules: each landlord's default rate and per-property overrides (basis points). */
export const getCommissionRules = () =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    return db.landlords
      .map((l) => ({
        landlord: l,
        properties: db.properties.filter((p) => p.landlordId === l.id),
      }))
      .sort((a, b) => a.landlord.name.localeCompare(b.landlord.name));
  });

/** Sets a landlord default (`propertyId` omitted) or a property override (`bps` null clears it). Next month's commissions use it. */
export const setCommissionRate = (
  input: { landlordId: string; propertyId?: string; bps: number | null },
) =>
  request(() => {
    const user = actor();
    if (!canEditCommissionRules(user))
      throw new ApiError("Only the finance manager or CEO can change commission rates.", "forbidden");
    const db = getDb();
    const l = db.landlords.find((x) => x.id === input.landlordId) ?? notFound("Landlord");
    const max = input.propertyId ? 3000 : 5000;
    if (input.bps !== null && (!Number.isInteger(input.bps) || input.bps < 0 || input.bps > max))
      throw new ApiError(`Rate must be between 0% and ${max / 100}%.`, "invalid");
    if (input.propertyId) {
      const p = db.properties.find((x) => x.id === input.propertyId && x.landlordId === l.id) ?? notFound("Property");
      mutate((d) => ({
        properties: d.properties.map((x) =>
          x.id === p.id
            ? input.bps === null
              ? { ...x, commissionBps: undefined }
              : { ...x, commissionBps: input.bps }
            : x,
        ),
      }));
      audit({
        action: "update",
        risk: "medium",
        entity: { type: "property", id: p.id },
        entityRef: p.name,
        summary: input.bps === null ? `Commission for ${p.name} follows ${l.name}'s default` : `Commission for ${p.name} set to ${input.bps / 100}%`,
        diff: { commissionBps: [p.commissionBps ?? null, input.bps] },
      });
      return { ok: true };
    }
    if (input.bps === null) throw new ApiError("Enter a rate.", "invalid");
    mutate((d) => ({
      landlords: d.landlords.map((x) => (x.id === l.id ? { ...x, commissionBps: input.bps! } : x)),
    }));
    audit({
      action: "update",
      risk: "medium",
      entity: { type: "landlord", id: l.id },
      entityRef: l.name,
      summary: `Default commission for ${l.name} set to ${input.bps / 100}%`,
      diff: { commissionBps: [l.commissionBps, input.bps] },
    });
    return { ok: true };
  });

// ───────────── S17 maintenance ─────────────

const ticketView = (db: ReturnType<typeof getDb>, t: MaintenanceTicket) => {
  const property = db.properties.find((p) => p.id === t.propertyId)!;
  return {
    ticket: t,
    property,
    landlord: db.landlords.find((l) => l.id === property.landlordId),
    unit: db.units.find((u) => u.id === t.unitId),
    assignee: db.users.find((u) => u.id === t.assigneeId),
    requisition: db.requisitions.find((r) => r.id === t.requisitionId),
    sla: ticketSla(t),
  };
};
export type TicketView = ReturnType<typeof ticketView>;

export const listTickets = () =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    return {
      tickets: db.maintenance.map((t) => ticketView(db, t)),
      kpis: maintenanceKpis(db),
      people: db.users
        .filter(
          (u) =>
            u.status === "active" &&
            (u.department === "real-estate" || u.role === "ceo"),
        )
        .map((u) => ({ id: u.id, name: u.name })),
    };
  });

export const getTicket = (ref: string) =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const t = db.maintenance.find((m) => m.ref === ref) ?? notFound("Ticket");
    const lease = t.unitId
      ? db.leases.find((l) => l.unitId === t.unitId && isActiveLease(l))
      : undefined;
    return {
      ...ticketView(db, t),
      tenant: lease && db.tenants.find((x) => x.id === lease.tenantId),
      limit: MAINTENANCE_LIMIT,
    };
  });

export type IssueInput = {
  propertyId: string;
  unitId?: string;
  category: NonNullable<MaintenanceTicket["category"]>;
  priority: MaintenanceTicket["priority"];
  title: string;
  description?: string;
  reportedBy?: string;
  estCost?: number;
  status?: "open" | "assigned";
  assigneeId?: string;
};
const SLA_DAYS = { urgent: 1, high: 3, medium: 7, low: 14 } as const;
export const reportIssue = (input: IssueInput) =>
  request(() => {
    const user = authorize("real-estate", "create", RE_DEPT);
    const db = getDb();
    const first = Object.values(issueErrors(input))[0];
    if (first) throw new ApiError(first, "invalid");
    const property =
      db.properties.find((p) => p.id === input.propertyId) ??
      notFound("Property");
    if (
      input.unitId &&
      !db.units.some(
        (u) => u.id === input.unitId && u.propertyId === property.id,
      )
    )
      throw new ApiError("That unit isn't in this property.", "invalid");
    const t: MaintenanceTicket = {
      id: newId("mt"),
      ref: nextRef(db.maintenance, "MT"),
      createdAt: nowIso(),
      createdBy: user.id,
      propertyId: property.id,
      ...(input.unitId && { unitId: input.unitId }),
      title: input.title.trim(),
      description: input.description?.trim() ?? "",
      category: input.category,
      priority: input.priority,
      status: input.assigneeId ? "assigned" : "open",
      ...(input.assigneeId && { assigneeId: input.assigneeId }),
      ...(input.estCost && { estCost: input.estCost }),
      ...(input.reportedBy?.trim() && { reportedBy: input.reportedBy.trim() }),
      reportedAt: nowIso(),
      dueAt: addDays(today(), SLA_DAYS[input.priority]),
    };
    mutate((d) => ({ maintenance: [...d.maintenance, t] }));
    const unit = db.units.find((u) => u.id === input.unitId);
    audit({
      action: "create",
      entity: { type: "maintenance", id: t.id },
      entityRef: t.ref,
      summary: `Reported ${t.title} · ${property.name}${unit ? ` ${unit.label}` : ""}`,
    });
    return {
      ticket: t,
      where: `${property.name}${unit ? ` ${unit.label}` : ""}`,
    };
  });

export type TicketPatch = Partial<
  Pick<
    MaintenanceTicket,
    "priority" | "vendor" | "estCost" | "description" | "category"
  >
> & { assigneeId?: string | null };
/** Edits a ticket; assigning someone moves a reported ticket to Assigned. Returns the previous values for Undo. */
export const updateTicket = (id: string, patch: TicketPatch) =>
  request(() => {
    authorize("real-estate", "edit", RE_DEPT);
    const db = getDb();
    const t = db.maintenance.find((m) => m.id === id) ?? notFound("Ticket");
    if (t.status === "done" || t.status === "cancelled")
      throw new ApiError("This ticket is closed.", "conflict");
    if (
      patch.estCost !== undefined &&
      (!Number.isInteger(patch.estCost) || patch.estCost < 0)
    )
      throw new ApiError("Enter the estimate in whole RWF.", "invalid");
    const { assigneeId, ...rest } = patch;
    const next: MaintenanceTicket = { ...t, ...rest };
    if (assigneeId === null) {
      delete next.assigneeId;
      if (t.status === "assigned") next.status = "open";
    } else if (assigneeId) {
      if (!db.users.some((u) => u.id === assigneeId)) notFound("Person");
      next.assigneeId = assigneeId;
      if (t.status === "open") next.status = "assigned";
    }
    if (patch.priority && patch.priority !== t.priority)
      next.dueAt = addDays(t.reportedAt.slice(0, 10), SLA_DAYS[patch.priority]);
    mutate((d) => ({
      maintenance: d.maintenance.map((m) => (m.id === id ? next : m)),
    }));
    const who = assigneeId
      ? db.users.find((u) => u.id === assigneeId)?.name
      : undefined;
    audit({
      action: "update",
      entity: { type: "maintenance", id },
      entityRef: t.ref,
      summary: who ? `Assigned ${t.ref} to ${who}` : `Updated ${t.ref}`,
      ...(next.status !== t.status && {
        diff: { status: [t.status, next.status] },
      }),
    });
    return { before: t, after: next, assigneeName: who };
  });

/** Undo for assign / move: puts the ticket back exactly as it was. */
export const restoreTicket = (before: MaintenanceTicket) =>
  request(() => {
    authorize("real-estate", "edit", RE_DEPT);
    mutate((d) => ({
      maintenance: d.maintenance.map((m) => (m.id === before.id ? before : m)),
    }));
  });

/** Board moves other than closing. In progress needs an assignee; Done goes through closeTicket. */
export const moveTicket = (
  id: string,
  status: "open" | "assigned" | "in-progress" | "cancelled",
) =>
  request(() => {
    authorize("real-estate", "edit", RE_DEPT);
    const db = getDb();
    const t = db.maintenance.find((m) => m.id === id) ?? notFound("Ticket");
    if (t.status === "done" || t.status === "cancelled")
      throw new ApiError("This ticket is closed.", "conflict");
    if ((status === "assigned" || status === "in-progress") && !t.assigneeId)
      throw new ApiError(
        status === "in-progress"
          ? "Assign someone before moving to In progress."
          : "Choose who will fix it.",
        "invalid",
      );
    const next: MaintenanceTicket = {
      ...t,
      status,
      ...(status === "open" && { assigneeId: undefined }),
    };
    if (status === "open") delete next.assigneeId;
    mutate((d) => ({
      maintenance: d.maintenance.map((m) => (m.id === id ? next : m)),
    }));
    audit({
      action: "update",
      entity: { type: "maintenance", id },
      entityRef: t.ref,
      summary: `Moved ${t.ref} to ${status}`,
      diff: { status: [t.status, status] },
    });
    return { before: t };
  });

export type CloseInput = {
  cost: number;
  chargeTo: NonNullable<MaintenanceTicket["chargeTo"]>;
  vendor?: string;
  note?: string;
};
/**
 * Closes a ticket with its actual cost. A vendor cost becomes an approved bill for Finance to pay;
 * a cost charged to the landlord is deducted on that month's statement (derived from the ticket).
 */
export const closeTicket = (id: string, input: CloseInput) =>
  request(() => {
    const user = authorize("real-estate", "edit", RE_DEPT);
    const db = getDb();
    const t = db.maintenance.find((m) => m.id === id) ?? notFound("Ticket");
    if (t.status === "done" || t.status === "cancelled")
      throw new ApiError("This ticket is already closed.", "conflict");
    if (!Number.isInteger(input.cost) || input.cost < 0)
      throw new ApiError("Enter the actual cost (0 if free).", "invalid");
    if (
      input.cost > MAINTENANCE_LIMIT &&
      !db.requisitions.some(
        (r) =>
          r.id === t.requisitionId &&
          (r.status === "approved" ||
            r.status === "paid" ||
            r.status === "receipts-submitted" ||
            r.status === "reconciled"),
      )
    )
      throw new ApiError(
        `Cost is over the ${fmt(MAINTENANCE_LIMIT)} RWF limit. Get the requisition approved first.`,
        "forbidden",
      );
    const property = db.properties.find((p) => p.id === t.propertyId)!;
    const landlord = db.landlords.find((l) => l.id === property.landlordId);
    const unit = db.units.find((u) => u.id === t.unitId);
    const vendor = input.vendor?.trim() || t.vendor;
    const billId =
      input.cost > 0 && vendor && !t.requisitionId ? newId("bill") : undefined;
    const next: MaintenanceTicket = {
      ...t,
      status: "done",
      resolvedAt: nowIso(),
      cost: input.cost,
      chargeTo: input.chargeTo,
      ...(vendor && { vendor }),
      ...(billId && { billId }),
    };
    mutate((d) => ({
      maintenance: d.maintenance.map((m) => (m.id === id ? next : m)),
      ...(billId && {
        bills: [
          ...d.bills,
          {
            id: billId,
            ref: nextRef(d.bills, "BILL"),
            createdAt: nowIso(),
            createdBy: user.id,
            supplierName: vendor!,
            departmentId: "real-estate" as const,
            ledgerCode: LEDGER.repairs,
            description: `${t.title} – ${property.name}${unit ? ` ${unit.label}` : ""}`,
            net: input.cost,
            vat: 0,
            withholding: 0,
            billDate: today(),
            dueDate: addDays(today(), 14),
            status: "approved" as const,
            source: { type: "maintenance", id: t.id },
          },
        ],
      }),
    }));
    const posted = input.chargeTo === "landlord" && input.cost > 0 && landlord;
    audit({
      action: "update",
      entity: { type: "maintenance", id },
      entityRef: t.ref,
      summary: `Closed ${t.ref} · ${fmt(input.cost)} RWF${posted ? ` posted to ${landlord.name}'s statement` : ""}`,
      diff: { status: [t.status, "done"] },
    });
    return {
      ticket: next,
      landlord: posted ? landlord : undefined,
      period: periodOf(today()),
    };
  });

/** Over-limit estimate: raises a requisition (REQ-…) linked to the ticket and routes it for approval. */
export const requestTicketApproval = (id: string) =>
  request(() => {
    const user = authorize("requisitions", "create", RE_DEPT);
    const db = getDb();
    const t = db.maintenance.find((m) => m.id === id) ?? notFound("Ticket");
    if (t.requisitionId)
      throw new ApiError(
        "An approval request already exists for this ticket.",
        "conflict",
      );
    if (!t.estCost) throw new ApiError("Add a cost estimate first.", "invalid");
    const property = db.properties.find((p) => p.id === t.propertyId)!;
    const r: Requisition = {
      id: newId("req"),
      ref: nextRef(db.requisitions, "REQ"),
      createdAt: nowIso(),
      createdBy: user.id,
      requesterId: user.id,
      title: `${t.title} – ${property.name}`,
      purpose: `Repair for maintenance ticket ${t.ref}.`,
      departmentId: "real-estate",
      category: LEDGER.repairs,
      items: [{ description: t.title, qty: 1, unitPrice: t.estCost }],
      payee: { name: t.vendor ?? "Vendor to confirm" },
      link: { type: "maintenance", id: t.id },
      neededBy: t.dueAt ?? addDays(today(), 7),
      status: "pending-approval",
      submittedAt: nowIso(),
    };
    const amount = requisitionTotal(r);
    const route = resolveApprovalRoute({
      subject: "requisition",
      amount,
      department: "real-estate",
      requesterRole: user.role,
    }, getDb().approvalRules);
    const steps: Approval[] = route.map((role, i) => ({
      id: newId("apr"),
      createdAt: nowIso(),
      subject: { type: "requisition", id: r.id, ref: r.ref },
      title: r.title,
      amount,
      departmentId: "real-estate",
      requesterId: user.id,
      step: i + 1,
      approverRole: role,
      decision: "pending",
      dueAt: `${addDays(today(), 2 + i)}T17:00:00+02:00`,
    }));
    mutate((d) => ({
      requisitions: [
        ...d.requisitions,
        {
          ...r,
          ...(route.length
            ? {}
            : { status: "approved" as const, approvedAmount: amount }),
        },
      ],
      approvals: [...d.approvals, ...steps],
      maintenance: d.maintenance.map((m) =>
        m.id === id ? { ...m, requisitionId: r.id } : m,
      ),
    }));
    audit({
      action: "create",
      entity: { type: "requisition", id: r.id },
      entityRef: r.ref,
      summary: `Requested approval for ${t.ref} (${fmt(amount)} RWF)`,
    });
    return { ref: r.ref, route };
  });

// ───────────── S18 sales pipeline ─────────────

const dealView = (db: ReturnType<typeof getDb>, d: Deal) => ({
  deal: d,
  owner: db.users.find((u) => u.id === d.ownerId),
  commission: db.commissions.find(
    (c) => c.source === "sale" && c.sourceId === d.id,
  ),
});
export type DealView = ReturnType<typeof dealView>;

export const listSales = () =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    return {
      deals: db.deals.map((d) => dealView(db, d)),
      kpis: pipelineKpis(db),
    };
  });

export const getDeal = (ref: string) =>
  request(() => {
    authorize("real-estate", "view");
    const db = getDb();
    const d = db.deals.find((x) => x.ref === ref) ?? notFound("Sale");
    return {
      ...dealView(db, d),
      receipts: db.transactions.filter((t) => t.source?.type === "deal" && t.source.id === d.id).map((t) => ({ id: t.id, ref: t.ref, date: t.date, amount: t.amount })),
      activity: db.auditEvents
        .filter((e) => e.entity.id === d.id)
        .sort((a, b) => b.at.localeCompare(a.at)),
    };
  });

/** Stage move with its guard (dealMoveError). Completing creates the commission (outstanding). */
export const moveDealStage = (
  id: string,
  to: DealStage,
  input: DealMoveInput = {},
) =>
  request(() => {
    const user = authorize("real-estate", "edit", RE_DEPT);
    const db = getDb();
    const d = db.deals.find((x) => x.id === id) ?? notFound("Sale");
    const err = dealMoveError(d, to, input);
    if (err)
      throw new ApiError(
        err,
        err.startsWith("Buyer still owes") ? "conflict" : "invalid",
      );
    const next: Deal = { ...d, stage: to, stageEnteredAt: today() };
    if (to === "offer")
      Object.assign(next, {
        buyer: (input.buyer ?? d.buyer)!.trim(),
        offer: { amount: input.offerAmount!, expiresOn: input.offerExpires! },
      });
    if (to === "listed") {
      delete next.offer;
      delete next.withdrawnReason;
      if (d.stage === "offer") delete next.buyer;
    }
    if (to === "under-contract")
      Object.assign(next, {
        agreedPrice: input.agreedPrice!,
        agreementDocument: input.agreementDocument ?? d.agreementDocument,
      });
    if (to === "withdrawn")
      Object.assign(next, { withdrawnReason: input.reason!.trim() });
    let created: Commission | undefined;
    if (to === "completed") {
      Object.assign(next, {
        closedAt: today(),
        titleTransferOn: input.titleTransferOn!,
      });
      const basis = d.agreedPrice ?? d.price;
      created = {
        id: newId("com"),
        ref: nextRef(db.commissions, "COM"),
        createdAt: nowIso(),
        createdBy: user.id,
        landlordId: db.landlords.find((l) => l.name === d.seller)?.id,
        propertyId: d.propertyId,
        source: "sale",
        sourceId: d.id,
        period: periodOf(today()),
        basis,
        rateBps: d.commissionBps,
        amount: commission(basis, d.commissionBps),
        status: "earned",
      };
    }
    mutate((x) => ({
      deals: x.deals.map((y) => (y.id === id ? next : y)),
      ...(created && { commissions: [...x.commissions, created] }),
    }));
    audit({
      action: "update",
      entity: { type: "deal", id },
      entityRef: d.ref,
      summary: `Moved ${d.title} to ${STAGE_NAME[to]}`,
      diff: { stage: [d.stage, to] },
    });
    return { deal: next, commission: created };
  });

/**
 * Money from the buyer toward the agreed price. It is held for the seller, so it posts to the
 * books as a liability (2610 Buyer funds held), not PEC income; the transaction is the receipt.
 */
export const recordBuyerPayment = (
  id: string,
  amount: number,
  reference: string,
  method: PaymentMethod = "bank",
  _accountId?: string,
) =>
  request(() => {
    const user = authorize("real-estate", "edit", RE_DEPT);
    const db = getDb();
    const d = db.deals.find((x) => x.id === id) ?? notFound("Sale");
    if (d.stage !== "under-contract")
      throw new ApiError(
        "Buyer payments are recorded once the sale is under contract.",
        "conflict",
      );
    const owed = (d.agreedPrice ?? d.price) - d.paid;
    if (!Number.isInteger(amount) || amount <= 0)
      throw new ApiError("Enter an amount above 0.", "invalid");
    if (amount > owed)
      throw new ApiError(
        `Amount can't be more than the ${fmt(owed)} RWF still owed.`,
        "invalid",
      );
    const tx = {
      id: newId("tx"),
      ref: txRef(db.transactions),
      createdAt: nowIso(),
      createdBy: user.id,
      date: today(),
      amount,
      direction: "in" as const,
      accountId: accountForMethod(method),
      ledgerCode: LEDGER.buyerFunds,
      departmentId: "real-estate" as const,
      method,
      description: `Buyer payment – ${d.title}`,
      counterparty: d.buyer ?? "Buyer",
      reference: reference.trim() || d.ref,
      status: "cleared" as const,
      source: { type: "deal", id },
    };
    mutate((x) => ({
      deals: x.deals.map((y) =>
        y.id === id ? { ...y, paid: y.paid + amount } : y,
      ),
      transactions: [...x.transactions, tx],
    }));
    audit({
      action: "update",
      entity: { type: "deal", id },
      entityRef: d.ref,
      summary: `Buyer paid ${fmt(amount)} RWF${reference.trim() ? ` (${reference.trim()})` : ""} · ${tx.ref}`,
    });
    return { paid: d.paid + amount, owed: owed - amount, receipt: tx.ref };
  });

export type ListingInput = {
  title: string;
  kind: Deal["kind"];
  location: string;
  seller: string;
  price: number;
  commissionPct: number;
  upi?: string;
  sizeSqm?: number;
};
export const createListing = (input: ListingInput) =>
  request(() => {
    const user = authorize("real-estate", "create", RE_DEPT);
    const db = getDb();
    const first = Object.values(listingErrors(input))[0];
    if (first) throw new ApiError(first, "invalid");
    const d: Deal = {
      id: newId("deal"),
      ref: nextRef(db.deals, "SAL"),
      createdAt: nowIso(),
      createdBy: user.id,
      title: input.title.trim(),
      kind: input.kind,
      location: input.location.trim(),
      seller: input.seller.trim(),
      stage: "listed",
      stageEnteredAt: today(),
      price: input.price,
      commissionBps: Math.round(input.commissionPct * 100),
      paid: 0,
      viewings: 0,
      ownerId: user.id,
      expectedCloseDate: addDays(today(), 90),
      ...(input.upi?.trim() && { upi: input.upi.trim() }),
      ...(input.sizeSqm && { sizeSqm: input.sizeSqm }),
    };
    mutate((x) => ({ deals: [...x.deals, d] }));
    audit({
      action: "create",
      entity: { type: "deal", id: d.id },
      entityRef: d.ref,
      summary: `Listed ${d.title} for ${fmt(d.price)} RWF`,
    });
    return d;
  });

export type TenancyTab = "all" | "active" | "overdue" | "ending" | "upcoming" | "ended";
export const pageTenancies = async (p: { q?: string; tab?: TenancyTab; property?: string; sort?: string; cursor?: string; limit?: number }) => {
  const rows = await listTenancies();
  const running = (r: (typeof rows)[number]) => r.status !== "ended" && r.status !== "upcoming";
  const tabs: Record<TenancyTab, (r: (typeof rows)[number]) => boolean> = {
    all: () => true,
    active: running,
    overdue: (r) => r.status === "overdue" || r.status === "partial",
    ending: (r) => r.status === "ending" || r.status === "notice",
    upcoming: (r) => r.status === "upcoming",
    ended: (r) => r.status === "ended",
  };
  const digits = (p.q ?? "").replace(/\D/g, "");
  const base = rows.filter(
    (r) =>
      picked(p.property, r.property.slug) &&
      (matches(p.q, r.tenant.name, r.unit.label, r.property.name, r.lease.ref) || (digits.length >= 3 && (r.tenant.contact.phone ?? "").replace(/\D/g, "").includes(digits))),
  );
  const live = rows.filter(running);
  const overdue = rows.filter(tabs.overdue);
  return {
    ...paged(
      base.filter(tabs[p.tab ?? "all"]),
      p,
      // Running leases soonest first, ended ones last.
      { period: (r) => `${r.status === "ended" ? 1 : 0}${r.lease.end}`, tenant: (r) => r.tenant.name, unit: (r) => `${r.property.name} ${r.unit.label}`, rent: (r) => r.lease.rent, owed: (r) => r.owed, status: (r) => r.status },
      "period",
    ),
    counts: Object.fromEntries(Object.entries(tabs).map(([k, f]) => [k, base.filter(f).length])) as Record<TenancyTab, number>,
    summary: {
      leases: rows.length,
      running: live.length,
      upcoming: rows.filter(tabs.upcoming).length,
      overdue: { count: overdue.length, amount: overdue.reduce((s, r) => s + r.overdue, 0) },
      ending: rows.filter(tabs.ending).length,
      notice: rows.filter((r) => r.status === "notice").length,
      deposit: live.reduce((s, r) => s + r.deposit, 0),
      properties: [...new Map(rows.map((r) => [r.property.slug, r.property.name]))].map(([slug, name]) => ({ slug, name })).sort((a, b) => a.name.localeCompare(b.name)),
    },
  };
};

export const pageLandlordSummaries = async (p: { q?: string; sort?: string; cursor?: string; limit?: number }) => {
  const found = (await listLandlordSummaries()).filter((r) => matches(p.q, r.landlord.name));
  return paged(found, p, { name: (r) => r.landlord.name, props: (r) => r.properties.length, units: (r) => r.occupied / Math.max(1, r.units), collected: (r) => r.current.collected, owed: (r) => r.last.remaining, day: (r) => r.landlord.paymentDay }, "name");
};
