import type {
  CheckIn,
  Event,
  EventBudgetLine,
  Ticket,
  TicketSale,
  TicketType,
} from "../../domain/index.ts";
import { netFromGross } from "../../domain/rules.ts";
import { addDays, daysBetween, kigaliDate } from "../clock.ts";
import type { DB } from "../schema.ts";

type EvDb = Pick<
  DB,
  | "events"
  | "ticketTypes"
  | "ticketSales"
  | "tickets"
  | "checkIns"
  | "eventBudgetLines"
  | "bills"
>;

export const EVENT_TYPE_LABEL: Record<Event["type"], string> = {
  concert: "Concert",
  sport: "Sport & fitness",
  gala: "Gala",
  festival: "Festival",
  corporate: "Corporate",
  conference: "Conference",
};
export const BUDGET_LABEL: Record<EventBudgetLine["category"], string> = {
  venue: "Venue",
  production: "Production & sound",
  marketing: "Marketing",
  staffing: "Staffing",
  catering: "Catering",
  logistics: "Transport & logistics",
  security: "Security",
};
export const CHANNEL_LABEL: Record<TicketSale["channel"], string> = {
  "box-office": "Box office",
  online: "Online",
  "momo-link": "MoMo payment link",
  corporate: "Bank transfer (corporate)",
  imported: "Imported (external)",
  comp: "Complimentary",
};
/** Reserved words that can never be an event slug (static routes under /events). */
export const RESERVED_EVENT_SLUGS = [
  "list",
  "calendar",
  "sell",
  "check-in",
  "reports",
  "new",
  "import",
];

/** Tickets sold, revenue (VAT-inclusive), check-ins and costs for one event. Comps count as sold, not revenue. */
export function eventSummary(db: EvDb, eventId: string) {
  const ev = db.events.find((e) => e.id === eventId);
  const all = db.ticketSales.filter((s) => s.eventId === eventId);
  const sales = all.filter((s) => s.status === "paid");
  const sold = sales.reduce((s, x) => s + x.qty, 0);
  const revenue = sales.reduce((s, x) => s + x.total, 0);
  const checkedIn = db.checkIns.filter((c) => c.eventId === eventId).length;
  const budget = db.eventBudgetLines
    .filter((b) => b.eventId === eventId)
    .reduce((s, b) => s + b.budgeted, 0);
  const cost = db.bills
    .filter(
      (b) =>
        b.source?.type === "event" &&
        b.source.id === eventId &&
        b.status !== "void" &&
        b.status !== "draft",
    )
    .reduce((s, b) => s + b.net, 0);
  const capacity = ev?.capacity ?? 0;
  const other = (ev?.otherIncome ?? []).reduce((s, o) => s + o.amount, 0);
  const byType = db.ticketTypes
    .filter((t) => t.eventId === eventId)
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
    .map((t) => {
      const ts = sales.filter((s) => s.ticketTypeId === t.id);
      const n = ts.reduce((s, x) => s + x.qty, 0);
      return {
        ticketType: t,
        sold: n,
        revenue: ts.reduce((s, x) => s + x.total, 0),
        left: Math.max(
          0,
          t.quantity -
            n -
            all
              .filter((s) => s.ticketTypeId === t.id && s.status === "pending")
              .reduce((s, x) => s + x.qty, 0),
        ),
      };
    });
  const count = (st: TicketSale["status"]) =>
    all.filter((s) => s.status === st).reduce((n, x) => n + x.qty, 0);
  return {
    sold,
    capacity,
    sellThrough: capacity ? sold / capacity : 0,
    revenue,
    checkedIn,
    checkInRate: sold ? checkedIn / sold : 0,
    budget,
    cost,
    otherIncome: other,
    income: revenue + other,
    profit: revenue + other - cost,
    byType,
    comps: sales
      .filter((s) => s.channel === "comp")
      .reduce((n, x) => n + x.qty, 0),
    refunded: count("refunded"),
    pending: count("pending"),
  };
}
export type EventSummary = ReturnType<typeof eventSummary>;

