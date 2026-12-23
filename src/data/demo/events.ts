import { matches, paged, picked } from "./paging.ts";
import type {
  Approval,
  CheckIn,
  Document,
  Event,
  EventBudgetLine,
  PaymentMethod,
  Ticket,
  TicketSale,
  TicketType,
} from "../../domain/index.ts";
import { REFUND_THRESHOLD, resolveApprovalRoute } from "../../domain/rules.ts";
import { addDays, at, kigaliDate, now, nowIso, today } from "../clock.ts";
import { getDb, mutate, nextRef } from "../db.ts";
import {
  BUDGET_LABEL,
  canClose,
  channelBreakdown,
  checkInVerdict,
  closeChecklist,
  dailyTicketSales,
  doorCounter,
  eventAlert,
  eventCosts,
  eventMoney,
  eventSummary,
  orderView,
  salesPace,
  shiftSummary,
  slugFor,
  type VerdictResult,
} from "../selectors/events.ts";
import { ACCOUNT, accountForMethod, LEDGER } from "../seed/ledger.ts";
import {
  ApiError,
  audit,
  authorize,
  newId,
  notFound,
  request,
} from "./client.ts";
import { periodRange, BUDGET_CATEGORIES } from "../rules/events.ts";
export { periodRange, BUDGET_CATEGORIES };

const EV = { department: "events" as const };
const bySlug = (slug: string) =>
  getDb().events.find((e) => e.slug === slug) ?? notFound("Event");
const typesOf = (eventId: string) =>
  getDb()
    .ticketTypes.filter((t) => t.eventId === eventId)
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
const nameOf = (id?: string) => getDb().users.find((u) => u.id === id)?.name;

export const listEvents = () =>
  request(() => {
    authorize("events", "view");
    const db = getDb();
    return db.events
      .map((e) => {
        const summary = eventSummary(db, e.id);
        return {
          event: e,
          summary,
          alert: eventAlert(db, e, today(), summary),
          ticketTypes: typesOf(e.id),
          contractPending: db.contracts.some(
            (c) =>
              c.parties.some(
                (p) => p.link?.type === "event" && p.link.id === e.id,
              ) && c.status === "pending-approval",
          ),
        };
      })
      .sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt));
  });
export type EventRow = Awaited<ReturnType<typeof listEvents>>[number];

export type OverviewGrain = "month" | "quarter" | "year";

/** S19: KPIs, daily sales, upcoming events, events in the period, budget vs actual, actions, channels. */
export const getEventsOverview = (date: string, grain: OverviewGrain) =>
  request(() => {
    const user = authorize("events", "view");
    const db = getDb();
    const { from, to, label } = periodRange(date, grain);
    const span = Date.parse(to) - Date.parse(from) + 86_400_000;
    const prev = {
      from: kigaliDate(new Date(Date.parse(from) - span)),
      to: addDays(from, -1),
    };
    const inRange = (d: string, r: { from: string; to: string }) =>
      d >= r.from && d <= r.to;
    const sales = db.ticketSales.filter(
      (s) => s.status === "paid" && inRange(kigaliDate(s.soldAt), { from, to }),
    );
    const prevSales = db.ticketSales.filter(
      (s) => s.status === "paid" && inRange(kigaliDate(s.soldAt), prev),
    );
    const revenue = sales.reduce((n, s) => n + s.total, 0);
    const prevRevenue = prevSales.reduce((n, s) => n + s.total, 0);
    const tickets = sales.reduce((n, s) => n + s.qty, 0);
    const events = db.events.filter(
      (e) =>
        inRange(kigaliDate(e.startsAt), { from, to }) &&
        e.status !== "cancelled",
    );
    const rows = events.map((e) => {
      const summary = eventSummary(db, e.id);
      return {
        event: e,
        summary,
        alert: eventAlert(db, e, today(), summary),
        money: eventMoney(db, e.id, today()),
        missingReceipts: eventCosts(db, e.id).reduce(
          (n, c) => n + c.missingReceipts.length,
          0,
        ),
      };
    });
    const available = rows.reduce((n, r) => n + r.summary.capacity, 0);
    const soldForEvents = rows.reduce((n, r) => n + r.summary.sold, 0);
    const budget = rows.reduce((n, r) => n + r.summary.budget, 0);
    const cost = rows.reduce((n, r) => n + r.summary.cost, 0);
    const net = rows.reduce(
      (n, r) => n + r.money.totalIncome - r.money.spent,
      0,
    );
    // Budget vs actual per category across the period's events.
    const cats = new Map<
      EventBudgetLine["category"],
      { label: string; budget: number; actual: number }
    >();
    for (const r of rows)
      for (const c of r.money.costs) {
        const x = cats.get(c.category) ?? {
          label: c.label,
          budget: 0,
          actual: 0,
        };
        x.budget += c.budget;
        x.actual += c.actual;
        cats.set(c.category, x);
      }
    const last = db.events
      .filter((e) => e.endsAt <= nowIso() && e.status !== "cancelled")
      .sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0];
    const lastSummary = last ? eventSummary(db, last.id) : undefined;
    const upcoming = db.events
      .filter(
        (e) =>
          e.startsAt >= nowIso() &&
          ["on-sale", "planning", "postponed"].includes(e.status),
      )
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .slice(0, 5)
      .map((e) => {
        const summary = eventSummary(db, e.id);
        return {
          event: e,
          summary,
          alert: eventAlert(db, e, today(), summary),
        };
      });
    // Needs your action: slow sales, contracts waiting, approvals, missing receipts.
    const actions: {
      id: string;
      kind: "slow" | "contract" | "approval" | "receipt" | "close";
      text: string;
      href: string;
      verb: string;
      billId?: string;
    }[] = [];
    for (const r of db.events.map((e) => ({
      e,
      a: eventAlert(db, e, today()),
    }))) {
      if (r.a?.kind === "slow-sales")
        actions.push({
          id: `slow-${r.e.id}`,
          kind: "slow",
          text: `${r.e.name} sales are ${r.a.text}`,
          href: `/events/${r.e.slug}/sales`,
          verb: "Boost",
        });
      if (r.e.status === "completed")
        actions.push({
          id: `close-${r.e.id}`,
          kind: "close",
          text: `${r.e.name} ended — close it to lock the figures`,
          href: `/events/${r.e.slug}/report`,
          verb: "Close",
        });
    }
    for (const c of db.contracts.filter(
      (c) => c.departmentId === "events" && c.status === "pending-approval",
    ))
      actions.push({
        id: `ctr-${c.id}`,
        kind: "contract",
        text: `${c.title} awaiting approval`,
        href: `/contracts/${c.ref}`,
        verb: "View",
      });
    const openApprovals = db.approvals.filter(
      (a) => a.departmentId === "events" && a.decision === "pending",
    );
    if (openApprovals.length)
      actions.push({
        id: "approvals",
        kind: "approval",
        text: `${openApprovals.length} event approval${openApprovals.length === 1 ? "" : "s"} waiting · ${openApprovals.reduce((n, a) => n + a.amount, 0).toLocaleString("en-US")} RWF`,
        href: "/approvals?module=events",
        verb: "Approve",
      });
    for (const e of db.events.filter((e) => e.status === "completed")) {
      const miss = eventCosts(db, e.id).flatMap((c) => c.missingReceipts);
      if (miss.length)
        actions.push({
          id: `rcpt-${e.id}`,
          kind: "receipt",
          text: `Receipt missing for ${e.name} · ${miss[0]!.vendor}`,
          href: `/events/${e.slug}/report`,
          verb: "Remind",
          billId: miss[0]!.billId,
        });
    }
    const days =
      grain === "month"
        ? dailyTicketSales(db, from, to < today() ? to : today())
        : [];
    // Quarter/year: weekly buckets keep the chart readable.
    const series =
      grain === "month"
        ? days
        : (() => {
            const all = dailyTicketSales(db, from, to < today() ? to : today());
            const out: typeof all = [];
            for (let i = 0; i < all.length; i += 7) {
              const chunk = all.slice(i, i + 7);
              out.push(
                chunk.reduce(
                  (a, d) => ({
                    date: a.date,
                    vip: a.vip + d.vip,
                    regular: a.regular + d.regular,
                    early: a.early + d.early,
                    amount: a.amount + d.amount,
                    total: a.total + d.total,
                  }),
                  {
                    ...chunk[0]!,
                    vip: 0,
                    regular: 0,
                    early: 0,
                    amount: 0,
                    total: 0,
                  },
                ),
              );
            }
            return out;
          })();
    const target = available
      ? Math.round(available / Math.max(1, series.length))
      : 0;
    return {
      label,
      from,
      to,
      user: user.id,
      kpis: {
        revenue,
        prevRevenue,
        revenueTrend: series.map((d) => d.amount),
        tickets,
        available,
        soldForEvents,
        cost,
        budget,
        net,
        netTrend: series.map((d) => d.amount),
        lastEvent:
          last && lastSummary
            ? {
                event: last,
                rate: lastSummary.checkInRate,
                checkedIn: lastSummary.checkedIn,
                sold: lastSummary.sold,
              }
            : undefined,
      },
      series,
      target,
      upcoming,
      rows,
      budgetLines: [...cats.values()],
      actions,
      channels: channelBreakdown(sales),
    };
  });

