/** `/api/v1/event-ops/*`: event records, gate, cash-up and dashboard (server: src/events/ops). */
import { http, newKey } from "./client.ts";

export type OpsRecord = {
  id: string;
  kind: string;
  title: string;
  status: string;
  amount: string;
  code?: string | null;
  partyId?: string | null;
  startsAt?: string | null;
  endsAt?: string | null;
  version: number;
  data: Record<string, unknown>;
  /** Commands allowed from the current status. */
  actions: string[];
};
export type EventRef = { id: string; slug: string; name: string; status: string };
export type TypeRef = { id: string; name: string; price: string | number };
export type Dashboard = {
  money: { tickets: string; other: string; costs: string; profit: string; budget: string; breakEvenTickets: number | null };
  sales: { sold: number; capacity: number; issued: number; comps: number; refunded: number };
  permits: { id: string; title: string; status: string; expiresAt?: string | null }[];
  openIncidents: number;
  survey: { asked: number; answered: number; nps: number | null };
};
export type Occupancy = {
  total: number;
  capacity: number;
  alert: "ok" | "near" | "full";
  zones: { id: string; name: string; inside: number; capacity: number; alert: "ok" | "near" | "full" }[];
  gates: { gate: string; scansPerMinute: number }[];
};
export type GateResult = { verdict: string; reentry?: boolean; occupancy: number; holder?: { name: string; role: string; photo?: string } };

const get = async <T>(url: string, params?: object) => (await http.get<T>(url, { params })).data;
const post = async <T>(url: string, body: unknown = {}, key = newKey()) => (await http.post<T>(url, body, { idempotencyKey: key })).data;
const at = (slug: string) => `/event-ops/events/${encodeURIComponent(slug)}`;

export const events = async () => (await get<{ items: { event: EventRef }[] }>("/events", { limit: 100 })).items.map((r) => r.event);
export const ticketTypes = async (slug: string) => (await get<{ ticketTypes: TypeRef[] }>(`/events/${encodeURIComponent(slug)}`)).ticketTypes;
export const users = () => get<{ items?: { id: string; name: string }[] } | { id: string; name: string }[]>("/events/assignees").then((r) => (Array.isArray(r) ? r : (r.items ?? [])));
export const records = async (kind: string, event?: string) => (await get<{ items: OpsRecord[] }>("/event-ops/records", { kind, event })).items;
export const create = (body: object, key?: string) => post<OpsRecord>("/event-ops/records", body, key);
export const update = async (id: string, body: object) => (await http.patch<OpsRecord>(`/event-ops/records/${id}`, body)).data;
export const act = (id: string, action: string, body: object = {}, key?: string) => post<{ paymentId?: string }>(`/event-ops/records/${id}/actions/${action}`, body, key);
export const decide = (id: string, verb: "approve" | "reject", body: object = {}) => post(`/event-ops/requests/${id}/${verb}`, body);
export const ticketAction = (code: string, action: string, body: object) => post(`/event-ops/tickets/${encodeURIComponent(code)}/${action}`, body);
export const dashboard = (slug: string) => get<Dashboard>(`${at(slug)}/dashboard`);
export const occupancy = (slug: string) => get<Occupancy>(`${at(slug)}/occupancy`);
export const gate = (slug: string, body: object) => post<GateResult>(`${at(slug)}/gate`, body);
export const eventCommand = (slug: string, verb: "offer-choice" | "survey" | "migrate-income") => post<{ sent?: number; moved?: number }>(`${at(slug)}/${verb}`);
export const cashUp = (slug: string, body: { counted: string; note?: string }) => post(`${at(slug)}/cashup`, body);
export const waitingRoom = async (slug: string, size: number | null) => (await http.patch(`/events/${encodeURIComponent(slug)}/waiting-room`, { size })).data;

export type Venue = { id: string; name: string; capacity?: number | null };
export type MapSeat = { id: string; label: string; row: string; section: string; priceZone?: string; accessible?: boolean };
export const venues = () => get<{ items?: Venue[] } | Venue[]>("/events/venues").then((r) => (Array.isArray(r) ? r : (r.items ?? [])));
export const seatMap = async (venueId: string) => (await get<{ seats: MapSeat[] }>(`/locations/venues/${venueId}/seat-map`)).seats;
export const saveSeatMap = async (venueId: string, body: object) => (await http.put(`/locations/venues/${venueId}/seat-map`, body)).data;

export type Quote = { total: string; fees: string; discount: string; lines: { id: string; qty: number; unitPrice: string }[]; error?: string };
/** The shared checkout's price for a counter basket (booking fee, price steps, promotions). */
export const quote = (lines: { id: string; qty: number }[]) => post<Quote>("/checkout/price", { channel: "box-office", lines: lines.map((l) => ({ type: "ticket-type", ...l })) });
export const sellableTypes = async () =>
  (await get<{ events: { event: EventRef; ticketTypes: TypeRef[] }[] }>("/box-office/sellable")).events.flatMap((e) => e.ticketTypes.map((t) => ({ value: t.id, label: `${e.event.name} – ${t.name}` })));
export const templates = async () => (await get<{ items: { id: string; name: string; active: boolean }[] }>("/document-templates", { limit: 100 })).items.filter((t) => t.active).map((t) => ({ value: t.id, label: t.name }));