/** upcoming → live (doors to end) → ended, from the clock. */
export function eventPhase(
  ev: Pick<Event, "startsAt" | "endsAt">,
  now: Date,
): "upcoming" | "live" | "ended" {
  const t = now.getTime();
  if (t >= Date.parse(ev.endsAt)) return "ended";
  return t >= Date.parse(ev.startsAt) - 3_600_000 ? "live" : "upcoming";
}

/** Share of the sales window already gone (0–1). */
function windowElapsed(types: TicketType[], ev: Event, today: string): number {
  if (!types.length) return 0;
  const start = types.reduce(
    (m, t) => (t.salesStart < m ? t.salesStart : m),
    types[0]!.salesStart,
  );
  const end = kigaliDate(ev.startsAt);
  const total = Math.max(1, daysBetween(start, end));
  return Math.min(1, Math.max(0, daysBetween(start, today) / total));
}

export type EventAlert = {
  kind: "sold-out" | "slow-sales" | "contract" | "close" | "profit" | "loss";
  tone: "success" | "warning" | "danger" | "info";
  text: string;
};
/**
 * The one derived signal for a card or row (S20 §8: alert > profit > countdown). "Slow sales" =
 * on sale with sell-through below 60% of the time gone. Lifecycle status stays separate.
 */
export function eventAlert(
  db: EvDb,
  ev: Event,
  today: string,
  s = eventSummary(db, ev.id),
): EventAlert | undefined {
  if (ev.status === "on-sale") {
    if (s.sold >= s.capacity)
      return { kind: "sold-out", tone: "success", text: "Sold out" };
    const elapsed = windowElapsed(
      db.ticketTypes.filter((t) => t.eventId === ev.id),
      ev,
      today,
    );
    const pace = elapsed * s.capacity;
    if (elapsed > 0.3 && s.sold < pace * 0.6)
      return {
        kind: "slow-sales",
        tone: "warning",
        text: `${Math.round((1 - s.sold / pace) * 100)}% below target`,
      };
  }
  if (ev.status === "completed")
    return { kind: "close", tone: "warning", text: "Ready to close" };
  if (ev.status === "closed")
    return s.profit >= 0
      ? { kind: "profit", tone: "success", text: "Profit" }
      : { kind: "loss", tone: "danger", text: "Loss" };
  return undefined;
}

/** Category colour slot (0–4) by display order; the same everywhere (bar, legend, chart). */
export const categorySlot = (i: number) => i % 5;

/** Cumulative tickets sold per day from the first sale to `until`, plus a straight-line projection to the event. */
export function salesPace(db: EvDb, eventId: string, today: string) {
  const ev = db.events.find((e) => e.id === eventId)!;
  const sales = db.ticketSales.filter(
    (s) => s.eventId === eventId && s.status === "paid",
  );
  const types = db.ticketTypes.filter((t) => t.eventId === eventId);
  const eventDay = kigaliDate(ev.startsAt);
  const first = types.length
    ? types.reduce(
        (m, t) => (t.salesStart < m ? t.salesStart : m),
        types[0]!.salesStart,
      )
    : addDays(eventDay, -30);
  const last = eventDay < today ? eventDay : today;
  const perDay = new Map<string, number>();
  for (const s of sales) {
    const d = kigaliDate(s.soldAt);
    perDay.set(d, (perDay.get(d) ?? 0) + s.qty);
  }
  const points: { date: string; sold?: number; projected?: number }[] = [];
  let run = 0;
  for (let d = first; d <= last; d = addDays(d, 1)) {
    run += perDay.get(d) ?? 0;
    points.push({ date: d, sold: run });
  }
  // Pace of the last 14 days, carried to the event day.
  const from = addDays(last, -14);
  let recent = 0;
  for (const [d, n] of perDay) if (d > from && d <= last) recent += n;
  const rate = recent / 14;
  let projected = run;
  if (last < eventDay) {
    points[points.length - 1]!.projected = run;
    for (let d = addDays(last, 1); d <= eventDay; d = addDays(d, 1)) {
      projected = Math.min(ev.capacity, projected + rate);
      points.push({ date: d, projected: Math.round(projected) });
    }
  }
  return {
    points,
    sold: run,
    projected: Math.round(projected),
    capacity: ev.capacity,
  };
}