/** Everything the event page and its tabs need. */
export const getEvent = (slug: string) =>
  request(() => {
    authorize("events", "view");
    const db = getDb();
    const event = bySlug(slug);
    const summary = eventSummary(db, event.id);
    const docs = db.documents.filter(
      (d) =>
        (d.link?.type === "event" && d.link.id === event.id) ||
        (d.link?.type === "bill" &&
          db.bills.some(
            (b) => b.id === d.link!.id && b.source?.id === event.id,
          )),
    );
    return {
      event,
      summary,
      ticketTypes: typesOf(event.id),
      alert: eventAlert(db, event, today(), summary),
      tasks: db.eventTasks
        .filter((t) => t.eventId === event.id)
        .sort((a, b) => a.due.localeCompare(b.due)),
      budget: db.eventBudgetLines.filter((b) => b.eventId === event.id),
      money: eventMoney(db, event.id, today()),
      pace: salesPace(db, event.id, today()),
      team: event.team
        .map((id) => db.users.find((u) => u.id === id))
        .filter((u): u is NonNullable<typeof u> => Boolean(u)),
      organizer: nameOf(event.organizerId),
      documents: docs.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)),
      bills: db.bills.filter(
        (b) => b.source?.type === "event" && b.source.id === event.id,
      ),
      refundApproval: db.approvals.find(
        (a) => a.subject.type === "refund" && a.subject.id === event.id,
      ),
    };
  });
export type EventDetail = Awaited<ReturnType<typeof getEvent>>;

export const listEventSales = (slug: string) =>
  request(() => {
    authorize("events", "view");
    const db = getDb();
    const event = bySlug(slug);
    const tt = new Map(db.ticketTypes.map((t) => [t.id, t]));
    return db.ticketSales
      .filter((s) => s.eventId === event.id)
      .map((s) => ({
        sale: s,
        ticketType: tt.get(s.ticketTypeId)!,
        seller: nameOf(s.sellerId),
      }))
      .sort((a, b) => b.sale.soldAt.localeCompare(a.sale.soldAt));
  });
export type SaleRow = Awaited<ReturnType<typeof listEventSales>>[number];

export const listAttendees = (slug: string) =>
  request(() => {
    authorize("events", "view");
    const db = getDb();
    const event = bySlug(slug);
    const tt = new Map(db.ticketTypes.map((t) => [t.id, t]));
    const sales = new Map(
      db.ticketSales
        .filter((s) => s.eventId === event.id)
        .map((s) => [s.id, s]),
    );
    const checks = new Map(
      db.checkIns
        .filter((c) => c.eventId === event.id)
        .map((c) => [c.ticketId, c]),
    );
    return db.tickets
      .filter((t) => t.eventId === event.id)
      .map((t) => ({
        ticket: t,
        ticketType: tt.get(t.ticketTypeId)!,
        sale: sales.get(t.saleId)!,
        checkIn: checks.get(t.id),
      }));
  });
export type AttendeeRow = Awaited<ReturnType<typeof listAttendees>>[number];

export const getEventHistory = (slug: string) =>
  request(() => {
    authorize("events", "view");
    const db = getDb();
    const event = bySlug(slug);
    const ids = new Set([
      event.id,
      ...db.ticketSales.filter((s) => s.eventId === event.id).map((s) => s.id),
      ...db.eventTasks.filter((t) => t.eventId === event.id).map((t) => t.id),
    ]);
    return db.auditEvents
      .filter((a) => ids.has(a.entity.id))
      .sort((a, b) => b.at.localeCompare(a.at))
      .map((a) => ({ ...a, actor: nameOf(a.actorId) ?? "System" }));
  });

export const getEventReport = (slug: string) =>
  request(() => {
    authorize("events", "view");
    const db = getDb();
    const event = bySlug(slug);
    const summary = eventSummary(db, event.id);
    return {
      event,
      summary,
      ticketTypes: typesOf(event.id),
      organizer: nameOf(event.organizerId),
      closedBy: nameOf(event.closedBy),
      money: eventMoney(db, event.id, today()),
      checklist: closeChecklist(db, event.id, now()),
      channels: channelBreakdown(
        db.ticketSales.filter((s) => s.eventId === event.id),
      ),
      pace: salesPace(db, event.id, today()),
      lessons: (event.lessons ?? []).map((l) => ({
        ...l,
        author: nameOf(l.authorId) ?? "Someone",
      })),
      vat: (() => {
        const gross = summary.revenue;
        return Math.round((gross * 18) / 118);
      })(),
    };
  });
export type EventReport = Awaited<ReturnType<typeof getEventReport>>;

// ── Setup wizard (S21) ─────────────────────────────────────────────

export type CategoryInput = {
  id?: string;
  name: string;
  price: number;
  quantity: number;
  salesStart: string;
  salesEnd: string;
  perks?: string;
  description?: string;
  maxPerOrder?: number;
  inviteOnly?: boolean;
  gate?: string;
};
export type BasicsInput = {
  name: string;
  type: Event["type"];
  venue: string;
  date: string;
  time: string;
  endTime: string;
  capacity: number;
  description?: string;
};

export const createEventDraft = (b: BasicsInput) =>
  request(() => {
    const user = authorize("events", "create", EV);
    const db = getDb();
    if (b.name.trim().length < 3)
      throw new ApiError(
        "Give the event a name of at least 3 letters.",
        "invalid",
      );
    if (b.date < today())
      throw new ApiError("Pick today or a later date.", "invalid");
    const slug = slugFor(
      b.name,
      db.events.map((e) => e.slug),
    );
    const event: Event = {
      id: newId("evt"),
      slug,
      ref: nextRef(db.events.filter((e) => e.ref) as { ref: string }[], "EVT"),
      createdAt: nowIso(),
      createdBy: user.id,
      name: b.name.trim(),
      type: b.type,
      description: b.description ?? "",
      venue: b.venue.trim(),
      startsAt: at(b.date, b.time),
      endsAt: at(b.date, b.endTime),
      organizerId: user.id,
      team: [user.id],
      capacity: b.capacity,
      expectedAttendance: Math.round(b.capacity * 0.85),
      status: "planning",
      poster: "",
      gates: ["Gate 1", "Gate 2"],
      checkout: {
        collectPhone: true,
        refundsUntilHours: 48,
        comps: 30,
        showRemaining: false,
      },
    };
    mutate((d) => ({ events: [...d.events, event] }));
    audit({
      action: "create",
      entity: { type: "event", id: event.id },
      entityRef: event.name,
      summary: `Created draft event ${event.name}`,
    });
    return event;
  });

