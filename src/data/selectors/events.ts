import type {
CheckIn,
Event,
EventBudgetLine,
Ticket,
TicketSale,
TicketType,
} from "../../domain/index.ts";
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
  agent: "Agent",
  corporate: "Bank transfer (corporate)",
  imported: "Imported (external)",
  comp: "Complimentary",
};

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

export type EventAlert = {
  kind: "sold-out" | "slow-sales" | "contract" | "close" | "profit" | "loss";
  tone: "success" | "warning" | "danger" | "info";
  text: string;
};

export type ChannelRow = {
  channel: TicketSale["channel"];
  label: string;
  count: number;
  amount: number;
  share: number;
};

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
export const eventTime = (iso: string) =>
  new Date(Date.parse(iso) + 2 * 3_600_000).toISOString().slice(11, 16);