/** Bucket a category name into the overview chart's three series. */
export function categoryGroup(name: string): "vip" | "early" | "regular" {
  const n = name.toLowerCase();
  if (n.includes("vip") || n.includes("table")) return "vip";
  if (n.includes("early")) return "early";
  return "regular";
}

/** Tickets sold per day between two dates, split VIP / Regular / Early bird. */
export function dailyTicketSales(
  db: Pick<DB, "ticketSales" | "ticketTypes">,
  from: string,
  to: string,
) {
  const tt = new Map(db.ticketTypes.map((t) => [t.id, t]));
  const days = new Map<
    string,
    { vip: number; regular: number; early: number; amount: number }
  >();
  for (let d = from; d <= to; d = addDays(d, 1))
    days.set(d, { vip: 0, regular: 0, early: 0, amount: 0 });
  for (const s of db.ticketSales) {
    if (s.status !== "paid") continue;
    const row = days.get(kigaliDate(s.soldAt));
    if (!row) continue;
    row[categoryGroup(tt.get(s.ticketTypeId)?.name ?? "")] += s.qty;
    row.amount += s.total;
  }
  return [...days.entries()].map(([date, r]) => ({
    date,
    ...r,
    total: r.vip + r.regular + r.early,
  }));
}

export type ChannelRow = {
  channel: TicketSale["channel"];
  label: string;
  count: number;
  amount: number;
  share: number;
};
/** Tickets and money per sales channel; shares are of tickets and add up to 100%. */
export function channelBreakdown(sales: TicketSale[]): ChannelRow[] {
  const paid = sales.filter((s) => s.status === "paid");
  const total = paid.reduce((n, s) => n + s.qty, 0);
  const by = new Map<
    TicketSale["channel"],
    { count: number; amount: number }
  >();
  for (const s of paid) {
    const r = by.get(s.channel) ?? { count: 0, amount: 0 };
    r.count += s.qty;
    r.amount += s.total;
    by.set(s.channel, r);
  }
  const rows = [...by.entries()]
    .map(([channel, r]) => ({
      channel,
      label: CHANNEL_LABEL[channel],
      ...r,
      share: total ? r.count / total : 0,
    }))
    .sort((a, b) => b.count - a.count);
  return rows;
}

/** Whole-percent shares that add up to exactly 100 (largest remainder). */
export function percentShares(values: number[]): number[] {
  const total = values.reduce((s, v) => s + v, 0);
  if (!total) return values.map(() => 0);
  const raw = values.map((v) => (v / total) * 100);
  const floor = raw.map(Math.floor);
  let left = 100 - floor.reduce((s, v) => s + v, 0);
  const order = raw
    .map((v, i) => [v - floor[i]!, i] as const)
    .sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) if (left-- > 0) floor[i]!++;
  return floor;
}

