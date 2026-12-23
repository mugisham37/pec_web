/** Server implementation of `data/contracts/events.ts`. See docs/integration-B0.md. */
import { ifMatch } from "../http/versions.ts";
import type { CheckIn, Event } from "../../domain/index.ts";
import type * as contract from "../contracts/events.ts";
import { ApiError, http, newKey } from "../http/client.ts";
import { checkInVerdict, type ChecklistItem, type VerdictResult } from "../selectors/events.ts";
import type { Me } from "./me.ts";
import { all, get, post, str } from "./real-estate-wire.ts";
import { uploadFile } from "./upload.ts";

// Constants and synchronous helpers.
export { periodRange, BUDGET_CATEGORIES } from "../rules/events.ts";
export { BUDGET_LABEL } from "../selectors/events.ts";

// Wire rows carry the domain shapes (see `real-estate-wire` for money and nulls).
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;

const path = (slug: string, rest = "") => `/events/${encodeURIComponent(slug)}${rest}`;

// The screens pass ids where the server routes take slugs.
const slugs = new Map<string, string>();
const billSlugs = new Map<string, string>();
const remember = <T extends { id: string; slug: string }>(ev: T) => (slugs.set(ev.id, ev.slug), ev);
async function slugOf(eventId: string): Promise<string> {
  if (!slugs.has(eventId)) await listEvents();
  const slug = slugs.get(eventId);
  if (!slug) throw new ApiError("Event not found.", "not-found");
  return slug;
}
const rememberBills = (slug: string, costs: Raw[]) => {
  for (const c of costs) for (const m of c.missingReceipts) billSlugs.set(m.billId, slug);
};

const idOf = (slug: string) => [...slugs].find(([, s]) => s === slug)?.[0];

const me = async () => (await http.get<Me>("/me")).data.user;

export const listEvents: typeof contract.listEvents = async () => {
  const { items } = await all<contract.EventRow>("/events");
  for (const r of items) remember(r.event);
  return items;
};

export const pageEvents: typeof contract.pageEvents = async (p) => {
  const d = await get<Awaited<ReturnType<typeof contract.pageEvents>>>("/events", p);
  for (const r of d.items) remember(r.event);
  return { ...d, nextCursor: d.nextCursor ?? null };
};

export const getEventsOverview: typeof contract.getEventsOverview = async (date, grain) => {
  const o = await get<Raw>("/events/overview", { date, grain });
  for (const r of o.rows) {
    remember(r.event);
    rememberBills(r.event.slug, r.money.costs);
  }
  return { ...o, user: "" };
};

export const getEvent: typeof contract.getEvent = async (slug) => {
  const d = await get<Raw>(path(slug));
  remember(d.event);
  rememberBills(slug, d.money.costs);
  for (const b of d.bills) billSlugs.set(b.id, slug);
  const { refundApprovals: refunds, ...rest } = d;
  return {
    ...rest,
    bills: d.bills.filter((b: Raw) => b.status !== "void" && b.status !== "draft"),
    refundApproval: refunds.length
      ? { decision: refunds.some((a: Raw) => a.status === "pending") ? "pending" : "approved" }
      : undefined,
  };
};

export const listEventSales: typeof contract.listEventSales = async (slug) => {
  const { items } = await all<contract.SaleRow>(path(slug, "/sales"));
  return items.sort((a, b) => b.sale.soldAt.localeCompare(a.sale.soldAt));
};

const attendee = (r: Raw) =>
      ({
        ticket: { id: r.id, code: r.code, holder: r.holder, status: r.status },
        ticketType: { name: r.ticketType },
        sale: { orderRef: r.orderRef, ref: r.orderRef, buyerPhone: r.buyerPhone, status: r.saleStatus },
        checkIn: r.checkedInAt ? { at: r.checkedInAt, gate: r.gate } : undefined,
      }) as unknown as contract.AttendeeRow;
export const listAttendees: typeof contract.listAttendees = async (slug) => (await all<Raw>(path(slug, "/attendees"))).items.map(attendee);
export const pageEventSales: typeof contract.pageEventSales = (slug, p) => get(path(slug, "/sales"), p);
export const pageAttendees: typeof contract.pageAttendees = async (slug, p) => {
  const d = await get<Raw>(path(slug, "/attendees"), p);
  return { ...d, items: d.items.map(attendee) };
};

