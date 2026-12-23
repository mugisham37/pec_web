"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import QRCode from "react-qr-code";
import { AutoForm } from "@/components/blocks/auto-form";
import { Loadable } from "@/components/blocks/loadable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { StockImage } from "@/components/ui/stock-image";
import * as checkout from "@/data/public/checkout";
import { ApiError } from "@/data/public/client";
import * as api from "@/data/public/events";
import { formatDate, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Container, EmptyState, EventCard, FiltersDrawer, Hero, PriceTag, SearchBar, Section, grid, type Filter } from "./primitives";

const CATEGORIES = ["concert", "festival", "conference", "sport", "theatre"];
const FILTERS: Filter[] = [
  { name: "type", label: "Category", options: CATEGORIES },
  { name: "from", label: "From date", type: "date" },
  { name: "to", label: "To date", type: "date" },
  { name: "venue", label: "Venue" },
];

function EventList({ filters }: { filters: api.EventFilters }) {
  const q = useQuery({ queryKey: ["public", "events", filters], queryFn: () => api.events(filters) });
  return (
    <Loadable q={q}>
      {(items) =>
        items.length ? (
          <div className={grid}>
            {items.map((e) => (
              <EventCard key={e.slug} event={e} />
            ))}
          </div>
        ) : (
          <EmptyState title="No events found" description="Check back soon, or widen your filters." />
        )
      }
    </Loadable>
  );
}

export function TicketsHome() {
  return (
    <>
      <Hero accent="tickets" eyebrow="Tickets" title="What's on." lead="Buy on your phone. Your ticket arrives by SMS.">
        <SearchBar action="/tickets/events" placeholder="Event, artist or venue" />
      </Hero>
      <Section title="Categories">
        <div className="flex flex-wrap gap-3">
          {CATEGORIES.map((c) => (
            <Button asChild key={c} variant="outline" size="lg">
              <Link href={`/tickets/events?type=${c}`} className="capitalize">{c}</Link>
            </Button>
          ))}
        </div>
      </Section>
      <Section title="Coming up" action={<Button asChild variant="link"><Link href="/tickets/events">All events</Link></Button>}>
        <EventList filters={{}} />
      </Section>
    </>
  );
}

export function EventsSearch() {
  const values = Object.fromEntries(useSearchParams());
  return (
    <Section title="Events" action={<FiltersDrawer path="/tickets/events" filters={FILTERS} values={values} />}>
      <div className="mb-6">
        <SearchBar key={values.q} action="/tickets/events" placeholder="Search events" defaultValue={values.q} />
      </div>
      <EventList filters={values} />
    </Section>
  );
}

const useEvent = () => {
  const { slug } = useParams<{ slug: string }>();
  const access = useSearchParams().get("code") ?? undefined;
  return { slug, access, q: useQuery({ queryKey: ["public", "event", slug, access], queryFn: () => api.event(slug, access) }) };
};

export function EventPage() {
  const { slug, access, q } = useEvent();
  return (
    <Container className="space-y-10 py-10">
      <Loadable q={q}>
        {(e) => {
          const open = e.ticketTypes.some((t) => t.onSale);
          return (
            <>
              <StockImage src={e.poster} alt={e.name} className="rounded-panel" priority />
              <header className="space-y-3">
                <p className="eyebrow text-tickets">{formatDate(e.startsAt, "datetime")} · {e.venue}</p>
                <h1 className="text-display">{e.name}</h1>
                {e.status === "postponed" ? <Banner tone="warning">This event is postponed.</Banner> : null}
                {e.description ? <p className="max-w-2xl whitespace-pre-line text-ink-2">{e.description}</p> : null}
                {open ? (
                  <Button asChild size="lg">
                    <Link href={`/tickets/events/${slug}/${e.waitingRoom ? "queue" : "select"}${access ? `?code=${encodeURIComponent(access)}` : ""}`}>Get tickets</Link>
                  </Button>
                ) : (
                  <Badge variant="neutral">Tickets are not on sale</Badge>
                )}
              </header>
              <div>
                <h2 className="text-title mb-3">Ticket types</h2>
                <ul className="max-w-xl divide-y divide-divider rounded-card border border-line bg-surface">
                  {e.ticketTypes.map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-4 p-4">
                      <div>
                        <p className="font-semibold">{t.name}</p>
                        <p className="text-sm text-ink-4">{t.soldOut ? "Sold out" : t.lowStock ? `Only ${t.lowStock} left` : (t.perks ?? t.description)}</p>
                      </div>
                      <PriceTag amount={t.price} />
                    </li>
                  ))}
                </ul>
              </div>
              {access ? null : (
                <form className="flex max-w-md gap-2" action={`/tickets/events/${slug}`}>
                  <Input name="code" aria-label="Presale or access code" placeholder="Have a presale or access code?" required />
                  <Button type="submit" variant="outline">Unlock</Button>
                </form>
              )}
              {open ? null : (
                <div className="max-w-md">
                  <h2 className="text-title mb-3">Tell me when tickets are available</h2>
                  <AutoForm fields={[{ name: "phone", label: "Phone", type: "tel", required: true }]} submit="Notify me" onSubmit={(v) => api.notifyMe(slug, v)} />
                </div>
              )}
            </>
          );
        }}
      </Loadable>
    </Container>
  );
}