export type CostLine = {
  category: EventBudgetLine["category"];
  label: string;
  budget: number;
  actual: number;
  pending: number;
  missingReceipts: {
    billId: string;
    ref: string;
    amount: number;
    vendor: string;
  }[];
};
/** Budget vs actual per category (actual = approved/paid bills, net of VAT), in budget order. */
export function eventCosts(
  db: EvDb & Pick<DB, "documents">,
  eventId: string,
): CostLine[] {
  const bills = db.bills.filter(
    (b) =>
      b.source?.type === "event" &&
      b.source.id === eventId &&
      b.status !== "void" &&
      b.status !== "draft",
  );
  const receipted = new Set(
    db.documents.filter((d) => d.link?.type === "bill").map((d) => d.link!.id),
  );
  const catOf = (desc: string, code: string) => {
    // Bills don't store the event category; it's the budget line their description starts with.
    const lines: [EventBudgetLine["category"], RegExp][] = [
      ["venue", /^venue/i],
      ["production", /sound|stage|production/i],
      ["marketing", /poster|marketing|ads/i],
      ["staffing", /usher|staff/i],
      ["catering", /cater/i],
      ["logistics", /transport|logistic|generator/i],
      ["security", /security/i],
    ];
    return (
      lines.find(([, re]) => re.test(desc))?.[0] ??
      (code === "5400" ? "marketing" : "production")
    );
  };
  return db.eventBudgetLines
    .filter((b) => b.eventId === eventId)
    .map((b) => {
      const mine = bills.filter(
        (x) => catOf(x.description, x.ledgerCode) === b.category,
      );
      return {
        category: b.category,
        label: BUDGET_LABEL[b.category],
        budget: b.budgeted,
        actual: mine.reduce((s, x) => s + x.net, 0),
        pending: mine
          .filter((x) => x.status === "pending-approval")
          .reduce((s, x) => s + x.net, 0),
        missingReceipts: mine
          .filter((x) => x.status === "paid" && !receipted.has(x.id))
          .map((x) => ({
            billId: x.id,
            ref: x.ref,
            amount: x.net,
            vendor: x.supplierName,
          })),
      };
    });
}

/** P&L for one event: income lines, cost lines, totals; `forecast` adds projected ticket sales for upcoming events. */
export function eventMoney(
  db: EvDb & Pick<DB, "documents">,
  eventId: string,
  today: string,
) {
  const ev = db.events.find((e) => e.id === eventId)!;
  const s = eventSummary(db, eventId);
  const costs = eventCosts(db, eventId);
  const other = ev.otherIncome ?? [];
  const income = [
    {
      key: "tickets",
      label: "Ticket sales",
      amount: s.revenue,
      detail: `${s.sold.toLocaleString("en-US")} tickets · ${s.byType.length} categories`,
    },
    ...(["vendor-fees", "sponsorship"] as const).flatMap((k) => {
      const xs = other.filter((o) => o.kind === k);
      if (!xs.length) return [];
      const n = xs.reduce((a, o) => a + o.count, 0);
      return [
        {
          key: k,
          label: k === "sponsorship" ? "Sponsorship" : "Vendor stall fees",
          amount: xs.reduce((a, o) => a + o.amount, 0),
          detail:
            k === "sponsorship"
              ? `${n} partner${n === 1 ? "" : "s"} · ${xs.map((o) => o.label).join(", ")}`
              : `${n} vendors`,
        },
      ];
    }),
  ];
  const totalIncome = income.reduce((a, l) => a + l.amount, 0);
  const spent = costs.reduce((a, c) => a + c.actual, 0);
  const budget = costs.reduce((a, c) => a + c.budget, 0);
  const upcoming =
    kigaliDate(ev.startsAt) >= today && ev.status !== "cancelled";
  const pace = upcoming ? salesPace(db, eventId, today) : undefined;
  const avgPrice = s.sold ? s.revenue / s.sold : 0;
  const projectedTickets = pace
    ? Math.round((pace.projected - s.sold) * avgPrice)
    : 0;
  // Upcoming: costs are at least the budget; past: what was actually spent.
  const forecastCosts = upcoming ? Math.max(budget, spent) : spent;
  return {
    income,
    totalIncome,
    costs,
    spent,
    budget,
    net: totalIncome - spent,
    forecast: {
      income: totalIncome + projectedTickets,
      costs: forecastCosts,
      profit: totalIncome + projectedTickets - forecastCosts,
      isForecast: upcoming,
    },
  };
}

