import type { Bill, CheckIn, Document, Event, EventBudgetLine, EventTask, PaymentMethod, Ticket, TicketSale, TicketType } from "../../domain/index.ts";
import { vatOnNet, withholding } from "../../domain/rules.ts";
import { addDays, at, daysBetween, today } from "../clock.ts";
import { accountForMethod, LEDGER, ACCOUNT, type Ledger } from "./ledger.ts";
import { pad, personName, phone, type Rng } from "./rng.ts";
import { userId } from "./people.ts";

const EV_MGR = userId("Eric Habimana");
type E = [slug: string, name: string, type: Event["type"], venue: string, date: string, time: string, status: Event["status"], capacity: number, soldShare: number, types: [string, number, number][]];
const EVENTS: E[] = [
  ["rwanda-fashion-week-2026", "Rwanda Fashion Week 2026", "festival", "Intare Arena", "2026-07-18", "18:00", "closed", 500, 0.86, [["Regular", 10_000, 380], ["VIP", 30_000, 120]]],
  ["bk-arena-gospel-night", "BK Arena Gospel Night", "concert", "BK Arena", "2026-08-15", "17:00", "closed", 700, 0.92, [["Regular", 5_000, 550], ["VIP", 20_000, 150]]],
  ["kigali-tech-summit", "Kigali Tech Summit", "conference", "Kigali Convention Centre", "2026-09-10", "08:30", "closed", 400, 0.81, [["Delegate", 50_000, 340], ["Startup pass", 20_000, 60]]],
  ["inzozi-comedy-night", "Inzozi Comedy Night", "concert", "Camp Kigali", "2026-10-03", "19:00", "closed", 450, 0.95, [["Regular", 8_000, 350], ["VIP", 25_000, 100]]],
  ["kigali-fitness-fest", "Kigali Fitness Fest", "sport", "Intare Arena", "2026-11-07", "07:00", "closed", 400, 0.62, [["Runner", 5_000, 350], ["Family pack", 15_000, 50]]],
  ["kigali-food-festival", "Kigali Food Festival", "festival", "Camp Kigali", "2026-12-14", "11:00", "completed", 600, 0.88, [["Day pass", 5_000, 450], ["Tasting pass", 15_000, 150]]],
  ["kigali-jazz-night", "Kigali Jazz Night", "concert", "Kigali Convention Centre", "2026-12-27", "19:00", "on-sale", 600, 0.69, [["Early bird", 15_000, 150], ["Regular", 25_000, 330], ["VIP table seat", 60_000, 120]]],
  ["new-year-countdown", "New Year Countdown", "concert", "BK Arena", "2026-12-31", "21:00", "on-sale", 800, 0.41, [["Regular", 10_000, 600], ["VIP", 40_000, 200]]],
  ["new-year-gala-dinner", "New Year Gala Dinner", "gala", "Kigali Marriott Hotel", "2026-12-31", "20:00", "on-sale", 150, 0.27, [["Dinner seat", 120_000, 130], ["Table of 10", 1_100_000, 2]]],
  ["kwita-izina-after-party", "Kwita Izina After-party", "festival", "BK Arena", "2027-01-18", "21:00", "planning", 1200, 0, [["Regular", 10_000, 1000], ["VIP", 35_000, 200]]],
];
const BUDGET: [EventBudgetLine["category"], number, string][] = [
  ["venue", 0.3, "Venue hire"], ["production", 0.25, "Sound & stage"], ["marketing", 0.15, "Posters & social ads"],
  ["staffing", 0.12, "Ushers & door staff"], ["catering", 0.08, "Artist & crew catering"], ["logistics", 0.05, "Transport"], ["security", 0.05, "Security"],
];
const VENDORS: Record<EventBudgetLine["category"], string> = { venue: "", production: "Kigali Sound Pro", marketing: "Isano Studio", staffing: "Umurava Staffing", catering: "Heaven Restaurant", logistics: "Volcano Express", security: "KK Security Ltd" };
/** Sponsors and vendor stalls per event slug: [sponsor, amount, vendors, fee per stall]. */
const OTHER: Record<string, [string, number, number, number]> = {
  "rwanda-fashion-week-2026": ["Inyange Industries", 1_500_000, 12, 40_000],
  "bk-arena-gospel-night": ["Bank of Kigali", 1_000_000, 8, 25_000],
  "kigali-tech-summit": ["MTN Rwanda", 4_000_000, 10, 60_000],
  "inzozi-comedy-night": ["Airtel Rwanda", 600_000, 6, 20_000],
  "kigali-fitness-fest": ["Rwanda Fitness Club", 400_000, 10, 15_000],
  "kigali-food-festival": ["MTN Rwanda", 250_000, 24, 30_000],
  "kigali-jazz-night": ["Bank of Kigali", 3_000_000, 12, 60_000],
  "new-year-countdown": ["Primus", 2_000_000, 15, 40_000],
};
const PERKS: Record<string, string> = { VIP: "Lounge · 2 drinks", "VIP table seat": "Reserved table · welcome drink", "Table of 10": "Private table for 10", "Tasting pass": "6 tasting tokens", "Family pack": "2 adults + 2 children" };
const LESSONS: [string, string][] = [["Fabrice Nkusi", "Book the generator early — 30% cheaper."], ["Eric Habimana", "Tasting passes sold out 5 days before — add 100 more."], ["Aline Mukamana", "Move the vendor zone closer to the stage."]];
const DOOR = [userId("Emmanuel Twagira"), userId("Josiane Mutesi"), userId("Kevin Rukundo")];