/** Saves one wizard step. Categories with tickets sold can't be removed or cut below sales. */
export const saveEventSetup = (
  slug: string,
  patch: {
    basics?: BasicsInput;
    categories?: CategoryInput[];
    free?: boolean;
    checkout?: Event["checkout"];
    budget?: Partial<Record<EventBudgetLine["category"], number>>;
  },
) =>
  request(() => {
    authorize("events", "edit", EV);
    const db = getDb();
    const event = bySlug(slug);
    if (event.status === "closed")
      throw new ApiError(
        "This event is closed. Its figures are locked.",
        "conflict",
      );
    let next: Event = event;
    if (patch.basics) {
      const b = patch.basics;
      next = {
        ...next,
        name: b.name.trim() || next.name,
        type: b.type,
        venue: b.venue,
        startsAt: at(b.date, b.time),
        endsAt: at(b.date, b.endTime),
        capacity: b.capacity,
        description: b.description ?? next.description,
      };
    }
    if (patch.checkout) next = { ...next, checkout: patch.checkout };
    let types = db.ticketTypes;
    if (patch.categories) {
      const sold = eventSummary(db, event.id).byType;
      const keep = new Set(patch.categories.map((c) => c.id).filter(Boolean));
      for (const s of sold)
        if (s.sold > 0 && !keep.has(s.ticketType.id))
          throw new ApiError(
            `${s.ticketType.name} has ${s.sold} tickets sold and can't be removed. Pause its sales instead.`,
            "conflict",
          );
      const mine: TicketType[] = patch.categories.map((c, i) => {
        const was = db.ticketTypes.find((t) => t.id === c.id);
        const soldN = sold.find((s) => s.ticketType.id === c.id)?.sold ?? 0;
        if (c.quantity < soldN)
          throw new ApiError(
            `${c.name} already sold ${soldN}; the quantity can't be lower.`,
            "conflict",
          );
        return {
          ...(was ?? {
            id: newId("tt"),
            createdAt: nowIso(),
            eventId: event.id,
          }),
          name: c.name.trim(),
          price: patch.free ? 0 : c.price,
          quantity: c.quantity,
          salesStart: c.salesStart,
          salesEnd: c.salesEnd,
          sort: i,
          perks: c.perks || undefined,
          description: c.description || undefined,
          maxPerOrder: c.maxPerOrder,
          inviteOnly: c.inviteOnly,
          gate: c.gate || undefined,
        };
      });
      types = [
        ...db.ticketTypes.filter((t) => t.eventId !== event.id),
        ...mine,
      ];
    }
    let lines = db.eventBudgetLines;
    if (patch.budget) {
      const mine = (
        Object.entries(patch.budget) as [EventBudgetLine["category"], number][]
      )
        .filter(([, v]) => v > 0)
        .map(([category, budgeted]) => ({
          id: `ebl-${event.slug}-${category}`,
          eventId: event.id,
          category,
          budgeted,
        }));
      lines = [
        ...db.eventBudgetLines.filter((l) => l.eventId !== event.id),
        ...mine,
      ];
    }
    mutate((d) => ({
      events: d.events.map((e) => (e.id === event.id ? next : e)),
      ticketTypes: types,
      eventBudgetLines: lines,
    }));
    return next;
  });

/** Review → publish: puts tickets on sale. Checks categories against capacity. */
export const publishEvent = (slug: string) =>
  request(() => {
    authorize("events", "edit", EV);
    const event = bySlug(slug);
    const types = typesOf(event.id);
    if (!types.length)
      throw new ApiError(
        "Add at least one ticket category before publishing.",
        "invalid",
      );
    const planned = types.reduce((n, t) => n + t.quantity, 0);
    if (planned > event.capacity)
      throw new ApiError(
        `Total tickets (${planned.toLocaleString("en-US")}) exceed venue capacity (${event.capacity.toLocaleString("en-US")}).`,
        "invalid",
      );
    mutate((d) => ({
      events: d.events.map((e) =>
        e.id === event.id ? { ...e, status: "on-sale" as const } : e,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "event", id: event.id },
      entityRef: event.name,
      summary: `Published ${event.name}; tickets on sale`,
      diff: { status: [event.status, "on-sale"] },
    });
    return { ...event, status: "on-sale" as const };
  });

/** Deletes a draft (planning, nothing sold). Returns a restore function's input for Undo. */
export const discardEvent = (slug: string) =>
  request(() => {
    authorize("events", "delete", EV);
    const db = getDb();
    const event = bySlug(slug);
    if (
      event.status !== "planning" ||
      db.ticketSales.some((s) => s.eventId === event.id)
    )
      throw new ApiError(
        "Only drafts with no sales can be discarded.",
        "conflict",
      );
    const snapshot = {
      event,
      ticketTypes: db.ticketTypes.filter((t) => t.eventId === event.id),
      lines: db.eventBudgetLines.filter((l) => l.eventId === event.id),
    };
    mutate((d) => ({
      events: d.events.filter((e) => e.id !== event.id),
      ticketTypes: d.ticketTypes.filter((t) => t.eventId !== event.id),
      eventBudgetLines: d.eventBudgetLines.filter(
        (l) => l.eventId !== event.id,
      ),
    }));
    audit({
      action: "delete",
      entity: { type: "event", id: event.id },
      entityRef: event.name,
      summary: `Discarded draft ${event.name}`,
    });
    return snapshot;
  });
export const restoreEvent = (s: Awaited<ReturnType<typeof discardEvent>>) =>
  request(() => {
    authorize("events", "create", EV);
    mutate((d) => ({
      events: [...d.events, s.event],
      ticketTypes: [...d.ticketTypes, ...s.ticketTypes],
      eventBudgetLines: [...d.eventBudgetLines, ...s.lines],
    }));
  });

export const duplicateEvent = (slug: string, name: string, date: string) =>
  request(() => {
    const user = authorize("events", "create", EV);
    const db = getDb();
    const src = bySlug(slug);
    if (name.trim().length < 3)
      throw new ApiError("Give the copy a name.", "invalid");
    if (date < today())
      throw new ApiError("Pick today or a later date.", "invalid");
    const shift = (iso: string) =>
      at(
        date,
        new Date(Date.parse(iso) + 7_200_000).toISOString().slice(11, 16),
      );
    const ev: Event = {
      ...src,
      id: newId("evt"),
      slug: slugFor(
        name,
        db.events.map((e) => e.slug),
      ),
      ref: nextRef(db.events.filter((e) => e.ref) as { ref: string }[], "EVT"),
      name: name.trim(),
      status: "planning",
      startsAt: shift(src.startsAt),
      endsAt: shift(src.endsAt),
      createdAt: nowIso(),
      createdBy: user.id,
      otherIncome: undefined,
      lessons: undefined,
      closedAt: undefined,
      closedBy: undefined,
      doorsOpenedAt: undefined,
      postponedFrom: undefined,
    };
    const days = Math.round(
      (Date.parse(ev.startsAt) - Date.parse(src.startsAt)) / 86_400_000,
    );
    const tts = typesOf(src.id).map((t) => ({
      ...t,
      id: newId("tt"),
      eventId: ev.id,
      salesStart:
        addDays(t.salesStart, days) < today()
          ? today()
          : addDays(t.salesStart, days),
      salesEnd: addDays(t.salesEnd, days),
      paused: false,
    }));
    const lines = db.eventBudgetLines
      .filter((l) => l.eventId === src.id)
      .map((l) => ({
        ...l,
        id: `ebl-${ev.slug}-${l.category}`,
        eventId: ev.id,
      }));
    mutate((d) => ({
      events: [...d.events, ev],
      ticketTypes: [...d.ticketTypes, ...tts],
      eventBudgetLines: [...d.eventBudgetLines, ...lines],
    }));
    audit({
      action: "create",
      entity: { type: "event", id: ev.id },
      entityRef: ev.name,
      summary: `Duplicated ${src.name} as ${ev.name}`,
    });
    return ev;
  });

export const postponeEvent = (
  slug: string,
  date: string,
  time: string,
  reason: string,
) =>
  request(() => {
    authorize("events", "edit", EV);
    const event = bySlug(slug);
    if (date <= kigaliDate(event.startsAt))
      throw new ApiError("Pick a date after the current one.", "invalid");
    if (reason.trim().length < 3)
      throw new ApiError("Say why, so ticket holders understand.", "invalid");
    const length = Date.parse(event.endsAt) - Date.parse(event.startsAt);
    const startsAt = at(date, time);
    const next = {
      ...event,
      status: "postponed" as const,
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + length)
        .toISOString()
        .replace(".000Z", "Z"),
      postponedFrom: event.startsAt,
    };
    next.endsAt = at(
      kigaliDate(next.endsAt),
      new Date(Date.parse(next.endsAt) + 7_200_000).toISOString().slice(11, 16),
    );
    mutate((d) => ({
      events: d.events.map((e) => (e.id === event.id ? next : e)),
    }));
    const holders = eventSummary(getDb(), event.id).sold;
    audit({
      action: "update",
      entity: { type: "event", id: event.id },
      entityRef: event.name,
      summary: `Postponed to ${date} ${time}: ${reason.trim()}`,
      diff: { startsAt: [event.startsAt, startsAt] },
    });
    return { event: next, holders };
  });