export const getEventHistory: typeof contract.getEventHistory = async (slug) => get<Raw>(path(slug, "/history"));

export const getEventReport: typeof contract.getEventReport = async (slug) => {
  const r = await get<Raw>(path(slug, "/report"));
  remember(r.event);
  rememberBills(slug, r.money.costs);
  const base = `/events/${slug}`;
  const hrefs: Record<string, string> = {
    sales: `${base}/sales`,
    imported: `${base}/sales?channel=imported`,
    refunds: `${base}/sales?status=refunded`,
    requisitions: "/requisitions",
    income: `${base}/budget`,
    receipts: `${base}/budget`,
  };
  return { ...r, checklist: r.checklist.map((i: ChecklistItem) => ({ ...i, href: hrefs[i.id] })) };
};

export const createEventDraft: typeof contract.createEventDraft = async (b) => remember(await post<Event>("/events", b));

export const saveEventSetup: typeof contract.saveEventSetup = async (slug, patch) => {
  const steps: [string, object | undefined][] = [
    ["basics", patch.basics],
    ["categories", patch.categories && { categories: patch.categories.map((c) => ({ ...c, price: str(c.price) })), free: patch.free }],
    ["checkout", patch.checkout],
    ["budget", patch.budget && { budget: Object.fromEntries(Object.entries(patch.budget).map(([k, v]) => [k, str(v ?? 0)])) }],
  ];
  let saved: Event | undefined;
  for (const [step, body] of steps) if (body) saved = (await http.put<Event>(path(slug, `/setup/${step}`), body, ifMatch(idOf(slug)))).data;
  return saved ?? (await get<{ event: Event }>(path(slug))).event;
};

export const publishEvent: typeof contract.publishEvent = async (slug) =>
  post(path(slug, "/publish"), undefined, ifMatch(idOf(slug)));

export const discardEvent: typeof contract.discardEvent = async (slug) => {
  const { event } = await get<{ event: Event }>(path(slug));
  await http.delete(path(slug));
  // The server keeps the categories and budget; restore only needs the slug.
  return { event, ticketTypes: [], lines: [] };
};
export const restoreEvent: typeof contract.restoreEvent = async (s) => {
  await post(path(s.event.slug, "/restore"));
};

export const duplicateEvent: typeof contract.duplicateEvent = async (slug, name, date) =>
  remember(await post<Event>(path(slug, "/duplicate"), { name, date }));

export const postponeEvent: typeof contract.postponeEvent = async (slug, date, time, reason) =>
  post(path(slug, "/postpone"), { date, time, reason }, ifMatch(idOf(slug)));

export const cancelEvent: typeof contract.cancelEvent = async (slug, reason) => {
  const r = await post<{ approvals: number; refunded: number; amount: number }>(path(slug, "/cancel"), {
    reason: reason && reason.trim().length >= 3 ? reason : "Event cancelled",
  });
  return { orders: r.approvals + r.refunded, amount: r.amount };
};

export const sendUpdateToHolders: typeof contract.sendUpdateToHolders = async (slug, message, channel) => {
  return post(path(slug, "/messages"), { message, channel });
};

export const setCategoryPaused: typeof contract.setCategoryPaused = async (id, paused) => post(`/ticket-types/${id}/pause`, { paused }, ifMatch(id));
export const addCategoryQuantity: typeof contract.addCategoryQuantity = async (id, extra) => post(`/ticket-types/${id}/quantity`, { extra }, ifMatch(id));

export const listSellable: typeof contract.listSellable = async () => {
  const [data, seller] = await Promise.all([get<Raw>("/box-office/sellable"), me()]);
  for (const e of data.events) remember(e.event);
  return { ...data, seller };
};

export const lookupBuyer: typeof contract.lookupBuyer = async (phone) => (await get<Raw>("/box-office/buyers", { phone })) || null;

// A retry of the same basket reuses its key, so a lost response can't sell twice.
const orderKeys = new Map<string, string>();
export const sellOrder: typeof contract.sellOrder = async (input) => {
  const { eventId, ...body } = input;
  const url = path(await slugOf(eventId), "/orders");
  const id = url + JSON.stringify(body);
  const key = orderKeys.get(id) ?? newKey();
  orderKeys.set(id, key);
  try {
    const r = (await http.post<Raw>(url, body, { idempotencyKey: key })).data;
    orderKeys.delete(id);
    return { orderRef: r.orderRef, tickets: r.tickets.length, total: Number(r.total), smsFailed: false };
  } catch (e) {
    if (!(e instanceof ApiError && e.code === "network")) orderKeys.delete(id);
    throw e;
  }
};