/** If every ticket sold: revenue, budget, profit and the break-even share (S21 preview). */
export function revenueProjection(
  categories: { price: number; quantity: number }[],
  budget: number | undefined,
) {
  const full = categories.reduce((s, c) => s + c.price * c.quantity, 0);
  return {
    full,
    budget,
    profit: budget === undefined ? undefined : full - budget,
    breakEven: budget !== undefined && full > 0 ? budget / full : undefined,
  };
}

export type ChecklistItem = {
  id: string;
  label: string;
  detail: string;
  state: "done" | "warning" | "blocked";
  href?: string;
};
/**
 * What must be true before an event can close (S25). Blockers: event not ended, unpaid
 * corporate orders, requisitions not reconciled, receipts missing, stall/sponsor money not received.
 */
export function closeChecklist(
  db: EvDb & Pick<DB, "documents" | "requisitions">,
  eventId: string,
  now: Date,
): ChecklistItem[] {
  const ev = db.events.find((e) => e.id === eventId)!;
  const base = `/events/${ev.slug}`;
  const sales = db.ticketSales.filter((s) => s.eventId === eventId);
  const pending = sales.filter((s) => s.status === "pending");
  const unbooked = sales.filter(
    (s) => s.status === "paid" && s.channel !== "comp" && !s.transactionId,
  );
  const imported = sales
    .filter((s) => s.channel === "imported")
    .reduce((n, s) => n + s.qty, 0);
  const refunds = sales.filter((s) => s.status === "refunded").length;
  const linked = db.requisitions.filter((r) => r.link?.type === "event" && r.link.id === eventId);
  // Receipts in, Finance still to reconcile: a warning, not a blocker.
  const reqs = linked.filter((r) => ["pending-approval", "changes-requested", "approved", "paid"].includes(r.status));
  const toReconcile = linked.filter((r) => r.status === "receipts-submitted");
  const missing = eventCosts(db, eventId).flatMap((c) =>
    c.missingReceipts.map((m) => ({ ...m, label: c.label })),
  );
  const unpaidOther = (ev.otherIncome ?? []).filter((o) => !o.received);
  const ended = now.getTime() >= Date.parse(ev.endsAt);
  return [
    {
      id: "ended",
      label: "Event has ended",
      detail: ended ? "Doors closed" : `Ends ${ev.endsAt.slice(0, 10)}`,
      state: ended ? "done" : "blocked",
    },
    {
      id: "sales",
      label: "All ticket sales recorded",
      detail: pending.length
        ? `${pending.length} corporate order${pending.length === 1 ? "" : "s"} unpaid`
        : unbooked.length
          ? `${unbooked.length} not booked`
          : `${sales.filter((s) => s.status === "paid").length} orders booked`,
      state: pending.length || unbooked.length ? "blocked" : "done",
      href: `${base}/sales`,
    },
    {
      id: "imported",
      label: "External sales imported",
      detail: imported ? `${imported} tickets` : "None to import",
      state: "done",
      href: `${base}/sales?channel=imported`,
    },
    {
      id: "refunds",
      label: "Refunds completed",
      detail: `${refunds} refunded`,
      state: "done",
      href: `${base}/sales?status=refunded`,
    },
    {
      id: "requisitions",
      label: "Requisitions reconciled",
      detail: reqs.length ? `${reqs.length} waiting for receipts` : toReconcile.length ? `${toReconcile.length} with Finance to reconcile` : "All reconciled",
      state: reqs.length ? "blocked" : toReconcile.length ? "warning" : "done",
      href: "/requisitions",
    },
    {
      id: "income",
      label: "Vendor fees and sponsors received",
      detail: unpaidOther.length
        ? unpaidOther.map((o) => o.label).join(", ") + " outstanding"
        : "All received",
      state: unpaidOther.length ? "blocked" : "done",
      href: `${base}/budget`,
    },
    {
      id: "receipts",
      label: missing.length ? "Receipt missing" : "Receipts attached",
      detail: missing.length
        ? missing
            .map(
              (m) =>
                `${m.label}, ${m.vendor} ${m.amount.toLocaleString("en-US")} RWF`,
            )
            .join("; ")
        : "Every paid cost has a receipt",
      state: missing.length ? "blocked" : "done",
      href: `${base}/budget`,
    },
  ];
}
export const canClose = (items: ChecklistItem[]) =>
  items.every((i) => i.state !== "blocked");