/** Cancels and queues one refund approval for every paid order (Finance decides). */
export const cancelEvent = (slug: string, _reason?: string) =>
  request(() => {
    const user = authorize("events", "edit", EV);
    const db = getDb();
    const event = bySlug(slug);
    if (event.status === "closed" || event.status === "cancelled")
      throw new ApiError(
        "This event is already closed or cancelled.",
        "conflict",
      );
    const paid = db.ticketSales.filter(
      (s) =>
        s.eventId === event.id && s.status === "paid" && s.channel !== "comp",
    );
    const amount = paid.reduce((n, s) => n + s.total, 0);
    const route =
      amount > REFUND_THRESHOLD
        ? resolveApprovalRoute({
            subject: "refund",
            amount,
            department: "events",
            requesterRole: user.role,
          }, getDb().approvalRules)
        : [];
    const steps = route.map((role, i) => ({
      id: newId("apr"),
      createdAt: nowIso(),
      subject: {
        type: "refund" as const,
        id: event.id,
        ref: event.ref ?? event.slug,
      },
      title: `Refunds – ${event.name} cancelled (${paid.length} orders)`,
      amount,
      departmentId: "events" as const,
      requesterId: user.id,
      step: i + 1,
      approverRole: role,
      decision: "pending" as const,
      dueAt: at(addDays(today(), 2), "17:00"),
    }));
    mutate((d) => ({
      events: d.events.map((e) =>
        e.id === event.id ? { ...e, status: "cancelled" as const } : e,
      ),
      tickets: d.tickets.map((t) =>
        t.eventId === event.id && t.status === "valid"
          ? { ...t, status: "cancelled" as const }
          : t,
      ),
      approvals: [...d.approvals, ...steps],
    }));
    audit({
      action: "update",
      entity: { type: "event", id: event.id },
      entityRef: event.name,
      summary: `Cancelled ${event.name}; ${paid.length} refunds (${amount.toLocaleString("en-US")} RWF) sent for approval`,
      diff: { status: [event.status, "cancelled"] },
    });
    return { orders: paid.length, amount };
  });

export const sendUpdateToHolders = (
  slug: string,
  message: string,
  channel: "sms" | "email",
) =>
  request(() => {
    authorize("events", "edit", EV);
    const db = getDb();
    const event = bySlug(slug);
    if (!message.trim())
      throw new ApiError("Write the message first.", "invalid");
    if (channel === "sms" && message.length > 160)
      throw new ApiError("SMS messages are 160 characters at most.", "invalid");
    const recipients = new Set(
      db.ticketSales
        .filter(
          (s) => s.eventId === event.id && s.status === "paid" && s.buyerPhone,
        )
        .map((s) => s.buyerPhone),
    ).size;
    audit({
      action: "update",
      entity: { type: "event", id: event.id },
      entityRef: event.name,
      summary: `Sent ${channel === "sms" ? "SMS" : "email"} update to ${recipients} ticket holders`,
    });
    return { recipients };
  });