export const getOrder: typeof contract.getOrder = async (orderRef) => {
  const o = await get<Raw>(`/ticket-orders/${encodeURIComponent(orderRef)}`);
  return { ...o, seller: o.seller ? { name: o.seller } : undefined };
};

export const getShift: typeof contract.getShift = async () => {
  const [shift, seller] = await Promise.all([get<Raw>("/box-office/shift"), me()]);
  return { ...shift, seller };
};

export const refundSale: typeof contract.refundSale = async (saleId, reason) => {
  const r = await post<{ status: string }>(`/ticket-sales/${saleId}/refund`, { reason });
  return { approval: r.status === "pending-approval" };
};
export const markSalePaid: typeof contract.markSalePaid = async (saleId, reference) => post(`/ticket-sales/${saleId}/mark-paid`, { reference });

// ── Door ───────────────────────────────────────────────────────────

const doorLists = new Map<string, contract.CheckInList>();

export const getCheckInList: typeof contract.getCheckInList = async (slug) => {
  const [list, ctx] = await Promise.all([get<Raw>(path(slug, "/check-in/list")), get<Raw>(path(slug, "/check-in/context"))]);
  const eventId: string = remember(ctx.event).id;
  const out = {
    ...list,
    events: list.events.map((e: Raw) => (e.id === eventId ? ctx.event : e)),
    ticketSales: list.ticketSales.map((s: Raw) => ({ ...s, eventId })),
    checkIns: list.checkIns.filter((c: Raw) => !c.conflict),
  } as contract.CheckInList;
  doorLists.set(eventId, out);
  return out;
};

export const getDoorContext: typeof contract.getDoorContext = async (slug) => {
  const cacheKey = `pec.door.context.${slug}`;
  try {
    const [ctx, user] = await Promise.all([get<Raw>(path(slug, "/check-in/context")), me()]);
    remember(ctx.event);
    const out = { ...ctx, user, ticketTypes: ctx.counter.byType.map((b: Raw) => b.ticketType) };
    localStorage.setItem(cacheKey, JSON.stringify(out));
    return out;
  } catch (e) {
    // So the scanner can be reopened without signal.
    const cached = e instanceof ApiError && e.code === "network" ? localStorage.getItem(cacheKey) : null;
    if (!cached) throw e;
    const out = JSON.parse(cached);
    remember(out.event);
    return out;
  }
};

/** Server verdict; the cached list adds what the panel shows about the order. */
export const checkIn: typeof contract.checkIn = async (eventId, code, gate, opts = {}) => {
  const slug = await slugOf(eventId);
  const r = await post<Raw>(path(slug, "/check-ins"), { code, gate, deviceId: opts.deviceId ?? "web", allowGate: opts.allowGate });
  if (!r.ticket) return { verdict: r.verdict };
  let list = doorLists.get(eventId);
  if (!list?.tickets.some((t) => t.id === r.ticket.id)) list = await getCheckInList(slug);
  const local = checkInVerdict(list, { eventId, code: r.ticket.code, gate, now: new Date() });
  return {
    ...local,
    verdict: r.verdict,
    ticket: { ...local.ticket, ...r.ticket },
    ticketType: { ...local.ticketType, ...r.ticketType },
    checkIn: r.checkIn,
  } as VerdictResult;
};

export const syncCheckIns: typeof contract.syncCheckIns = async (eventId, queue) => {
  const url = path(await slugOf(eventId), "/check-ins/sync");
  let synced = 0;
  const conflicts: { code: string; other: CheckIn }[] = [];
  const rejected: string[] = [];
  // The server takes 500 at a time; replaying a batch is harmless.
  for (let i = 0; i < queue.length; i += 500) {
    const scans = queue.slice(i, i + 500).map(({ code, gate, deviceId, at }) => ({ code, gate, deviceId, at }));
    const r = await post<Raw>(url, { scans });
    synced += r.synced;
    conflicts.push(...r.conflicts);
    rejected.push(...r.results.filter((x: Raw) => x.result === "rejected").map((x: Raw) => `${x.code} (${x.verdict})`));
  }
  return { synced, conflicts, rejected };
};