export function seedEvents(rng: Rng, ledger: Ledger) {
  const events: Event[] = [];
  const ticketTypes: TicketType[] = [];
  const ticketSales: TicketSale[] = [];
  const tickets: Ticket[] = [];
  const checkIns: CheckIn[] = [];
  const eventBudgetLines: EventBudgetLine[] = [];
  const eventTasks: EventTask[] = [];
  const bills: Bill[] = [];
  const documents: Document[] = [];

  EVENTS.forEach(([slug, name, type, venue, date, time, status, capacity, soldShare, types], ei) => {
    const id = `evt-${slug}`;
    const startsAt = at(date, time);
    const ev: Event = {
      id, slug, name, type, venue, startsAt, endsAt: at(type === "festival" || type === "conference" ? date : date, type === "sport" ? "12:00" : "23:30"),
      createdAt: at(addDays(date, -90)), createdBy: EV_MGR, description: `${name} at ${venue}, organised by PEC Events.`,
      organizerId: EV_MGR, team: [EV_MGR, userId("Aline Mukamana"), userId("Fabrice Nkusi")], capacity,
      expectedAttendance: Math.round(capacity * 0.85), status, poster: `/images/events/${slug}.jpg`,
      ref: `EVT-2026-${pad(24 + ei)}`, gates: ["Gate 1", "Gate 2"],
      checkout: { collectPhone: true, refundsUntilHours: 48, comps: 30, showRemaining: false },
    };
    const other = OTHER[slug];
    if (other) {
      const received = date <= today();
      ev.otherIncome = [
        { id: `oi-${slug}-s`, kind: "sponsorship", label: other[0], amount: other[1], count: 1, received: received || status === "on-sale" },
        { id: `oi-${slug}-v`, kind: "vendor-fees", label: "Vendor stalls", amount: other[2] * other[3], count: other[2], received },
      ];
    }
    if (status === "closed") Object.assign(ev, { closedAt: at(addDays(date, 9), "16:00"), closedBy: EV_MGR });
    if (slug === "kigali-food-festival") ev.lessons = LESSONS.map(([who, text], li) => ({ id: `les-${li + 1}`, authorId: userId(who), text, at: at(addDays(date, 2 + li), "10:00") }));
    events.push(ev);
    const salesStart = addDays(date, -60);
    const salesEnd = date;
    const tts = types.map(([tn, price, quantity], ti): TicketType => ({
      id: `tt-${slug}-${ti + 1}`, createdAt: ev.createdAt, eventId: id, name: tn, price, quantity, salesStart,
      // Early bird closes 17 days before the event.
      salesEnd: tn.toLowerCase().startsWith("early") ? addDays(date, -17) : salesEnd, sort: ti, maxPerOrder: 10,
      ...(PERKS[tn] && { perks: PERKS[tn] }), ...(tn.startsWith("VIP") && { gate: "Gate 2" }),
    }));
    ticketTypes.push(...tts);

    // Sales until the target share is reached, never past capacity per type.
    const sold = new Map(tts.map((t) => [t.id, 0]));
    const lastDay = date < today() ? date : today();
    const window = Math.max(1, daysBetween(salesStart, lastDay));
    let guard = 0;
    let pendingLeft = date > today() ? 1 : 0;
    while (guard++ < 2000) {
      const total = [...sold.values()].reduce((s, n) => s + n, 0);
      if (total >= capacity * soldShare) break;
      const tt = rng.weighted(tts.map((t) => [t, t.quantity] as const));
      const qty = Math.min(tt.name.startsWith("Table") ? 1 : rng.weighted([[1, 4], [2, 5], [3, 2], [4, 1]] as const), tt.quantity - sold.get(tt.id)!);
      if (qty <= 0) continue;
      sold.set(tt.id, sold.get(tt.id)! + qty);
      // Sales accelerate towards the event.
      const day = addDays(salesStart, Math.floor(window * Math.sqrt(rng.next())));
      const channel = rng.weighted([["box-office", 35], ["online", 30], ["momo-link", 30], ["corporate", 5]] as const);
      const method: PaymentMethod = channel === "corporate" ? "bank" : channel === "box-office" ? rng.weighted([["cash", 5], ["momo", 4], ["card", 1]] as const) : channel === "online" ? rng.pick(["card", "momo", "airtel"] as const) : rng.pick(["momo", "airtel"] as const);
      const refunded = date < today() && rng.chance(0.01);
      const buyer = personName(rng);
      const sale: TicketSale = {
        id: `ts-${pad(ticketSales.length + 1, 5)}`, ref: `TKT-2026-${pad(ticketSales.length + 1, 5)}`, createdAt: at(day, `${rng.int(8, 20)}:${rng.int(10, 59)}`),
        eventId: id, ticketTypeId: tt.id, qty, total: qty * tt.price, method, channel, buyerName: buyer, buyerPhone: phone(rng), soldAt: "", status: refunded ? "refunded" : "paid", ...(refunded && { refundedAt: at(addDays(day, 2), "10:00") }),
        ...(channel === "box-office" && { sellerId: rng.pick(DOOR) }),
      };
      sale.soldAt = sale.createdAt;
      sale.orderRef = sale.ref;
      // One corporate order per upcoming event is still waiting for its bank transfer.
      if (channel === "corporate" && pendingLeft > 0) {
        pendingLeft--;
        sale.status = "pending";
      }
      // Box-office cash is banked into BK the same day.
      if (sale.status !== "pending") sale.transactionId = ledger.add({ date: day, amount: sale.total, direction: "in", accountId: method === "cash" ? ACCOUNT.bk : accountForMethod(method), ledgerCode: LEDGER.tickets, departmentId: "events", method, description: `${qty} × ${tt.name} – ${name}`, counterparty: buyer, source: { type: "ticket-sale", id: sale.id } });
      if (refunded) ledger.add({ date: addDays(day, 2), amount: sale.total, direction: "out", accountId: method === "cash" ? ACCOUNT.bk : accountForMethod(method), ledgerCode: LEDGER.salesReturns, departmentId: "events", method, description: `Ticket refund ${sale.ref}`, counterparty: buyer, source: { type: "ticket-sale", id: sale.id } });
      ticketSales.push(sale);
      for (let k = 0; k < qty; k++) {
        const tk: Ticket = { id: `tk-${sale.id}-${k + 1}`, code: `PEC${ei}${pad(tickets.length + 1, 5)}${"ABCDEFGHJKLMNPQRSTUVWXYZ"[rng.int(0, 23)]}`, saleId: sale.id, ticketTypeId: tt.id, eventId: id, holder: k === 0 ? buyer : `${buyer} +${k}`, status: refunded ? "refunded" : "valid" };
        if (!refunded && date <= today() && rng.chance(0.9)) {
          tk.status = "used";
          const offline = rng.chance(0.08);
          checkIns.push({ id: `ci-${tk.id}`, ticketId: tk.id, eventId: id, at: at(date, `${String(Number(time.slice(0, 2)) - 1 + rng.int(0, 2)).padStart(2, "0")}:${rng.int(10, 59)}`), gate: rng.pick(["Gate 1", "Gate 2"]), deviceId: `scanner-${rng.int(1, 4)}`, staffId: rng.pick(DOOR), offlineSynced: offline });
        }
        tickets.push(tk);
      }
    }

    // Budget lines from the plan; bills for spent categories.
    const budget = Math.round((capacity * types.reduce((s, t) => s + t[1] * t[2], 0) / types.reduce((s, t) => s + t[2], 0) * 0.6) / 100_000) * 100_000;
    BUDGET.forEach(([category, share, label], bi) => {
      const budgeted = Math.round((budget * share) / 50_000) * 50_000;
      eventBudgetLines.push({ id: `ebl-${slug}-${category}`, eventId: id, category, budgeted });
      const spent = date <= today() ? true : status === "on-sale" && bi < 2;
      if (!spent || status === "planning") return;
      const net = Math.round((budgeted * (0.85 + rng.next() * 0.25)) / 5_000) * 5_000;
      const billDate = addDays(date, date <= today() ? -3 + bi : -20 + bi);
      const vendor = VENDORS[category] || venue;
      // The food festival is fully invoiced and paid so only its missing receipt blocks closing.
      const paid = billDate < addDays(today(), -5) || slug === "kigali-food-festival";
      const bill: Bill = {
        id: `bill-${slug}-${category}`, ref: `BILL-2026-${pad(300 + bills.length)}`, createdAt: at(billDate), createdBy: EV_MGR, supplierName: vendor, departmentId: "events", ledgerCode: category === "marketing" ? LEDGER.marketing : category === "logistics" ? LEDGER.transport : LEDGER.eventCosts,
        description: `${label} – ${name}`, net, vat: category === "staffing" ? 0 : vatOnNet(net), withholding: category === "staffing" ? withholding(net) : 0,
        billDate, dueDate: addDays(billDate, 14), status: paid ? "paid" : net > 2_000_000 ? "pending-approval" : "approved", source: { type: "event", id },
      };
      if (paid) {
        bill.paidAt = addDays(billDate, 5) > today() ? today() : addDays(billDate, 5);
        bill.transactionId = ledger.add({ date: bill.paidAt, amount: bill.net + bill.vat - bill.withholding, direction: "out", accountId: ACCOUNT.bk, ledgerCode: bill.ledgerCode, departmentId: "events", method: "bank", description: bill.description, counterparty: vendor, source: { type: "bill", id: bill.id } });
      }
      bills.push(bill);
      // Paid bills carry their receipt, except the food festival's transport (the S25 blocker).
      if (paid && !(slug === "kigali-food-festival" && category === "logistics"))
        documents.push({ id: `doc-rcpt-${bill.id}`, createdAt: at(bill.paidAt!), createdBy: EV_MGR, name: `Receipt – ${vendor}.pdf`, folder: "receipts", mime: "application/pdf", sizeBytes: 180_000 + bi * 7_000, version: 1, uploaderId: EV_MGR, uploadedAt: at(bill.paidAt!), link: { type: "bill", id: bill.id }, locked: false, confidential: false });
    });

    if (date >= addDays(today(), -7)) {
      ["Confirm venue layout", "Print wristbands", "Brief door staff", "Sound check", "Post-event reconciliation"].forEach((title, ti) => {
        const due = addDays(date, [-14, -5, -1, 0, 3][ti]);
        eventTasks.push({ id: `task-${slug}-${ti + 1}`, createdAt: ev.createdAt, createdBy: EV_MGR, eventId: id, title, assigneeId: [EV_MGR, userId("Aline Mukamana"), userId("Emmanuel Twagira"), userId("Fabrice Nkusi"), userId("Jeanne Uwamahoro")][ti], due, ...(due < today() && { doneAt: at(due, "15:00") }) });
      });
    }
  });

  return { events, ticketTypes, ticketSales, tickets, checkIns, eventBudgetLines, eventTasks, bills, documents };
}