export const setCategoryPaused = (ticketTypeId: string, paused: boolean) =>
  request(() => {
    authorize("events", "edit", EV);
    const tt =
      getDb().ticketTypes.find((t) => t.id === ticketTypeId) ??
      notFound("Ticket category");
    mutate((d) => ({
      ticketTypes: d.ticketTypes.map((t) =>
        t.id === ticketTypeId ? { ...t, paused } : t,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "event", id: tt.eventId },
      entityRef: tt.name,
      summary: `${paused ? "Paused" : "Resumed"} ${tt.name} sales`,
    });
    return { ...tt, paused };
  });

export const addCategoryQuantity = (ticketTypeId: string, extra: number) =>
  request(() => {
    authorize("events", "edit", EV);
    const db = getDb();
    const tt =
      db.ticketTypes.find((t) => t.id === ticketTypeId) ??
      notFound("Ticket category");
    const ev = db.events.find((e) => e.id === tt.eventId)!;
    const planned = db.ticketTypes
      .filter((t) => t.eventId === ev.id)
      .reduce((n, t) => n + t.quantity, 0);
    if (!Number.isInteger(extra) || extra < 1)
      throw new ApiError("Add at least 1 ticket.", "invalid");
    if (planned + extra > ev.capacity)
      throw new ApiError(
        `Only ${ev.capacity - planned} more fit the venue capacity (${ev.capacity.toLocaleString("en-US")}).`,
        "invalid",
      );
    mutate((d) => ({
      ticketTypes: d.ticketTypes.map((t) =>
        t.id === ticketTypeId ? { ...t, quantity: t.quantity + extra } : t,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "event", id: ev.id },
      entityRef: tt.name,
      summary: `Added ${extra} ${tt.name} tickets`,
      diff: { quantity: [tt.quantity, tt.quantity + extra] },
    });
    return { ...tt, quantity: tt.quantity + extra };
  });

// ── Box office (S23) ───────────────────────────────────────────────

/** Events a seller can sell for right now, with what's left per category. */
export const listSellable = () =>
  request(() => {
    const user = authorize("events", "sell", EV);
    const db = getDb();
    const events = db.events
      .filter((e) => e.status === "on-sale" && e.endsAt > nowIso())
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
    return {
      events: events.map((e) => ({
        event: e,
        summary: eventSummary(db, e.id),
        ticketTypes: typesOf(e.id),
      })),
      shift: shiftSummary(db, user.id, today()),
      seller: user,
      accounts: db.accounts.filter(
        (a) => a.kind !== "bank" || a.id === ACCOUNT.bk,
      ),
    };
  });

/** Past buyer by phone ("Existing buyer: 3 past tickets"). */
export const lookupBuyer = (phone: string) =>
  request(() => {
    authorize("events", "sell", EV);
    const digits = phone.replace(/\D/g, "").slice(-9);
    if (digits.length < 9) return null;
    const past = getDb().ticketSales.filter(
      (s) =>
        s.buyerPhone?.replace(/\D/g, "").endsWith(digits) &&
        s.status !== "refunded",
    );
    if (!past.length) return null;
    return {
      name: past[past.length - 1]!.buyerName,
      tickets: past.reduce((n, s) => n + s.qty, 0),
    };
  });

export type OrderInput = {
  eventId: string;
  lines: { ticketTypeId: string; qty: number }[];
  buyerName: string;
  buyerPhone?: string;
  buyerEmail?: string;
  method: PaymentMethod;
  reference?: string;
  accountId?: string;
  sms?: boolean;
  /** Complimentary: no money, reason required. */
  comp?: { reason: string };
  note?: string;
};
const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(1, 3)
    .map((w) => w[0]!.toUpperCase())
    .join("")
    .padEnd(2, "X");

/** One checkout: validates stock, limits and reference, writes sales + tickets + ledger in one go. */
export const sellOrder = (input: OrderInput) =>
  request(() => {
    const user = authorize("events", "sell", EV);
    const db = getDb();
    const event =
      db.events.find((e) => e.id === input.eventId) ?? notFound("Event");
    if (event.status !== "on-sale")
      throw new ApiError(`${event.name} isn't on sale.`, "conflict");
    if (!input.buyerName.trim())
      throw new ApiError("Enter the buyer's name.", "invalid");
    const lines = input.lines.filter((l) => l.qty > 0);
    if (!lines.length)
      throw new ApiError("Pick a ticket category and quantity.", "invalid");
    if (input.comp) {
      if (input.comp.reason.trim().length < 3)
        throw new ApiError(
          "Give a reason for the complimentary ticket.",
          "invalid",
        );
      const used = eventSummary(db, event.id).comps;
      const max = event.checkout?.comps ?? 0;
      const want = lines.reduce((n, l) => n + l.qty, 0);
      if (used + want > max)
        throw new ApiError(
          `Only ${Math.max(0, max - used)} complimentary tickets left for this event.`,
          "conflict",
        );
    }
    const ref = input.reference?.trim();
    if (ref && !input.comp && input.method !== "cash") {
      const dup = db.ticketSales.find(
        (s) => s.reference && s.reference.toUpperCase() === ref.toUpperCase(),
      );
      if (dup)
        throw new ApiError(
          `This reference was already used on order ${dup.orderRef ?? dup.ref}.`,
          "conflict",
        );
    }
    const summary = eventSummary(db, event.id);
    const sales: TicketSale[] = [];
    const tickets: Ticket[] = [];
    const txs: typeof db.transactions = [];
    let allSales = db.ticketSales;
    let allTx = db.transactions;
    const prefix = initialsOf(event.name);
    let seq = db.tickets.filter((t) => t.eventId === event.id).length;
    const codes = new Set(db.tickets.map((t) => t.code));
    for (const l of lines) {
      const tt =
        db.ticketTypes.find(
          (t) => t.id === l.ticketTypeId && t.eventId === event.id,
        ) ?? notFound("Ticket category");
      const left =
        summary.byType.find((b) => b.ticketType.id === tt.id)?.left ?? 0;
      if (!Number.isInteger(l.qty) || l.qty < 1)
        throw new ApiError("Quantity must be at least 1.", "invalid");
      if (tt.paused)
        throw new ApiError(`${tt.name} sales are paused.`, "conflict");
      if (today() > tt.salesEnd)
        throw new ApiError(
          `${tt.name} sales ended on ${tt.salesEnd}.`,
          "conflict",
        );
      if (l.qty > left)
        throw new ApiError(
          left
            ? `Only ${left} ${tt.name} tickets left.`
            : `${tt.name} is sold out.`,
          "conflict",
        );
      if (tt.maxPerOrder && l.qty > tt.maxPerOrder)
        throw new ApiError(`Max ${tt.maxPerOrder} per order.`, "invalid");
      const sale: TicketSale = {
        id: newId("ts"),
        ref: nextRef(allSales, "TKT", "2026", 5),
        createdAt: nowIso(),
        eventId: event.id,
        ticketTypeId: tt.id,
        qty: l.qty,
        total: input.comp ? 0 : l.qty * tt.price,
        method: input.comp ? "cash" : input.method,
        channel: input.comp ? "comp" : "box-office",
        buyerName: input.buyerName.trim(),
        ...(input.buyerPhone && { buyerPhone: input.buyerPhone }),
        soldAt: nowIso(),
        sellerId: user.id,
        status: "paid",
        ...(ref && { reference: ref }),
        ...(input.note && { note: input.note }),
        ...(input.comp && { note: `Complimentary: ${input.comp.reason}` }),
      };
      sale.orderRef = sales[0]?.ref ?? sale.ref;
      allSales = [...allSales, sale];
      if (sale.total > 0) {
        const accountId =
          input.accountId ??
          (input.method === "cash"
            ? ACCOUNT.petty
            : accountForMethod(input.method));
        sale.accountId = accountId;
        const tx = {
          id: newId("tx"),
          ref: nextRef(allTx, "TX", "2026", 6),
          createdAt: nowIso(),
          date: today(),
          amount: sale.total,
          direction: "in" as const,
          accountId,
          ledgerCode: LEDGER.tickets,
          departmentId: "events" as const,
          method: input.method,
          description: `${l.qty} × ${tt.name} – ${event.name}`,
          counterparty: sale.buyerName,
          reference: ref || sale.ref,
          status: "cleared" as const,
          source: { type: "ticket-sale", id: sale.id },
        };
        sale.transactionId = tx.id;
        txs.push(tx);
        allTx = [...allTx, tx];
      }
      sales.push(sale);
      for (let k = 0; k < l.qty; k++) {
        let code: string;
        do code = `TKT-${prefix}-${String(++seq).padStart(5, "0")}`;
        while (codes.has(code));
        codes.add(code);
        tickets.push({
          id: newId("tk"),
          code,
          saleId: sale.id,
          ticketTypeId: tt.id,
          eventId: event.id,
          holder: k ? `${sale.buyerName} +${k}` : sale.buyerName,
          status: "valid",
        });
      }
    }
    mutate((d) => ({
      ticketSales: [...d.ticketSales, ...sales],
      tickets: [...d.tickets, ...tickets],
      transactions: [...d.transactions, ...txs],
    }));
    const n = tickets.length;
    audit({
      action: "create",
      entity: { type: "ticket-sale", id: sales[0]!.id },
      entityRef: sales[0]!.orderRef!,
      summary: `${input.comp ? "Issued" : "Sold"} ${n} ticket${n === 1 ? "" : "s"} for ${event.name}`,
    });
    // shortcut: SMS is simulated — numbers ending 0 "fail" so the warning path can be shown.
    const smsFailed = Boolean(
      input.sms &&
      input.buyerPhone &&
      input.buyerPhone.replace(/\D/g, "").endsWith("00"),
    );
    return {
      orderRef: sales[0]!.orderRef!,
      tickets: n,
      total: sales.reduce((a, s) => a + s.total, 0),
      smsFailed,
    };
  });

export const getOrder = (orderRef: string) =>
  request(() => {
    authorize("events", "view");
    const o = orderView(getDb(), orderRef);
    if (!o) notFound("Order");
    const { name, tin } = getDb().company;
    return { ...o, company: { name, tin } };
  });
export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrder>>>;

export const getShift = () =>
  request(() => {
    const user = authorize("events", "sell", EV);
    return { seller: user, ...shiftSummary(getDb(), user.id, today()) };
  });

/** Refund one order now (≤200,000 RWF) or send it for Finance approval. */
export const refundSale = (saleId: string, reason: string) =>
  request(() => {
    const user = authorize("events", "edit", EV);
    const db = getDb();
    const sale =
      db.ticketSales.find((s) => s.id === saleId) ?? notFound("Sale");
    if (sale.status !== "paid")
      throw new ApiError("Only paid orders can be refunded.", "conflict");
    if (reason.trim().length < 3)
      throw new ApiError("Say why the ticket is refunded.", "invalid");
    if (
      db.checkIns.some((c) =>
        db.tickets.some((t) => t.id === c.ticketId && t.saleId === sale.id),
      )
    )
      throw new ApiError(
        "A ticket on this order was already used at the door.",
        "conflict",
      );
    if (sale.total > REFUND_THRESHOLD) {
      const route = resolveApprovalRoute({
        subject: "refund",
        amount: sale.total,
        department: "events",
        requesterRole: user.role,
      }, getDb().approvalRules);
      mutate((d) => ({
        approvals: [
          ...d.approvals,
          ...route.map((role, i) => ({
            id: newId("apr"),
            createdAt: nowIso(),
            subject: { type: "refund" as const, id: sale.id, ref: sale.ref },
            title: `Ticket refund – ${sale.buyerName} (${sale.ref})`,
            amount: sale.total,
            departmentId: "events" as const,
            requesterId: user.id,
            step: i + 1,
            approverRole: role,
            decision: "pending" as const,
            comment: reason,
            dueAt: at(addDays(today(), 2), "17:00"),
          })),
        ],
      }));
      audit({
        action: "update",
        entity: { type: "ticket-sale", id: sale.id },
        entityRef: sale.ref,
        summary: `Requested refund of ${sale.total.toLocaleString("en-US")} RWF: ${reason}`,
      });
      return { approval: true as const };
    }
    postRefund(sale, reason);
    return { approval: false as const };
  });

/** Books a refund for a paid sale: money out to 4290, sale and its tickets refunded. */
function postRefund(sale: TicketSale, reason: string) {
  const db = getDb();
    const tx = sale.total
      ? {
          id: newId("tx"),
          ref: nextRef(db.transactions, "TX", "2026", 6),
          createdAt: nowIso(),
          date: today(),
          amount: sale.total,
          direction: "out" as const,
          accountId:
            sale.accountId ??
            (sale.method === "cash"
              ? ACCOUNT.bk
              : accountForMethod(sale.method)),
          ledgerCode: LEDGER.salesReturns,
          departmentId: "events" as const,
          method: sale.method,
          description: `Ticket refund ${sale.ref}`,
          counterparty: sale.buyerName,
          reference: sale.ref,
          status: "cleared" as const,
          source: { type: "ticket-sale", id: sale.id },
        }
      : undefined;
    mutate((d) => ({
      ticketSales: d.ticketSales.map((s) =>
        s.id === sale.id
          ? { ...s, status: "refunded" as const, refundedAt: nowIso() }
          : s,
      ),
      tickets: d.tickets.map((t) =>
        t.saleId === sale.id ? { ...t, status: "refunded" as const } : t,
      ),
      transactions: tx ? [...d.transactions, tx] : d.transactions,
    }));
    audit({
      action: "update",
      entity: { type: "ticket-sale", id: sale.id },
      entityRef: sale.ref,
      summary: `Refunded ${sale.total.toLocaleString("en-US")} RWF: ${reason}`,
      diff: { status: ["paid", "refunded"] },
    });
}

/** Final decision on an events approval (called by operations.decideApproval): approved refunds are paid out. */
export function applyEventsApproval(a: Approval, outcome: "approved" | "rejected" | "changes-requested") {
  if (a.subject.type !== "refund" || outcome !== "approved") return;
  const db = getDb();
  const one = db.ticketSales.find((s) => s.id === a.subject.id);
  const sales = one ? [one] : db.ticketSales.filter((s) => s.eventId === a.subject.id && s.status === "paid" && s.channel !== "comp");
  for (const s of sales) if (s.status === "paid") postRefund(s, a.comment ?? "Refund approved");
}

/** Corporate bank transfer arrived: the pending order becomes paid. */
export const markSalePaid = (saleId: string, reference: string) =>
  request(() => {
    authorize("events", "edit", EV);
    const db = getDb();
    const sale =
      db.ticketSales.find((s) => s.id === saleId) ?? notFound("Sale");
    if (sale.status !== "pending")
      throw new ApiError("This order isn't waiting for payment.", "conflict");
    if (reference.trim().length < 4)
      throw new ApiError("Enter the bank reference.", "invalid");
    const tx = {
      id: newId("tx"),
      ref: nextRef(db.transactions, "TX", "2026", 6),
      createdAt: nowIso(),
      date: today(),
      amount: sale.total,
      direction: "in" as const,
      accountId: ACCOUNT.bk,
      ledgerCode: LEDGER.tickets,
      departmentId: "events" as const,
      method: "bank" as const,
      description: `Corporate tickets ${sale.ref}`,
      counterparty: sale.buyerName,
      reference: reference.trim(),
      status: "cleared" as const,
      source: { type: "ticket-sale", id: sale.id },
    };
    mutate((d) => ({
      ticketSales: d.ticketSales.map((s) =>
        s.id === sale.id
          ? {
              ...s,
              status: "paid" as const,
              transactionId: tx.id,
              reference: reference.trim(),
            }
          : s,
      ),
      transactions: [...d.transactions, tx],
    }));
    audit({
      action: "update",
      entity: { type: "ticket-sale", id: sale.id },
      entityRef: sale.ref,
      summary: `Bank transfer received for ${sale.ref}`,
      diff: { status: ["pending", "paid"] },
    });
    return sale;
  });

// ── Door (S24) ─────────────────────────────────────────────────────

/** Ticket list for one event, cached on the device for offline scanning. */
export const getCheckInList = (slug: string) =>
  request(() => {
    authorize("events", "check-in", EV);
    const db = getDb();
    const event = bySlug(slug);
    // Other events' tickets are kept (code + event only) so "wrong event" works offline.
    return {
      events: db.events.filter((e) => e.status !== "closed"),
      tickets: db.tickets.filter((t) =>
        db.events.some((e) => e.id === t.eventId && e.status !== "closed"),
      ),
      ticketSales: db.ticketSales.filter((s) => s.eventId === event.id),
      ticketTypes: db.ticketTypes.filter((t) => t.eventId === event.id),
      checkIns: db.checkIns.filter((c) => c.eventId === event.id),
      fetchedAt: nowIso(),
    };
  });
export type CheckInList = Awaited<ReturnType<typeof getCheckInList>>;

export const getDoorContext = (slug: string) =>
  request(() => {
    const user = authorize("events", "check-in", EV);
    const db = getDb();
    const event = bySlug(slug);
    const supervisor = db.users.find((u) => u.id === event.organizerId);
    return {
      event,
      user,
      supervisor,
      counter: doorCounter(db, event.id),
      ticketTypes: typesOf(event.id),
    };
  });

/** Online scan: server verdict, and a check-in record when valid. */
export const checkIn = (
  eventId: string,
  code: string,
  gate: string,
  opts: { allowGate?: boolean; deviceId?: string; at?: string } = {},
) =>
  request((): VerdictResult => {
    const user = authorize("events", "check-in", EV);
    const db = getDb();
    const r = checkInVerdict(db, {
      eventId,
      code,
      gate,
      now: opts.at ? new Date(opts.at) : now(),
      allowGate: opts.allowGate,
    });
    if (r.verdict !== "valid") return r;
    const ci: CheckIn = {
      id: newId("ci"),
      ticketId: r.ticket!.id,
      eventId,
      at: opts.at ?? nowIso(),
      gate,
      deviceId: opts.deviceId ?? "web",
      staffId: user.id,
      offlineSynced: false,
    };
    mutate((d) => ({
      tickets: d.tickets.map((t) =>
        t.id === r.ticket!.id ? { ...t, status: "used" as const } : t,
      ),
      checkIns: [...d.checkIns, ci],
    }));
    if (opts.allowGate)
      audit({
        action: "update",
        entity: { type: "event", id: eventId },
        entityRef: r.ticket!.code,
        summary: `Allowed ${r.ticketType?.name} ticket in at ${gate} (supervisor override)`,
      });
    return { ...r, ticket: { ...r.ticket!, status: "used" }, checkIn: ci };
  });

export type QueuedScan = {
  code: string;
  gate: string;
  at: string;
  deviceId: string;
  ticketId: string;
};
/** Sends offline scans. A ticket another gate already let in is a conflict, flagged for review. */
export const syncCheckIns = (eventId: string, queue: QueuedScan[]) =>
  request(() => {
    const user = authorize("events", "check-in", EV);
    const db = getDb();
    const conflicts: { code: string; other: CheckIn }[] = [];
    const add: CheckIn[] = [];
    for (const q of queue) {
      const other =
        db.checkIns.find((c) => c.ticketId === q.ticketId) ??
        add.find((c) => c.ticketId === q.ticketId);
      if (other) {
        conflicts.push({ code: q.code, other });
        continue;
      }
      add.push({
        id: newId("ci"),
        ticketId: q.ticketId,
        eventId,
        at: q.at,
        gate: q.gate,
        deviceId: q.deviceId,
        staffId: user.id,
        offlineSynced: true,
      });
    }
    const used = new Set(add.map((c) => c.ticketId));
    mutate((d) => ({
      checkIns: [...d.checkIns, ...add],
      tickets: d.tickets.map((t) =>
        used.has(t.id) ? { ...t, status: "used" as const } : t,
      ),
    }));
    for (const c of conflicts)
      audit({
        action: "update",
        entity: { type: "event", id: eventId },
        entityRef: c.code,
        summary: `Offline scan of ${c.code} conflicts with ${c.other.gate} at ${c.other.at.slice(11, 16)}; flagged for review`,
      });
    return { synced: add.length, conflicts, rejected: [] as string[] };
  });

export const undoCheckIn = (checkInId: string) =>
  request(() => {
    authorize("events", "check-in", EV);
    const ci =
      getDb().checkIns.find((c) => c.id === checkInId) ?? notFound("Check-in");
    mutate((d) => ({
      checkIns: d.checkIns.filter((c) => c.id !== checkInId),
      tickets: d.tickets.map((t) =>
        t.id === ci.ticketId ? { ...t, status: "valid" as const } : t,
      ),
    }));
    return ci;
  });

/** Lets scanning start before the usual doors time (supervisor decision, logged). */
export const openDoors = (eventId: string) =>
  request(() => {
    authorize("events", "check-in", EV);
    const ev =
      getDb().events.find((e) => e.id === eventId) ?? notFound("Event");
    mutate((d) => ({
      events: d.events.map((e) =>
        e.id === eventId ? { ...e, doorsOpenedAt: nowIso() } : e,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "event", id: eventId },
      entityRef: ev.name,
      summary: `Opened doors for ${ev.name}`,
    });
    return ev;
  });

// ── Close (S25) ────────────────────────────────────────────────────

export const attachReceipt = (
  billId: string,
  fileName: string,
  sizeBytes: number,
  _file?: File, // server only
) =>
  request(() => {
    const user = authorize("events", "edit", EV);
    const db = getDb();
    const bill = db.bills.find((b) => b.id === billId) ?? notFound("Bill");
    const doc: Document = {
      id: newId("doc"),
      createdAt: nowIso(),
      createdBy: user.id,
      name: fileName,
      folder: "receipts",
      mime: fileName.toLowerCase().endsWith(".pdf")
        ? "application/pdf"
        : fileName.toLowerCase().endsWith(".png")
          ? "image/png"
          : "image/jpeg",
      sizeBytes: Math.max(1, sizeBytes),
      version: 1,
      uploaderId: user.id,
      uploadedAt: nowIso(),
      link: { type: "bill", id: bill.id },
      locked: false,
      confidential: false,
    };
    mutate((d) => ({ documents: [...d.documents, doc] }));
    audit({
      action: "create",
      entity: { type: "bill", id: bill.id },
      entityRef: bill.ref,
      summary: `Attached receipt ${fileName} to ${bill.ref}`,
    });
    return doc;
  });

/** Who to chase for a bill's receipt, and about what. */
export const getReceiptReminder = (billId: string) =>
  request(() => {
    const user = authorize("events", "edit", EV);
    const db = getDb();
    const bill = db.bills.find((b) => b.id === billId);
    const event = db.events.find((e) => e.id === bill?.source?.id);
    // Someone else on the event team (the bill's creator is usually the manager).
    const to = db.users.find((u) => u.id === event?.team.find((id) => id !== user.id)) ?? db.users.find((u) => u.id === bill?.createdBy);
    return bill && to ? { bill, eventName: event?.name ?? "", to: { id: to.id, name: to.name } } : null;
  });

export const sendReceiptReminder = (
  billId: string,
  toUserId: string,
  message: string,
) =>
  request(() => {
    authorize("events", "edit", EV);
    const db = getDb();
    const bill = db.bills.find((b) => b.id === billId) ?? notFound("Bill");
    const to = db.users.find((u) => u.id === toUserId) ?? notFound("Person");
    if (!message.trim())
      throw new ApiError("Write the reminder first.", "invalid");
    mutate((d) => ({
      notifications: [
        ...d.notifications,
        {
          id: newId("ntf"),
          createdAt: nowIso(),
          userId: to.id,
          type: "reminder" as const,
          module: "events" as const,
          title: "Receipt needed",
          body: message.trim(),
          href: "/events",
        },
      ],
    }));
    audit({
      action: "update",
      entity: { type: "bill", id: bill.id },
      entityRef: bill.ref,
      summary: `Reminded ${to.name} to upload the receipt`,
    });
    return to;
  });

export const markIncomeReceived = (slug: string, incomeId: string) =>
  request(() => {
    authorize("events", "edit", EV);
    const event = bySlug(slug);
    const line =
      event.otherIncome?.find((o) => o.id === incomeId) ??
      notFound("Income line");
    mutate((d) => ({
      events: d.events.map((e) =>
        e.id === event.id
          ? {
              ...e,
              otherIncome: e.otherIncome!.map((o) =>
                o.id === incomeId ? { ...o, received: true } : o,
              ),
            }
          : e,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "event", id: event.id },
      entityRef: event.name,
      summary: `Marked ${line.label} (${line.amount.toLocaleString("en-US")} RWF) received`,
    });
    return line;
  });

export const addLesson = (slug: string, text: string) =>
  request(() => {
    const user = authorize("events", "view");
    const event = bySlug(slug);
    if (text.trim().length < 3)
      throw new ApiError("Write the lesson first.", "invalid");
    const lesson = {
      id: newId("les"),
      authorId: user.id,
      text: text.trim(),
      at: nowIso(),
    };
    mutate((d) => ({
      events: d.events.map((e) =>
        e.id === event.id
          ? { ...e, lessons: [...(e.lessons ?? []), lesson] }
          : e,
      ),
    }));
    return lesson;
  });

/**
 * Locks the figures. Blocked by the checklist; a loss or a cost line >10% over budget needs a
 * written reason (kept on the event and in the audit log).
 */
export const closeEvent = (slug: string, reason?: string) =>
  request(() => {
    const user = authorize("events", "edit", EV);
    const db = getDb();
    const event = bySlug(slug);
    if (event.status === "closed")
      throw new ApiError("This event is already closed.", "conflict");
    const items = closeChecklist(db, event.id, now());
    if (!canClose(items))
      throw new ApiError(
        `Couldn't close the event: ${items
          .filter((i) => i.state === "blocked")
          .map((i) => i.label.toLowerCase())
          .join(", ")}.`,
        "conflict",
      );
    const m = eventMoney(db, event.id, today());
    const over = m.costs.some((c) => c.budget && c.actual > c.budget * 1.1);
    if ((m.net < 0 || over) && (!reason || reason.trim().length < 10))
      throw new ApiError(
        "Explain the loss or the overspend (at least 10 characters).",
        "invalid",
      );
    mutate((d) => ({
      events: d.events.map((e) =>
        e.id === event.id
          ? {
              ...e,
              status: "closed" as const,
              closedAt: nowIso(),
              closedBy: user.id,
              ...(reason && { closeReason: reason.trim() }),
            }
          : e,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "event", id: event.id },
      entityRef: event.name,
      summary: `Closed ${event.name}; net ${m.net.toLocaleString("en-US")} RWF`,
      diff: { status: [event.status, "closed"] },
    });
    return { net: m.net };
  });

export { BUDGET_LABEL };

// ── Tasks ──────────────────────────────────────────────────────────

/** Ticks an event task done (or back to open). Assignees may tick their own; editors any. */
export const setTaskDone = (taskId: string, done: boolean) =>
  request(() => {
    const t =
      getDb().eventTasks.find((x) => x.id === taskId) ?? notFound("Task");
    const user = authorize("events", "view");
    if (t.assigneeId !== user.id) authorize("events", "edit", EV);
    mutate((d) => ({
      eventTasks: d.eventTasks.map((x) =>
        x.id === taskId ? { ...x, doneAt: done ? nowIso() : undefined } : x,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "event-task", id: t.id },
      entityRef: t.title,
      summary: `${done ? "Completed" : "Reopened"} task ${t.title}`,
      diff: { done: [!done, done] },
    });
    return { ...t, doneAt: done ? nowIso() : undefined };
  });

export type NewTask = {
  eventId: string;
  title: string;
  due: string;
  assigneeId: string;
};
export const createTask = (input: NewTask) =>
  request(() => {
    const user = authorize("events", "create", EV);
    const db = getDb();
    const event =
      db.events.find((e) => e.id === input.eventId) ?? notFound("Event");
    if (input.title.trim().length < 3)
      throw new ApiError("Give the task a short title.", "invalid");
    if (input.due < today())
      throw new ApiError("Pick today or a later date.", "invalid");
    if (
      !db.users.some((u) => u.id === input.assigneeId && u.status === "active")
    )
      throw new ApiError("Pick someone on the team.", "invalid");
    const task = {
      id: newId("task"),
      createdAt: nowIso(),
      createdBy: user.id,
      eventId: event.id,
      title: input.title.trim(),
      assigneeId: input.assigneeId,
      due: input.due,
    };
    mutate((d) => ({ eventTasks: [...d.eventTasks, task] }));
    audit({
      action: "create",
      entity: { type: "event", id: event.id },
      entityRef: event.name,
      summary: `Added task ${task.title}`,
    });
    return { task, event };
  });

export const removeTask = (taskId: string) =>
  request(() => {
    authorize("events", "create", EV);
    mutate((d) => ({
      eventTasks: d.eventTasks.filter((x) => x.id !== taskId),
    }));
  });

/** Venue agreement, permit or quote attached to the event (setup step 4, Documents tab). */
export const addEventDocument = (slug: string, fileName: string, sizeBytes: number, _file?: File) =>
  request(() => {
    const user = authorize("events", "edit", EV);
    const event = bySlug(slug);
    const lower = fileName.toLowerCase();
    const doc: Document = { id: newId("doc"), createdAt: nowIso(), createdBy: user.id, name: fileName, folder: "events", mime: lower.endsWith(".pdf") ? "application/pdf" : lower.endsWith(".png") ? "image/png" : lower.endsWith(".docx") ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document" : "image/jpeg", sizeBytes: Math.max(1, sizeBytes), version: 1, uploaderId: user.id, uploadedAt: nowIso(), link: { type: "event", id: event.id }, locked: false, confidential: false };
    mutate((d) => ({ documents: [...d.documents, doc] }));
    audit({ action: "create", entity: { type: "event", id: event.id }, entityRef: event.name, summary: `Uploaded ${fileName}` });
    return doc;
  });

/** People an event task can go to: the events team and yourself. */
export const listAssignees = () =>
  request(() => {
    const user = authorize("events", "create", EV);
    return getDb()
      .users.filter((u) => u.status === "active" && (u.department === "events" || u.id === user.id))
      .map((u) => ({ id: u.id, name: u.name, title: u.title }));
  });

/** Known venues with the largest capacity used there (Basics step suggestions). */
export const listVenues = () =>
  request(() => {
    const m = new Map<string, number>();
    for (const e of getDb().events) m.set(e.venue, Math.max(m.get(e.venue) ?? 0, e.capacity));
    return [...m.entries()].map(([name, capacity]) => ({ name, capacity })).sort((a, b) => a.name.localeCompare(b.name));
  });

/** Common prices for an event type, from past categories (price chips). */
export const pricesFor = (type: Event["type"]) =>
  request(() => {
    const db = getDb();
    const ids = new Set(db.events.filter((e) => e.type === type).map((e) => e.id));
    const prices = [...new Set(db.ticketTypes.filter((t) => ids.has(t.eventId) && t.price > 0).map((t) => t.price))].sort((a, b) => a - b);
    return prices.length ? prices.slice(0, 4) : [5_000, 10_000, 15_000, 20_000];
  });

export type EventTab = "all" | "upcoming" | "planning" | "completed" | "postponed" | "cancelled";
export type EventListQuery = { q?: string; tab: EventTab; venue?: string; type?: string; alert?: string; from?: string; to?: string; sort?: string; cursor?: string; limit?: number };
export const pageEvents = async (p: EventListQuery) => {
  const all = await listEvents();
  const inTab = (r: (typeof all)[number], tab: EventTab) => {
    const s = r.event.status;
    if (tab === "all") return true;
    if (tab === "upcoming") return (s === "on-sale" || s === "postponed") && r.event.endsAt >= now().toISOString();
    if (tab === "completed") return s === "completed" || s === "closed";
    return s === tab;
  };
  const base = all.filter(
    (r) =>
      matches(p.q, `${r.event.name} ${r.event.venue}`) &&
      picked(p.venue, r.event.venue) &&
      picked(p.type, r.event.type) &&
      (!p.from || r.event.startsAt.slice(0, 10) >= p.from) &&
      (!p.to || r.event.startsAt.slice(0, 10) <= p.to) &&
      (p.alert !== "below_target" || r.alert?.kind === "slow-sales"),
  );
  const upcoming = all.filter((r) => inTab(r, "upcoming"));
  const year = today().slice(0, 4);
  return {
    ...paged(
      base.filter((r) => inTab(r, p.tab)),
      p,
      { date: (r) => r.event.startsAt, event: (r) => r.event.name, venue: (r) => r.event.venue, type: (r) => r.event.type, sold: (r) => r.summary.sellThrough, revenue: (r) => r.summary.revenue, profit: (r) => r.summary.profit, status: (r) => r.event.status },
      "date",
    ),
    counts: Object.fromEntries((["all", "upcoming", "planning", "completed", "postponed", "cancelled"] as const).map((t) => [t, base.filter((r) => inTab(r, t)).length])) as Record<EventTab, number>,
    summary: {
      events: all.length,
      onSale: all.filter((r) => r.event.status === "on-sale" && r.event.endsAt >= now().toISOString()).length,
      upcoming: upcoming.length,
      planning: all.filter((r) => r.event.status === "planning").length,
      completedThisYear: all.filter((r) => inTab(r, "completed") && r.event.startsAt.startsWith(year)).length,
      sold: upcoming.reduce((n, r) => n + r.summary.sold, 0),
      capacity: upcoming.reduce((n, r) => n + r.summary.capacity, 0),
      revenue: upcoming.reduce((n, r) => n + r.summary.revenue, 0),
      belowTarget: all.filter((r) => r.alert?.kind === "slow-sales").length,
      venues: [...new Set(all.map((r) => r.event.venue))].sort(),
    },
  };
};

const attendeeState = (r: AttendeeRow) => (r.checkIn || r.ticket.status === "used" ? "in" : r.sale.status === "pending" ? "unpaid" : r.ticket.status === "valid" ? "not-in" : r.ticket.status);
export type SalesQuery = { q?: string; channel?: string; status?: string; sort?: string; cursor?: string; limit?: number };
export const pageEventSales = async (slug: string, p: SalesQuery) => {
  const found = (await listEventSales(slug)).filter(
    (r) => matches(p.q, r.sale.ref, r.sale.buyerName, r.sale.buyerPhone ?? "", r.sale.reference ?? "") && picked(p.channel, r.sale.channel) && picked(p.status, r.sale.status),
  );
  return {
    ...paged(found, p, { soldAt: (r) => r.sale.soldAt, total: (r) => r.sale.total, buyer: (r) => r.sale.buyerName, ref: (r) => r.sale.ref }, "-soldAt"),
    paidTotal: found.filter((r) => r.sale.status === "paid").reduce((n, r) => n + r.sale.total, 0),
  };
};
export const pageAttendees = async (slug: string, p: { q?: string; state?: string; sort?: string; cursor?: string; limit?: number }) => {
  const all = await listAttendees(slug);
  const found = all.filter((r) => matches(p.q, r.ticket.code, r.ticket.holder, r.sale.buyerPhone ?? "") && picked(p.state, attendeeState(r)));
  return { ...paged(found, p, { holder: (r) => r.ticket.holder, code: (r) => r.ticket.code }, "-issued"), checkedIn: all.filter((r) => r.checkIn).length };
};