export type Verdict =
  | "valid"
  | "already-used"
  | "not-found"
  | "wrong-event"
  | "wrong-gate"
  | "refunded"
  | "unpaid"
  | "not-yet-open";
export type VerdictResult = {
  verdict: Verdict;
  ticket?: Ticket;
  ticketType?: TicketType;
  sale?: TicketSale;
  event?: Event;
  checkIn?: CheckIn;
  position?: { index: number; of: number; siblings: Ticket[] };
};
/**
 * Door verdict for a scanned code (S24). Pure so the scanner can run it offline on the cached
 * list; `localUsed` holds codes this device checked in but hasn't synced yet.
 */
export function checkInVerdict(
  data: Pick<
    DB,
    "events" | "tickets" | "ticketSales" | "ticketTypes" | "checkIns"
  >,
  input: {
    eventId: string;
    code: string;
    gate: string;
    now: Date;
    localUsed?: Map<string, CheckIn>;
    allowGate?: boolean;
  },
): VerdictResult {
  // A QR payload is "PEC1.<ticketId>.<signature>"; only the server can check the signature.
  const raw = input.code.trim();
  const [tag, id] = raw.split(".");
  const ticket = data.tickets.find((t) => (tag === "PEC1" ? t.id === id : t.code === raw.toUpperCase()));
  const event = data.events.find((e) => e.id === input.eventId);
  if (!ticket || !event) return { verdict: "not-found" };
  const sale = data.ticketSales.find((s) => s.id === ticket.saleId);
  const ticketType = data.ticketTypes.find((t) => t.id === ticket.ticketTypeId);
  const siblings = data.tickets.filter((t) => t.saleId === ticket.saleId);
  const position = {
    index: siblings.findIndex((t) => t.id === ticket.id) + 1,
    of: siblings.length,
    siblings,
  };
  const base = { ticket, sale, ticketType, position };
  if (ticket.eventId !== input.eventId)
    return {
      ...base,
      verdict: "wrong-event",
      event: data.events.find((e) => e.id === ticket.eventId),
    };
  if (
    ticket.status === "refunded" ||
    ticket.status === "cancelled" ||
    sale?.status === "refunded"
  )
    return { ...base, verdict: "refunded", event };
  if (sale?.status === "pending") return { ...base, verdict: "unpaid", event };
  const used =
    input.localUsed?.get(ticket.code) ??
    [...(input.localUsed?.values() ?? [])].find((c) => c.ticketId === ticket.id) ??
    data.checkIns.find((c) => c.ticketId === ticket.id);
  if (ticket.status === "used" || used)
    return { ...base, verdict: "already-used", event, checkIn: used };
  const doors = Date.parse(event.startsAt) - 3_600_000;
  if (!event.doorsOpenedAt && input.now.getTime() < doors)
    return { ...base, verdict: "not-yet-open", event };
  if (ticketType?.gate && ticketType.gate !== input.gate && !input.allowGate)
    return { ...base, verdict: "wrong-gate", event };
  return { ...base, verdict: "valid", event };
}

/** Doors open one hour before the start. */
export const doorsAt = (ev: Pick<Event, "startsAt">) =>
  new Date(Date.parse(ev.startsAt) - 3_600_000).toISOString();

