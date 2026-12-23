import { money, publicHttp, read, send } from "./client.ts";

export type EventCard = { slug: string; name: string; type?: string; description?: string | null; venue: string; startsAt: string; endsAt?: string; poster?: string | null; status: string; waitingRoom?: boolean };
export type TicketType = { id: string; name: string; price: number; fee?: string; admits?: number; perks?: string | null; description?: string | null; maxPerOrder?: number | null; onSale: boolean; soldOut: boolean; lowStock?: number };
export type Seat = { id: string; label: string; row: string; section: string; priceZone?: string; accessible?: boolean; available: boolean };
export type EventDetail = EventCard & { ticketTypes: TicketType[] };
export type Ticket = { code: string; qr: string; eventName: string; startsAt: string; venue: string; type: string; seat?: string; status: string; walletUrl?: string; others: string[] };
export type EventFilters = { q?: string; type?: string; from?: string; to?: string; venue?: string };

/** The server returns every published upcoming event (at most 100), so filtering happens here. */
export async function events(f: EventFilters = {}): Promise<EventCard[]> {
  const { items } = await read<{ items: EventCard[] }>(publicHttp, "/events");
  const has = (text: string | undefined, part: string | undefined) => !part || (text ?? "").toLowerCase().includes(part.toLowerCase());
  return items.filter(
    (e) => has(`${e.name} ${e.venue} ${e.description ?? ""}`, f.q) && has(e.type, f.type) && has(e.venue, f.venue) && (!f.from || e.startsAt.slice(0, 10) >= f.from) && (!f.to || e.startsAt.slice(0, 10) <= f.to),
  );
}
const at = (slug: string) => encodeURIComponent(slug);
export const event = async (slug: string, code?: string) => {
  const e = await read<EventDetail>(publicHttp, `/events/${at(slug)}`, code ? { code } : undefined);
  return { ...e, ticketTypes: e.ticketTypes.map((t) => money(t, "price")) };
};
export const seats = async (slug: string) => (await read<{ seats: Seat[] }>(publicHttp, `/events/${at(slug)}/seats`)).seats;

export type QueueState = { token?: string; status: "open" | "waiting" | "admitted"; position?: number };
export const joinQueue = (slug: string) => send<QueueState>(publicHttp, `/queue/${at(slug)}`);
export const queueState = (slug: string, token: string) => read<QueueState>(publicHttp, `/queue/${at(slug)}`, { token });
export const ticket = (code: string) => read<Ticket>(publicHttp, `/tickets/${at(code)}`);
export const orderTickets = (token: string) => read<{ codes: string[] }>(publicHttp, `/tickets/order/${at(token)}`);
export const notifyMe = (slug: string, body: Record<string, unknown>) => send(publicHttp, `/events/${at(slug)}/notify`, body);
/** Guest invitations, keep-or-refund choices and surveys, by the code in the message. */
export type EventLink = { kind: "guest" | "choice" | "survey"; status: string; eventName: string; startsAt: string; venue: string };
export const eventLink = (code: string) => read<EventLink>(publicHttp, `/event-links/${at(code)}`);
export const answerLink = (code: string, body: { answer?: string; score?: number; comment?: string }) => send<EventLink>(publicHttp, `/event-links/${at(code)}`, body);