/** Carried from the picker to checkout on this device: the server keeps the hold, not the lines' names. */
type Held = { slug: string; eventName: string; expiresAt: string; lines: (checkout.Line & { name: string })[]; accessCode?: string };
const heldKey = (token: string) => `pec:hold:${token}`;

/** S84: quantities for general admission; a ticket type with a seat zone is picked seat by seat. */
export function Picker() {
  const { slug, access, q } = useEvent();
  const map = useQuery({ queryKey: ["public", "seats", slug], queryFn: () => api.seats(slug) });
  const router = useRouter();
  const queueToken = useSearchParams().get("queue") ?? undefined;
  const [qty, setQty] = useState<Record<string, number>>({});
  const [seats, setSeats] = useState<string[]>([]);
  const [state, setState] = useState<{ busy?: boolean; error?: string }>({});
  return (
    <Container className="max-w-2xl py-10">
      <Loadable q={q}>
        {(e) => {
          const zone = (name: string) => (map.data ?? []).filter((s) => s.priceZone?.toLowerCase() === name.toLowerCase());
          const lines = e.ticketTypes.flatMap((t) => {
            const picked = zone(t.name).filter((s) => seats.includes(s.id));
            const n = zone(t.name).length ? picked.length : (qty[t.id] ?? 0);
            return n ? [{ type: "ticket-type" as const, id: t.id, qty: n, seatIds: picked.length ? picked.map((s) => s.id) : undefined, name: t.name }] : [];
          });
          const total = lines.reduce((sum, l) => sum + l.qty * e.ticketTypes.find((t) => t.id === l.id)!.price, 0);
          return (
            <div className="space-y-6">
              <h1 className="text-headline">{e.name}</h1>
              <ul className="divide-y divide-divider rounded-card border border-line bg-surface">
                {e.ticketTypes.map((t) => {
                  const seated = zone(t.name);
                  const max = Math.min(t.lowStock ?? Infinity, t.maxPerOrder ?? 10);
                  const n = qty[t.id] ?? 0;
                  return (
                    <li key={t.id} className="space-y-3 p-4">
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="font-semibold">{t.name}</p>
                          <PriceTag amount={t.price} />
                        </div>
                        {!t.onSale ? (
                          <Badge variant="neutral">{t.soldOut ? "Sold out" : "Not on sale"}</Badge>
                        ) : seated.length ? null : (
                          <div className="flex items-center gap-3">
                            <Button variant="outline" size="icon" aria-label={`Fewer ${t.name}`} disabled={!n} onClick={() => setQty({ ...qty, [t.id]: n - 1 })}>−</Button>
                            <output className="w-5 text-center tabular-nums">{n}</output>
                            <Button variant="outline" size="icon" aria-label={`More ${t.name}`} disabled={n >= max} onClick={() => setQty({ ...qty, [t.id]: n + 1 })}>+</Button>
                          </div>
                        )}
                      </div>
                      {t.onSale && seated.length ? (
                        <div className="flex flex-wrap gap-1">
                          {seated.map((s) => (
                            <button
                              key={s.id}
                              type="button"
                              disabled={!s.available}
                              aria-pressed={seats.includes(s.id)}
                              aria-label={`${s.section} row ${s.row} seat ${s.label}${s.accessible ? ", accessible" : ""}${s.available ? "" : ", taken"}`}
                              onClick={() => setSeats(seats.includes(s.id) ? seats.filter((x) => x !== s.id) : [...seats, s.id])}
                              className={cn("h-10 min-w-10 rounded-control border border-line bg-surface px-1 text-xs disabled:bg-sunken disabled:text-ink-5 aria-pressed:border-tickets aria-pressed:bg-tickets aria-pressed:text-white", s.accessible && "border-info")}
                            >
                              {s.row}-{s.label}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {state.error ? <Banner tone="danger">{state.error}</Banner> : null}
              <div className="sticky bottom-0 flex items-center justify-between gap-4 border-t border-line bg-surface py-4">
                <PriceTag className="text-xl" prefix="Total" amount={total} />
                <Button
                  size="lg"
                  disabled={!lines.length || map.isPending}
                  loading={state.busy}
                  onClick={async () => {
                    setState({ busy: true });
                    try {
                      const h = await checkout.hold({ lines: lines.map(({ name: _, ...l }) => l), queueToken, accessCode: access });
                      sessionStorage.setItem(heldKey(h.token), JSON.stringify({ slug, eventName: e.name, expiresAt: h.expiresAt, lines, accessCode: access } satisfies Held));
                      router.push(`/tickets/checkout/${h.token}`);
                    } catch (err) {
                      setState({ error: err instanceof Error ? err.message : "Could not hold those tickets." });
                      void q.refetch();
                      void map.refetch();
                    }
                  }}
                >
                  Continue
                </Button>
              </div>
            </div>
          );
        }}
      </Loadable>
    </Container>
  );
}

export function WaitingRoom() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const join = useQuery({ queryKey: ["public", "queue", slug], queryFn: () => api.joinQueue(slug), staleTime: Infinity, refetchOnWindowFocus: false });
  const token = join.data?.token;
  const poll = useQuery({ queryKey: ["public", "queue", slug, token], queryFn: () => api.queueState(slug, token!), enabled: !!token && join.data?.status === "waiting", refetchInterval: 5000 });
  const state = poll.data ?? join.data;
  const through = state && state.status !== "waiting";
  useEffect(() => {
    if (through) router.replace(`/tickets/events/${slug}/select${token ? `?queue=${encodeURIComponent(token)}` : ""}`);
  }, [through, token, slug, router]);
  return (
    <Container className="max-w-lg py-20 text-center">
      <Loadable q={join}>
        {() => (
          <div role="status" aria-live="polite" className="space-y-3">
            <p className="eyebrow text-tickets">Waiting room</p>
            <h1 className="text-display">{through ? "Your turn" : (state?.position ?? "…")}</h1>
            <p className="text-ink-3">{through ? "Taking you to the tickets." : "is your place in the line. Keep this page open; we move you on automatically."}</p>
            {poll.isError ? <Button onClick={() => void join.refetch()}>Join the queue again</Button> : null}
          </div>
        )}
      </Loadable>
    </Container>
  );
}

function Countdown({ until, onEnd }: { until: string; onEnd: () => void }) {
  const [left, setLeft] = useState<number>();
  useEffect(() => {
    const tick = () => {
      const s = Math.max(0, Math.round((new Date(until).getTime() - Date.now()) / 1000));
      setLeft(s);
      if (!s) onEnd();
    };
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [until, onEnd]);
  return left === undefined ? null : <Banner tone="warning">Tickets held for {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</Banner>;
}

export const PAY_FIELDS = [
  { name: "name", label: "Full name", required: true },
  { name: "phone", label: "Phone (receipt and MoMo prompt)", type: "tel", required: true },
  { name: "email", label: "Email", type: "email" },
  { name: "method", label: "Pay with", type: "select", required: true, defaultValue: "momo", options: [{ value: "momo", label: "MTN MoMo" }, { value: "airtel", label: "Airtel Money" }, { value: "card", label: "Card" }] },
] as const;

export function Checkout() {
  const { holdId: token } = useParams<{ holdId: string }>();
  const q = useQuery({
    queryKey: ["public", "hold", token],
    queryFn: async () => {
      const held = JSON.parse(sessionStorage.getItem(heldKey(token)) ?? "null") as Held | null;
      if (!held) throw new ApiError("That reservation is not on this device.", "not-found");
      return { held, lines: held.lines.map(({ name: _, ...l }) => l) };
    },
    retry: false,
    refetchOnWindowFocus: false,
  });
  const [code, setCode] = useState<string>();
  const price = useQuery({ queryKey: ["public", "price", token, code], queryFn: () => checkout.price({ lines: q.data!.lines, code, accessCode: q.data!.held.accessCode }), enabled: !!q.data, placeholderData: keepPreviousData });
  const [expired, setExpired] = useState(false);
  const end = useCallback(() => setExpired(true), []);
  return (
    <Container className="max-w-lg py-10">
      <h1 className="text-headline mb-6">Checkout</h1>
      <Loadable q={q}>
        {({ held, lines }) =>
          expired ? (
            <EmptyState title="Your hold has ended" description="The tickets went back on sale." action={<Button asChild><Link href={`/tickets/events/${held.slug}`}>Choose again</Link></Button>} />
          ) : (
            <div className="space-y-6">
              <Countdown until={held.expiresAt} onEnd={end} />
              <ul className="space-y-1 rounded-card border border-line bg-surface p-4">
                <li className="font-semibold">{held.eventName}</li>
                {held.lines.map((l) => (
                  <li key={l.id}>{l.qty} × {l.name}</li>
                ))}
                {Number(price.data?.fees ?? 0) ? <li className="flex justify-between">Booking fee<PriceTag amount={Number(price.data!.fees)} /></li> : null}
                {price.data?.discount ? <li className="flex justify-between text-success">Discount<span>−<PriceTag amount={price.data.discount} /></span></li> : null}
                {price.data ? <li className="flex justify-between border-t border-divider pt-2">Total (VAT included)<PriceTag amount={price.data.total} /></li> : null}
              </ul>
              <form
                className="flex gap-2"
                onSubmit={(ev) => {
                  ev.preventDefault();
                  setCode(String(new FormData(ev.currentTarget).get("code") ?? "").trim() || undefined);
                }}
              >
                <Input name="code" aria-label="Promo code" placeholder="Promo code" />
                <Button type="submit" variant="outline">Apply</Button>
              </form>
              {price.data?.error ? <Banner tone="danger">{price.data.error}</Banner> : null}
              <AutoForm
                fields={PAY_FIELDS}
                submit="Pay"
                onSubmit={async ({ name, phone, email, method }, key) => {
                  await checkout.placeOrder({ lines, accessCode: held.accessCode, code: price.data?.error ? undefined : code, token, buyer: { name: name!, phone: phone!, email: email || undefined }, method: method! }, key);
                  location.assign(`/pay/${token}?next=/tickets/order/${token}`);
                }}
              />
            </div>
          )
        }
      </Loadable>
    </Container>
  );
}

export function TicketConfirmation() {
  const { ref: token } = useParams<{ ref: string }>();
  const q = useQuery({ queryKey: ["public", "order", token], queryFn: () => checkout.orderStatus(token) });
  const mine = useQuery({ queryKey: ["public", "order-tickets", token], queryFn: () => api.orderTickets(token), enabled: q.data?.status === "paid" });
  return (
    <Container className="max-w-lg py-10">
      {mine.data?.codes.length ? (
        <ul className="mb-6 divide-y divide-divider rounded-card border border-line bg-surface">
          {mine.data.codes.map((c) => (
            <li key={c}>
              <Link href={`/tickets/t/${c}`} className="flex justify-between p-4 font-mono text-sm hover:bg-subtle">{c}<span className="font-sans text-brand-ink">Open ticket</span></Link>
            </li>
          ))}
        </ul>
      ) : null}
      <Loadable q={q}>
        {(o) => (
          <EmptyState
            title={o.status === "paid" ? "You're going." : `Order ${o.status}`}
            description={`Order ${o.orderRef}, ${formatRWF(o.amount, true)}. ${o.status === "paid" ? "Your tickets are sent to your phone. Sign in with the same number to keep them in your account." : ""}`}
            action={<Button asChild><Link href="/account/buyer/tickets">My tickets</Link></Button>}
          />
        )}
      </Loadable>
    </Container>
  );
}

export function TicketView() {
  const { code } = useParams<{ code: string }>();
  const q = useQuery({ queryKey: ["public", "ticket", code], queryFn: () => api.ticket(code) });
  return (
    <Container className="max-w-sm py-10">
      <Loadable q={q}>
        {(t) => (
          <article className="space-y-4 rounded-dialog border border-line bg-surface p-6 text-center shadow-raised">
            <p className="eyebrow text-tickets">{t.type}{t.seat ? ` · ${t.seat}` : ""}</p>
            <h1 className="text-headline">{t.eventName}</h1>
            <p className="text-ink-3">{formatDate(t.startsAt, "datetime")} · {t.venue}</p>
            {t.status === "valid" ? <QRCode value={t.qr} className="mx-auto h-auto w-full max-w-60" title="Ticket QR code" /> : <Banner tone="danger">This ticket is {t.status}.</Banner>}
            <p className="font-mono text-sm">{t.code}</p>
            {t.status === "valid" && t.walletUrl ? <Button asChild className="w-full"><a href={t.walletUrl}>Add to Apple Wallet</a></Button> : null}
            {t.others.map((c) => (
              <Link key={c} href={`/tickets/t/${c}`} className="block font-mono text-sm text-brand-ink underline">{c}</Link>
            ))}
            <Button asChild variant="outline" className="w-full"><Link href="/account/buyer/tickets">Transfer or refund</Link></Button>
          </article>
        )}
      </Loadable>
    </Container>
  );
}

/** Where the links in SMS and email land: RSVP, keep-or-refund after a date change, and the survey. */
export function Respond() {
  const { code } = useParams<{ code: string }>();
  const q = useQuery({ queryKey: ["public", "link", code], queryFn: () => api.eventLink(code) });
  const [error, setError] = useState<string>();
  const answer = (body: Parameters<typeof api.answerLink>[1]) =>
    api
      .answerLink(code, body)
      .then(() => q.refetch())
      .catch((e: Error) => setError(e.message));
  return (
    <Container className="max-w-md space-y-5 py-10">
      <Loadable q={q}>
        {(l) => (
          <>
            <header className="space-y-1">
              <h1 className="text-headline">{l.eventName}</h1>
              <p className="text-ink-3">{formatDate(l.startsAt, "datetime")} · {l.venue}</p>
            </header>
            {error ? <Banner tone="danger">{error}</Banner> : null}
            {l.kind === "guest" ? (
              <>
                <p>{l.status === "invited" ? "You are invited. Will you come?" : `Your answer: ${l.status}`}</p>
                <div className="flex gap-2">
                  <Button onClick={() => void answer({ answer: "accept" })}>Yes, I will come</Button>
                  <Button variant="outline" onClick={() => void answer({ answer: "decline" })}>No, sorry</Button>
                </div>
              </>
            ) : l.kind === "choice" ? (
              l.status === "asked" ? (
                <>
                  <p>The date has changed. Your tickets are still good for the new date.</p>
                  <div className="flex gap-2">
                    <Button onClick={() => void answer({ answer: "keep" })}>Keep my tickets</Button>
                    <Button variant="outline" onClick={() => confirm("Refund the whole order? Your tickets stop working.") && void answer({ answer: "refund" })}>Refund me</Button>
                  </div>
                </>
              ) : (
                <Banner tone="success">{l.status === "keep" ? "Done. See you there." : "Done. Your money is on the way."}</Banner>
              )
            ) : l.status === "sent" ? (
              <AutoForm
                fields={[{ name: "score", label: "How likely are you to recommend us? (0 to 10)", type: "select", required: true, options: Array.from({ length: 11 }, (_, i) => String(i)) }, { name: "comment", label: "Anything to tell us?", type: "textarea" }]}
                submit="Send"
                onSubmit={async ({ score, comment }) => {
                  await api.answerLink(code, { score: Number(score), comment: comment || undefined });
                  await q.refetch();
                }}
              />
            ) : (
              <Banner tone="success">Thank you.</Banner>
            )}
          </>
        )}
      </Loadable>
    </Container>
  );
}