export const undoCheckIn: typeof contract.undoCheckIn = async (id) => (await http.delete<CheckIn>(`/check-ins/${id}`)).data;
export const openDoors: typeof contract.openDoors = async (eventId) => post(path(await slugOf(eventId), "/doors/open"));

// ── Close, documents ───────────────────────────────────────────────

async function upload(slug: string, route: "/receipts" | "/documents", name: string, file?: File, billId?: string) {
  if (!file) throw new ApiError("Choose the file again.", "invalid");
  const uploadKey = await uploadFile(file);
  return post<Raw>(path(slug, route), { uploadKey, name, billId });
}

export const attachReceipt: typeof contract.attachReceipt = async (billId, fileName, _size, file) => {
  const slug = billSlugs.get(billId);
  if (!slug) throw new ApiError("Reload the page and try again.", "not-found");
  return upload(slug, "/receipts", fileName, file, billId);
};
export const addEventDocument: typeof contract.addEventDocument = async (slug, fileName, _size, file) =>
  upload(slug, "/documents", fileName, file);

export const getReceiptReminder: typeof contract.getReceiptReminder = async (billId) => {
  const slug = billSlugs.get(billId);
  if (!slug) return null;
  const [d, user] = await Promise.all([get<Raw>(path(slug)), me()]);
  const bill = d.bills.find((b: Raw) => b.id === billId);
  const to = d.team.find((u: Raw) => u.id !== user.id) ?? d.team[0];
  return bill && to ? { bill, eventName: d.event.name, to } : null;
};

export const sendReceiptReminder: typeof contract.sendReceiptReminder = async (billId, toUserId, message) => {
  const slug = billSlugs.get(billId);
  if (!slug) throw new ApiError("Reload the page and try again.", "not-found");
  return post(path(slug, "/receipt-reminders"), { billId, toUserId, message });
};

export const markIncomeReceived: typeof contract.markIncomeReceived = async (slug, incomeId) =>
  post(path(slug, `/income/${incomeId}/received`), {});
export const addLesson: typeof contract.addLesson = async (slug, text) => post(path(slug, "/lessons"), { text });
export const closeEvent: typeof contract.closeEvent = async (slug, reason) => post(path(slug, "/close"), { reason }, ifMatch(idOf(slug)));

// ── Tasks, venues ──────────────────────────────────────────────────

export const setTaskDone: typeof contract.setTaskDone = async (id, done) => (await http.patch(`/event-tasks/${id}`, { done }, ifMatch(id))).data;
export const createTask: typeof contract.createTask = async ({ eventId, ...body }) => {
  const slug = await slugOf(eventId);
  const task = await post<Raw>(path(slug, "/tasks"), body);
  return { task, event: (await get<{ event: Event }>(path(slug))).event };
};
export const removeTask: typeof contract.removeTask = async (id) => {
  await http.delete(`/event-tasks/${id}`);
};
export const listAssignees: typeof contract.listAssignees = async () => get("/events/assignees");

export const listVenues: typeof contract.listVenues = async () =>
  (await get<{ name: string; capacity?: number }[]>("/events/venues")).map((v) => ({ name: v.name, capacity: v.capacity ?? 0 }));
export const pricesFor: typeof contract.pricesFor = async (type) => (await get<string[]>("/events/price-suggestions", { type })).map(Number);

// ── Extra server commands ─────────────

export const resendTicketSms = async (orderRef: string) => {
  await post(`/ticket-orders/${encodeURIComponent(orderRef)}/resend-sms`);
};
export type LinkableBill = { id: string; ref: string; supplierName: string; description: string; net: number; billDate: string; status: string };
export const listLinkableBills = async (slug: string, q: string) =>
  (await get<{ items: LinkableBill[] }>(path(slug, "/linkable-bills"), { q: q.trim() || undefined, limit: 50 })).items;
export const linkEventBill = async (slug: string, billId: string, budgetCategory?: string) => {
  await http.put(path(slug, `/bills/${billId}`), { budgetCategory });
};
export const unlinkEventBill = async (slug: string, billId: string) => {
  await http.delete(path(slug, `/bills/${billId}`));
};