/** Checked-in / sold for the door counter, per category (denominator = sold, S24 §8). */
export function doorCounter(
  data: Pick<DB, "tickets" | "ticketSales" | "ticketTypes" | "checkIns">,
  eventId: string,
  localUsed: Map<string, CheckIn> = new Map(),
) {
  const paid = new Set(
    data.ticketSales
      .filter((s) => s.eventId === eventId && s.status === "paid")
      .map((s) => s.id),
  );
  const tickets = data.tickets.filter(
    (t) => t.eventId === eventId && paid.has(t.saleId),
  );
  const used = new Set(
    data.checkIns.filter((c) => c.eventId === eventId).map((c) => c.ticketId),
  );
  for (const c of localUsed.values()) used.add(c.ticketId);
  const types = data.ticketTypes
    .filter((t) => t.eventId === eventId)
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const byType = types.map((t) => {
    const mine = tickets.filter((x) => x.ticketTypeId === t.id);
    return {
      ticketType: t,
      sold: mine.length,
      checkedIn: mine.filter((x) => used.has(x.id)).length,
    };
  });
  return {
    sold: tickets.length,
    checkedIn: byType.reduce((s, b) => s + b.checkedIn, 0),
    byType,
  };
}

/** One checkout (all sales sharing an order ref) with VAT split out of the inclusive total. */
export function orderView(
  db: Pick<DB, "ticketSales" | "tickets" | "ticketTypes" | "events" | "users">,
  orderRef: string,
) {
  const sales = db.ticketSales.filter(
    (s) => (s.orderRef ?? s.ref) === orderRef,
  );
  if (!sales.length) return undefined;
  const first = sales[0]!;
  const event = db.events.find((e) => e.id === first.eventId)!;
  const lines = sales.map((s) => {
    const tt = db.ticketTypes.find((t) => t.id === s.ticketTypeId)!;
    return {
      sale: s,
      ticketType: tt,
      qty: s.qty,
      unitPrice: s.qty ? s.total / s.qty : 0,
      total: s.total,
      tickets: db.tickets.filter((t) => t.saleId === s.id),
    };
  });
  const total = lines.reduce((a, l) => a + l.total, 0);
  const vat = total - netFromGross(total).net;
  return {
    orderRef,
    event,
    sale: first,
    lines,
    total,
    vat,
    net: total - vat,
    seller: db.users.find((u) => u.id === first.sellerId),
  };
}

/** Box-office totals for one seller on one day (shift line + shift summary). */
export function shiftSummary(
  db: Pick<DB, "ticketSales">,
  sellerId: string,
  day: string,
) {
  const mine = db.ticketSales.filter(
    (s) =>
      s.sellerId === sellerId &&
      kigaliDate(s.soldAt) === day &&
      s.status === "paid",
  );
  const byMethod = new Map<string, { count: number; amount: number }>();
  for (const s of mine) {
    const r = byMethod.get(s.method) ?? { count: 0, amount: 0 };
    r.count += s.qty;
    r.amount += s.total;
    byMethod.set(s.method, r);
  }
  return {
    orders: new Set(mine.map((s) => s.orderRef ?? s.ref)).size,
    tickets: mine.reduce((n, s) => n + s.qty, 0),
    total: mine.reduce((n, s) => n + s.total, 0),
    byMethod: [...byMethod.entries()].map(([method, r]) => ({ method, ...r })),
  };
}

/** Start of the event in Kigali as "YYYY-MM-DD" and "HH:MM". */
export const eventDay = (ev: Pick<Event, "startsAt">) =>
  kigaliDate(ev.startsAt);
export const eventTime = (iso: string) =>
  new Date(Date.parse(iso) + 2 * 3_600_000).toISOString().slice(11, 16);
/** Next free slug for a name ("kigali-jazz-night-2"). */
export function slugFor(name: string, taken: string[]): string {
  const base =
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "event";
  let s = RESERVED_EVENT_SLUGS.includes(base) ? `${base}-event` : base;
  for (let i = 2; taken.includes(s); i++) s = `${base}-${i}`;
  return s;
}
