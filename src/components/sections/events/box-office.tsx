"use client";

import * as publicEvents from "@/data/public/events";
import { CashUp } from "./cash-up";
import {
  ArrowLeftIcon,
  CalendarIcon,
  CheckCircle2Icon,
  CheckIcon,
  GiftIcon,
  LockIcon,
  MinusIcon,
  PencilIcon,
  PlusIcon,
  PrinterIcon,
  SendIcon,
  TicketIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useCan } from "@/components/auth/session";
import { StickyFooterBar } from "@/components/blocks/bars";
import { PaperDocument, QrCode } from "@/components/blocks/documents";
import { ConfirmDialog, Modal, SidePanel } from "@/components/blocks/overlays";
import {
  EmptyState,
  ErrorState,
  SuccessReceipt,
} from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import {
  METHOD_LABEL,
  PaymentCollector,
  type CollectedPayment,
} from "@/components/sections/shared/payments";
import { PrintLayout } from "@/components/shell/layouts";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Combobox } from "@/components/ui/combobox";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Logo } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { MonoRef } from "@/components/ui/money";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { resendTicketSms } from "@/data/remote/events";
import * as ops from "@/data/http/event-ops";
import { eventsApi, useQuery } from "@/data/api";
import { today } from "@/data/clock";
import type { OrderDetail } from "@/data/api/events";
import { toast } from "sonner";
import { useQueryStates } from "@/lib/url-state";
import { useOnline } from "@/hooks/use-online";
import type { PaymentMethod } from "@/domain/common";
import type { TicketType } from "@/domain/events";
import { errorText, notify } from "@/lib/feedback";
import { formatRWF } from "@/lib/format";
import { normalizeRwPhone } from "@/lib/momo";
import { parseAsBoolean, parseAsString } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { EventPoster, eventWhen } from "./parts";

const SPEC = {
  event: { ...parseAsString, default: "" },
  category: { ...parseAsString, default: "" },
  comp: { ...parseAsBoolean, default: false },
};
const QUICK = [1, 2, 4, 10];
const fmtDay = (d: string) =>
  new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const COMP_REASONS = [
  "Artist guest",
  "Sponsor",
  "Press",
  "Staff",
  "Competition winner",
];

/** S23 box office: one screen, event → categories (basket) → buyer → payment → receipt. */
export function SellPage() {
  const router = useRouter();
  const online = useOnline();
  const [q, setQ] = useQueryStates(SPEC);
  const data = useQuery(() => eventsApi.listSellable(), []);
  const [seats, setSeats] = useState<string[]>([]);
  const canComp = useCan("events", "edit", { department: "events" });
  const [basket, setBasket] = useState<Record<string, number>>({});
  const [active, setActive] = useState<string>();
  const [phone, setPhone] = useState("");
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [sms, setSms] = useState(true);
  const [byEmail, setByEmail] = useState(false);
  const [note, setNote] = useState<string>();
  const [compReason, setCompReason] = useState<string>();
  const [compOpen, setCompOpen] = useState(false);
  const [picked, setMethod] = useState<PaymentMethod>("momo");
  const [accountId, setAccountId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [leave, setLeave] = useState<string>();
  const [sheet, setSheet] = useState(false);

  const events = useMemo(() => data.data?.events ?? [], [data.data]);
  const current = events.find((e) => e.event.slug === q.event) ?? events[0];
  const buyer = useQuery(
    () =>
      normalizeRwPhone(phone)
        ? eventsApi.lookupBuyer(phone)
        : Promise.resolve(null),
    [phone],
  );
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- prefill from async lookup
    if (buyer.data && !name) setName(buyer.data.name);
  }, [buyer.data, name]);
  // Deep link: ?category=&comp=1 from the event page.
  useEffect(() => {
    if (!current) return;
    if (
      q.category &&
      current.ticketTypes.some((t) => t.id === q.category) &&
      !Object.keys(basket).length
    ) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time deep link
      setBasket({ [q.category]: 1 });
      setActive(q.category);
    }
    if (q.comp) setCompOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.event.id]);

  const method: PaymentMethod = online ? picked : "cash";
  const comp = Boolean(compReason);
  const picks = (current?.ticketTypes ?? [])
    .filter((t) => (basket[t.id] ?? 0) > 0)
    .map((t) => ({ id: t.id, qty: basket[t.id]! }));
  // The amount to take comes from the shared checkout: booking fee, price steps and promotions.
  const quoted = useQuery(
    () => (picks.length && !comp && online ? ops.quote(picks) : Promise.resolve(null)),
    [JSON.stringify(picks), comp, online],
  );
  const lines = (current?.ticketTypes ?? [])
    .filter((t) => (basket[t.id] ?? 0) > 0)
    .map((t) => {
      const q = quoted.data?.lines.find((x) => x.id === t.id);
      return {
        t,
        qty: basket[t.id]!,
        total: comp ? 0 : Number(q?.unitPrice ?? t.price) * basket[t.id]!,
      };
    });
  const fees = !comp ? Number(quoted.data?.fees ?? 0) : 0;
  const discount = !comp ? Number(quoted.data?.discount ?? 0) : 0;
  const total = lines.reduce((s, l) => s + l.total, 0) + fees - discount;
  // Never take money against a stale or missing price while we can ask for it.
  const priced = comp || !online || Boolean(quoted.data && !quoted.loading);
  const vat = total - Math.round(total / 1.18);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const dirty = count > 0 || Boolean(name || phone);
  const left = (t: TicketType) => {
    const b = current?.summary.byType.find((x) => x.ticketType.id === t.id);
    return b?.left ?? t.quantity;
  };
  const status = (t: TicketType) =>
    t.paused
      ? "Paused"
      : left(t) <= 0
        ? "Sold out"
        : t.salesEnd < today()
          ? `Sales ended ${fmtDay(t.salesEnd)}`
          : t.salesStart > today()
            ? `Opens ${fmtDay(t.salesStart)}`
            : undefined;
  const setQty = (t: TicketType, n: number) =>
    setBasket((b) => ({ ...b, [t.id]: Math.max(0, n) }));
  const activeType = current?.ticketTypes.find((t) => t.id === active);
  const max = activeType
    ? Math.min(activeType.maxPerOrder ?? 10, left(activeType))
    : 0;
  const qtyWarn =
    activeType && (basket[activeType.id] ?? 0) > max
      ? left(activeType) < (activeType.maxPerOrder ?? 10)
        ? `Only ${left(activeType)} ${activeType.name} tickets left.`
        : `Max ${activeType.maxPerOrder ?? 10} per order.`
      : undefined;
  const phoneOk = Boolean(normalizeRwPhone(phone));
  const phoneError =
    phoneTouched && phone && !phoneOk
      ? "Enter a valid Rwandan number, e.g. 788 104 552."
      : undefined;
  const needPhone = current?.event.checkout?.collectPhone ?? true;
  const slug = current?.event.slug;
  const map = useQuery(() => (slug ? publicEvents.seats(slug).catch(() => []) : Promise.resolve([])), [slug]);
  const zoneOf = (name: string) => (map.data ?? []).filter((s) => s.priceZone?.toLowerCase() === name.toLowerCase());
  const seatsFor = (name: string) => zoneOf(name).filter((s) => seats.includes(s.id)).map((s) => s.id);
  const seatsMissing = lines.some((l) => zoneOf(l.t.name).length && seatsFor(l.t.name).length !== l.qty);
  const ready =
    !seatsMissing &&
    priced &&
    count > 0 &&
    !qtyWarn &&
    name.trim().length > 1 &&
    (!needPhone || phoneOk || comp);
  const accounts = (data.data?.accounts ?? []).filter((a) =>
    method === "cash"
      ? a.kind === "cash"
      : method === "momo" || method === "airtel"
        ? a.kind === "momo"
        : a.kind === "bank",
  );
  const account = accounts.find((a) => a.id === accountId) ?? accounts[0];

  const switchEvent = (slug: string) => {
    if (slug === current?.event.slug) return;
    setQ({ event: slug, category: "" });
    if (count)
      notify.info(
        `Switched to ${events.find((e) => e.event.slug === slug)?.event.name}. Selection cleared.`,
      );
    setBasket({});
    setActive(undefined);
  };
  const charge = async (p?: CollectedPayment) => {
    if (!current || !ready) return;
    setBusy(true);
    try {
      const r = await eventsApi.sellOrder({
        eventId: current.event.id,
        lines: lines.map((l) => ({ ticketTypeId: l.t.id, qty: l.qty, seatIds: zoneOf(l.t.name).length ? seatsFor(l.t.name) : undefined })),
        buyerName: name.trim(),
        buyerPhone: normalizeRwPhone(phone) ?? undefined,
        buyerEmail: email.trim() || undefined,
        method: comp ? "cash" : (p?.method ?? method),
        reference: comp
          ? undefined
          : p?.reference === "CASH"
            ? undefined
            : p?.reference,
        accountId: comp ? undefined : account?.id,
        sms,
        comp: comp ? { reason: compReason! } : undefined,
        note,
      });
      if (!online) notify.info("Sale saved offline (1 pending sync).");
      else if (r.smsFailed)
        toast.warning(
          "Tickets issued, but SMS failed. Print or resend from the receipt.",
        );
      else
        notify.success(
          `${r.tickets} ticket${r.tickets === 1 ? "" : "s"} issued${sms && phoneOk ? ` · SMS sent to ${normalizeRwPhone(phone)}` : ""}`,
        );
      router.push(`/events/sell/receipt/${encodeURIComponent(r.orderRef)}`);
    } catch (e) {
      notify.error(
        p?.method === "momo" || p?.method === "airtel"
          ? "Payment failed. No tickets issued."
          : "Couldn't issue the tickets.",
        { description: errorText(e) },
      );
      setBusy(false);
    }
  };

  if (data.error && !data.data)
    return (
      <ErrorState
        title="Couldn't load the box office."
        description={errorText(data.error)}
        onRetry={data.retry}
      />
    );
  if (!data.data) return <LinesSkeleton rows={10} />;
  if (!current)
    return (
      <EmptyState
        icon={<TicketIcon />}
        title="No events are on sale right now."
        description="Publish an event to start selling."
        action={
          <Button asChild>
            <Link href="/events/list">Go to events</Link>
          </Button>
        }
      />
    );

  const ev = current.event;
  const summary = (
    <div className="flex flex-col gap-4">
      {lines.map((l) =>
        zoneOf(l.t.name).length ? (
          <section key={l.t.id} aria-label={`${l.t.name} seats`} className="rounded-card border border-line p-3">
            <h2 className="mb-2 text-xs font-semibold text-ink-4">
              {l.t.name} seats: {seatsFor(l.t.name).length} of {l.qty}
            </h2>
            <div className="flex max-h-48 flex-wrap gap-1 overflow-y-auto">
              {zoneOf(l.t.name).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={!s.available}
                  aria-pressed={seats.includes(s.id)}
                  aria-label={`${s.section} row ${s.row} seat ${s.label}${s.available ? "" : ", taken"}`}
                  onClick={() => setSeats(seats.includes(s.id) ? seats.filter((x) => x !== s.id) : [...seats, s.id])}
                  className="h-9 min-w-9 rounded-control border border-line px-1 text-xs disabled:bg-sunken disabled:text-ink-5 aria-pressed:bg-brand aria-pressed:text-white"
                >
                  {s.row}-{s.label}
                </button>
              ))}
            </div>
          </section>
        ) : null,
      )}
      <section
        aria-label="Order summary"
        className="rounded-card bg-subtle p-4"
      >
        <h2 className="mb-2 text-xs font-semibold tracking-wide text-ink-4 uppercase">
          Order summary
        </h2>
        {lines.length ? (
          <ul className="flex flex-col gap-1.5 text-sm">
            {lines.map((l) => (
              <li key={l.t.id} className="flex justify-between gap-3">
                <span className="min-w-0 truncate">
                  {l.qty} × {l.t.name} · {ev.name}
                </span>
                <span className="tabular-nums">
                  {comp ? "Free" : formatRWF(l.total)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-4">Pick a category to start.</p>
        )}
        {fees ? (
          <p className="mt-1.5 flex justify-between text-sm">
            <span>Booking fee</span>
            <span className="tabular-nums">{formatRWF(fees)}</span>
          </p>
        ) : null}
        {discount ? (
          <p className="mt-1.5 flex justify-between text-sm">
            <span>Promotion</span>
            <span className="tabular-nums">−{formatRWF(discount)}</span>
          </p>
        ) : null}
        <div className="mt-3 flex items-baseline justify-between border-t border-line pt-3">
          <span className="text-lg font-semibold">Total</span>
          <span className="text-2xl font-semibold tabular-nums">
            {formatRWF(total, true)}
          </span>
        </div>
        {total ? (
          <p className="text-right text-xs text-ink-4 tabular-nums">
            incl. VAT 18% {formatRWF(vat)}
          </p>
        ) : null}
        {comp ? (
          <p className="mt-2 flex items-center gap-2 text-sm">
            <GiftIcon className="size-4 text-brand-ink" /> Complimentary ·{" "}
            {compReason}
            <Button
              variant="link"
              size="sm"
              className="ml-auto h-auto p-0"
              onClick={() => setCompReason(undefined)}
            >
              Remove
            </Button>
          </p>
        ) : null}
      </section>
      {!online ? (
        <Banner tone="danger">
          Offline — only Cash sales allowed. They will sync when back online.
        </Banner>
      ) : null}
      {comp ? (
        <Button
          size="lg"
          disabled={!ready || busy}
          loading={busy}
          onClick={() => void charge()}
        >
          Issue {count} complimentary ticket{count === 1 ? "" : "s"}
        </Button>
      ) : !ready ? (
        <Callout tone="info">
          {count
            ? (qtyWarn ??
              (quoted.error ? errorText(quoted.error) : !priced ? "Working out the price…" : name.trim().length < 2
                ? "Enter the buyer's name to take payment."
                : "Enter the buyer's phone to send tickets by SMS."))
            : "Pick tickets, then take payment here."}
        </Callout>
      ) : (
        <>
          <PaymentCollector
            key={`${ev.id}-${total}`}
            amount={total}
            methods={
              online ? ["momo", "airtel", "cash", "bank", "card"] : ["cash"]
            }
            method={method}
            onMethodChange={setMethod}
            defaultPhone={phone}
            busy={busy}
            onCollected={(p) => void charge(p)}
          />
          {accounts.length > 1 ? (
            <FormField label="Into account" htmlFor="into">
              <Combobox
                id="into"
                value={account?.id}
                onChange={setAccountId}
                options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              />
            </FormField>
          ) : account ? (
            <p className="text-xs text-ink-4">Into {account.name}</p>
          ) : null}
          <p className="flex items-center gap-1.5 text-sm text-success">
            <CheckCircle2Icon className="size-4" /> {count} QR ticket
            {count === 1 ? "" : "s"} will be issued
          </p>
        </>
      )}
      <p className="flex items-center gap-1.5 text-xs text-ink-4">
        <LockIcon className="size-3.5" /> Sold by{" "}
        {data.data.seller.name.split(" ")[0]}{" "}
        {data.data.seller.name.split(" ")[1]?.[0]}. · Box office · Shift total
        today {formatRWF(data.data.shift.total, true)}
        <Link
          href="/events/sell/shift"
          className="ml-auto font-medium text-brand-ink hover:underline"
        >
          Shift
        </Link>
      </p>
    </div>
  );

  return (
    <div className="flex flex-col gap-5 pb-24 lg:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button
            type="button"
            onClick={() =>
              dirty ? setLeave("/events") : router.push("/events")
            }
            className="mb-1 inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
          >
            <ArrowLeftIcon className="size-4" /> Events
          </button>
          <h1 className="flex items-center gap-3 text-[24px] font-semibold md:text-[30px]">
            <span className="grid size-10 place-items-center rounded-[12px] bg-brand-tint text-brand-ink">
              <TicketIcon className="size-5" />
            </span>
            Sell tickets
          </h1>
        </div>
        {dirty ? (
          <Button variant="ghost" onClick={() => setLeave("reset")}>
            <XIcon /> Clear sale
          </Button>
        ) : null}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-6 rounded-card border border-line bg-surface p-4 shadow-xs md:p-6">
          <section aria-labelledby="ev-h">
            <h2 id="ev-h" className="mb-2 text-base font-semibold">
              Event
            </h2>
            <div className="flex overflow-hidden rounded-card border border-brand/30 bg-brand-tint/40">
              <EventPoster
                event={ev}
                ratio="4/3"
                className="w-32 shrink-0 md:w-44"
                sizes="176px"
              />
              <div className="flex min-w-0 flex-1 items-center gap-3 p-3 md:gap-4 md:p-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-lg font-semibold">{ev.name}</p>
                  <p className="flex items-center gap-1.5 truncate text-sm text-ink-3">
                    <CalendarIcon className="size-3.5 shrink-0" />{" "}
                    {eventWhen(ev.startsAt)} · {ev.venue}
                  </p>
                </div>
                <div className="w-44 shrink-0 max-md:hidden">
                  <Combobox
                    aria-label="Change event"
                    value={ev.slug}
                    onChange={switchEvent}
                    options={events.map((e) => ({
                      value: e.event.slug,
                      label: e.event.name,
                      hint: fmtDay(e.event.startsAt.slice(0, 10)),
                    }))}
                  />
                </div>
              </div>
            </div>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
              {events
                .filter((e) => e.event.id !== ev.id)
                .slice(0, 4)
                .map((e) => (
                  <button
                    key={e.event.id}
                    type="button"
                    onClick={() => switchEvent(e.event.slug)}
                    className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-line bg-surface px-3 text-sm hover:border-line-strong"
                  >
                    <CalendarIcon className="size-4 text-ink-4" />{" "}
                    {e.event.name} · {fmtDay(e.event.startsAt.slice(0, 10))}
                  </button>
                ))}
            </div>
          </section>

          <section aria-labelledby="cat-h">
            <h2 id="cat-h" className="mb-2 text-base font-semibold">
              Category
            </h2>
            <div
              role="group"
              aria-label="Ticket categories"
              className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
            >
              {current.ticketTypes
                .filter((t) => !t.inviteOnly || comp)
                .map((t) => {
                  const off = status(t);
                  const n = basket[t.id] ?? 0;
                  const sel = n > 0;
                  const l = left(t);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      aria-pressed={sel}
                      aria-disabled={Boolean(off)}
                      disabled={Boolean(off)}
                      onClick={() => {
                        setActive(t.id);
                        if (!sel) setQty(t, 1);
                      }}
                      className={cn(
                        "relative flex min-h-28 flex-col items-start gap-1 rounded-card border p-4 text-left transition-colors focus-visible:ring-3 focus-visible:ring-brand-ring focus-visible:outline-none",
                        off
                          ? "cursor-not-allowed border-line bg-[repeating-linear-gradient(135deg,var(--color-subtle)_0_8px,transparent_8px_16px)] text-ink-4"
                          : sel
                            ? "border-brand bg-brand-tint/50 ring-1 ring-brand"
                            : "border-line bg-surface hover:border-line-strong",
                        active === t.id && sel && "ring-3 ring-brand-ring",
                      )}
                    >
                      {sel ? (
                        <span className="absolute top-3 right-3 grid size-6 place-items-center rounded-full bg-brand text-xs font-semibold text-white">
                          {n > 1 ? n : <CheckIcon className="size-4" />}
                        </span>
                      ) : null}
                      <span className="font-medium">{t.name}</span>
                      <span className="text-lg font-semibold tabular-nums">
                        {formatRWF(t.price, true)}
                      </span>
                      {off ? (
                        <Chip tone="neutral">{off}</Chip>
                      ) : (
                        <Chip tone={l <= 20 ? "warning" : "success"}>
                          {l.toLocaleString("en-US")} left
                        </Chip>
                      )}
                      {t.perks ? (
                        <span className="text-xs text-ink-3">{t.perks}</span>
                      ) : null}
                    </button>
                  );
                })}
            </div>
          </section>

          {activeType ? (
            <section aria-labelledby="qty-h">
              <h2 id="qty-h" className="mb-2 text-base font-semibold">
                Quantity{" "}
                <span className="font-normal text-ink-4">
                  · {activeType.name}
                </span>
              </h2>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center rounded-card border border-line">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="One fewer"
                    onClick={() =>
                      setQty(activeType, (basket[activeType.id] ?? 0) - 1)
                    }
                  >
                    <MinusIcon />
                  </Button>
                  <Input
                    aria-label={`${activeType.name} quantity`}
                    inputMode="numeric"
                    className="w-20 border-0 text-center text-2xl font-semibold tabular-nums shadow-none"
                    value={basket[activeType.id] ?? 0}
                    onChange={(e) =>
                      setQty(
                        activeType,
                        Number(e.target.value.replace(/\D/g, "")) || 0,
                      )
                    }
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="One more"
                    onClick={() =>
                      setQty(activeType, (basket[activeType.id] ?? 0) + 1)
                    }
                  >
                    <PlusIcon />
                  </Button>
                </div>
                <div className="flex gap-2">
                  {QUICK.map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={basket[activeType.id] === n}
                      disabled={n > max}
                      onClick={() => setQty(activeType, n)}
                      className={cn(
                        "h-10 min-w-11 rounded-control border px-3 text-sm font-medium tabular-nums disabled:opacity-40",
                        basket[activeType.id] === n
                          ? "border-brand bg-brand-tint text-brand-ink"
                          : "border-line bg-surface",
                      )}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <p
                className={cn(
                  "mt-1.5 text-[13px]",
                  qtyWarn ? "text-danger" : "text-ink-4",
                )}
                aria-live="polite"
              >
                {qtyWarn ??
                  `Max ${activeType.maxPerOrder ?? 10} per order · ${left(activeType)} ${activeType.name} left`}
              </p>
            </section>
          ) : null}

          <section
            aria-labelledby="buyer-h"
            className="grid gap-4 md:grid-cols-2"
          >
            <h2 id="buyer-h" className="text-base font-semibold md:col-span-2">
              Buyer
            </h2>
            <FormField
              label="Phone"
              htmlFor="b-phone"
              required={needPhone && !comp}
              error={phoneError}
              helper={
                buyer.data
                  ? `Existing buyer: ${buyer.data.tickets} past tickets`
                  : undefined
              }
            >
              <div className="flex">
                <span className="inline-flex items-center rounded-l-control border border-r-0 border-line bg-subtle px-3 text-sm">
                  +250
                </span>
                <Input
                  id="b-phone"
                  inputMode="tel"
                  className="rounded-l-none"
                  value={phone}
                  placeholder="788 104 552"
                  onChange={(e) => setPhone(e.target.value)}
                  onBlur={() => setPhoneTouched(true)}
                  aria-invalid={Boolean(phoneError)}
                />
              </div>
            </FormField>
            <FormField label="Name" htmlFor="b-name" required>
              <Input
                id="b-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jean Claude Mugabo"
              />
            </FormField>
            <FormField label="Email (optional)" htmlFor="b-email">
              <Input
                id="b-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </FormField>
            <div className="flex items-end gap-6 pb-2 text-sm">
              <label className="flex items-center gap-2">
                <Switch checked={sms} onCheckedChange={setSms} /> Send tickets
                by SMS
              </label>
              <label className="flex items-center gap-2">
                <Switch
                  checked={byEmail}
                  disabled={!email}
                  onCheckedChange={setByEmail}
                />{" "}
                Also by email
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-4 md:col-span-2">
              {canComp && (current.event.checkout?.comps ?? 0) > 0 ? (
                <Button
                  variant="link"
                  className="h-auto p-0"
                  onClick={() => setCompOpen(true)}
                >
                  <GiftIcon /> Complimentary ticket
                </Button>
              ) : null}
              {note === undefined ? (
                <Button
                  variant="link"
                  className="h-auto p-0"
                  onClick={() => setNote("")}
                >
                  <PencilIcon /> Add note
                </Button>
              ) : null}
            </div>
            {note !== undefined ? (
              <FormField
                label="Note"
                htmlFor="b-note"
                className="md:col-span-2"
              >
                <Textarea
                  id="b-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </FormField>
            ) : null}
          </section>
        </div>
        <aside className="max-lg:hidden lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-card border border-line bg-surface p-4 shadow-xs">
            {summary}
          </div>
        </aside>
      </div>
      <div className="lg:hidden">
        <StickyFooterBar
          summary={
            count
              ? `${lines.map((l) => `${l.qty} × ${l.t.name}`).join(", ")} · ${formatRWF(total, true)}`
              : "No tickets yet"
          }
        >
          <Button disabled={!count} onClick={() => setSheet(true)}>
            Continue to payment
          </Button>
        </StickyFooterBar>
        <SidePanel open={sheet} onOpenChange={setSheet} title="Payment">
          {summary}
        </SidePanel>
      </div>
      <CompModal
        open={compOpen}
        onOpenChange={setCompOpen}
        left={(current.event.checkout?.comps ?? 0) - current.summary.comps}
        onConfirm={(r) => {
          setCompReason(r);
          setCompOpen(false);
        }}
      />
      <ConfirmDialog
        open={Boolean(leave)}
        onOpenChange={() => setLeave(undefined)}
        title="Discard this sale?"
        description="The tickets and buyer details you entered will be cleared."
        confirmLabel="Discard sale"
        danger
        onConfirm={() => {
          const to = leave;
          setLeave(undefined);
          if (to === "reset") {
            setBasket({});
            setActive(undefined);
            setName("");
            setPhone("");
            setEmail("");
            setCompReason(undefined);
            setNote(undefined);
          } else if (to) router.push(to);
        }}
      />
    </div>
  );
}

function CompModal({
  open,
  onOpenChange,
  left,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  left: number;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [other, setOther] = useState("");
  const value = reason === "Other" ? other.trim() : reason;
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Complimentary ticket"
      description={`No money is taken. Counted as sold, not revenue. ${Math.max(0, left)} left for this event.`}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={value.length < 3 || left <= 0}
            onClick={() => onConfirm(value)}
          >
            Make complimentary
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <div
          role="radiogroup"
          aria-label="Reason"
          className="flex flex-wrap gap-2"
        >
          {[...COMP_REASONS, "Other"].map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={reason === r}
              onClick={() => setReason(r)}
              className={cn(
                "h-9 rounded-full border px-3 text-sm",
                reason === r
                  ? "border-brand bg-brand-tint text-brand-ink"
                  : "border-line",
              )}
            >
              {r}
            </button>
          ))}
        </div>
        {reason === "Other" ? (
          <Input
            aria-label="Other reason"
            value={other}
            onChange={(e) => setOther(e.target.value)}
            placeholder="Why is this ticket free?"
          />
        ) : null}
        {left <= 0 ? (
          <Callout tone="warning">
            The complimentary limit for this event is used up. Ask the events
            manager to raise it in Tickets setup.
          </Callout>
        ) : null}
      </div>
    </Modal>
  );
}

/** QR ticket stubs for one order: shared by the receipt page and the print route. */
function TicketStubs({ o }: { o: OrderDetail }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {o.lines.flatMap((l) =>
        l.tickets.map((t, i) => (
          <div
            key={t.id}
            className="flex items-center gap-4 rounded-card border border-dashed border-line-strong p-3 break-inside-avoid"
          >
            <QrCode value={(t as { qr?: string }).qr ?? t.code} size={96} />
            <div className="min-w-0 text-sm">
              <p className="font-semibold">{l.ticketType.name}</p>
              <p className="text-ink-3">{o.event.name}</p>
              <p className="text-xs text-ink-4">
                {eventWhen(o.event.startsAt, true)}
              </p>
              <p className="mt-1 font-mono text-xs">{t.code}</p>
              <p className="text-xs text-ink-4">
                Ticket {i + 1} of {l.tickets.length}
                {l.ticketType.gate ? ` · ${l.ticketType.gate}` : ""}
              </p>
            </div>
          </div>
        )),
      )}
    </div>
  );
}

function ReceiptBody({ o }: { o: OrderDetail }) {
  const s = o.sale;
  return (
    <PaperDocument>
      <div className="flex items-start justify-between gap-4">
        <div>
          <Logo />
          <p className="mt-2 text-xs text-ink-4">
            {o.company.name} · TIN {o.company.tin}
          </p>
        </div>
        <div className="text-right">
          <p className="text-lg font-semibold">Ticket receipt</p>
          <p className="font-mono text-sm">{o.orderRef}</p>
          <p className="text-xs text-ink-4">
            {new Date(s.soldAt).toLocaleString("en-GB", {
              dateStyle: "medium",
              timeStyle: "short",
              timeZone: "Africa/Kigali",
            })}
          </p>
        </div>
      </div>
      <div className="my-5 grid gap-1 text-sm sm:grid-cols-2">
        <p>
          <span className="text-ink-4">Buyer</span> {s.buyerName}
          {s.buyerPhone ? ` · ${s.buyerPhone}` : ""}
        </p>
        <p className="sm:text-right">
          <span className="text-ink-4">Event</span> {o.event.name} ·{" "}
          {o.event.venue}
        </p>
      </div>
      <table className="w-full text-sm">
        <thead className="border-b border-line text-left text-xs text-ink-4">
          <tr>
            <th className="py-2 font-medium">Category</th>
            <th className="py-2 text-right font-medium">Qty</th>
            <th className="py-2 text-right font-medium">Unit</th>
            <th className="py-2 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {o.lines.map((l) => (
            <tr key={l.sale.id} className="border-b border-divider">
              <td className="py-2">{l.ticketType.name}</td>
              <td className="py-2 text-right">{l.qty}</td>
              <td className="py-2 text-right">{formatRWF(l.unitPrice)}</td>
              <td className="py-2 text-right">{formatRWF(l.total)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot className="tabular-nums">
          <tr>
            <td colSpan={3} className="pt-2 text-right text-ink-4">
              Net
            </td>
            <td className="pt-2 text-right">{formatRWF(o.net)}</td>
          </tr>
          <tr>
            <td colSpan={3} className="text-right text-ink-4">
              VAT 18%
            </td>
            <td className="text-right">{formatRWF(o.vat)}</td>
          </tr>
          <tr className="text-base font-semibold">
            <td colSpan={3} className="pt-1 text-right">
              Total paid
            </td>
            <td className="pt-1 text-right">{formatRWF(o.total, true)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-3 text-xs text-ink-4">
        {s.channel === "comp"
          ? "Complimentary"
          : `Paid by ${METHOD_LABEL[s.method]}`}
        {s.reference ? ` · ref ${s.reference}` : ""} · Sold by{" "}
        {o.seller?.name ?? "box office"}
      </p>
      <div className="mt-6">
        <TicketStubs o={o} />
      </div>
    </PaperDocument>
  );
}

/** /events/sell/receipt/[orderRef] */
export function OrderReceiptPage({ orderRef }: { orderRef: string }) {
  const q = useQuery(() => eventsApi.getOrder(orderRef), [orderRef]);
  const [resending, setResending] = useState(false);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load this order."
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={8} />;
  const o = q.data;
  const n = o.lines.reduce((s, l) => s + l.tickets.length, 0);
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
      <SuccessReceipt
        title={`${n} ticket${n === 1 ? "" : "s"} issued`}
        description={
          <>
            {o.sale.buyerName} · {formatRWF(o.total, true)} ·{" "}
            <MonoRef value={o.orderRef} copy />
          </>
        }
        actions={
          <>
            <Button asChild>
              <Link href={`/events/sell?event=${o.event.slug}`}>
                <TicketIcon /> Sell another
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link
                href={`/print/tickets/${encodeURIComponent(o.orderRef)}`}
                target="_blank"
              >
                <PrinterIcon /> Print tickets
              </Link>
            </Button>
            {o.sale.buyerPhone ? (
              <Button
                variant="outline"
                loading={resending}
                onClick={async () => {
                  setResending(true);
                  try {
                    await resendTicketSms(o.orderRef);
                    notify.success(`Tickets re-sent to ${o.sale.buyerPhone}.`);
                  } catch (e) {
                    notify.error("Couldn't resend the SMS.", { description: errorText(e) });
                  } finally {
                    setResending(false);
                  }
                }}
              >
                <SendIcon /> Resend SMS
              </Button>
            ) : null}
          </>
        }
      />
      <ReceiptBody o={o} />
    </div>
  );
}

/** /print/tickets/[orderRef] */
export function PrintTickets({ orderRef }: { orderRef: string }) {
  const q = useQuery(() => eventsApi.getOrder(orderRef), [orderRef]);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load this order."
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={8} />;
  return (
    <PrintLayout
      toolbar={
        <Button onClick={() => window.print()}>
          <PrinterIcon /> Print
        </Button>
      }
    >
      <div className="mx-auto max-w-3xl">
        <ReceiptBody o={q.data} />
      </div>
    </PrintLayout>
  );
}

/** /events/sell/shift: the seller's totals today by method. */
export function ShiftSummaryPage() {
  const q = useQuery(() => eventsApi.getShift(), []);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load your shift."
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <LinesSkeleton rows={5} />;
  const s = q.data;
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
      <Link
        href="/events/sell"
        className="inline-flex items-center gap-1.5 text-sm text-ink-3 hover:text-ink"
      >
        <ArrowLeftIcon className="size-4" /> Sell tickets
      </Link>
      <h1 className="text-[24px] font-semibold md:text-[30px]">
        Shift summary
      </h1>
      <p className="text-sm text-ink-4">
        {s.seller.name} · today · {s.orders} orders · {s.tickets} tickets
      </p>
      <div className="rounded-card border border-line bg-surface p-4 shadow-xs">
        {s.byMethod.length ? (
          <ul className="divide-y divide-divider text-sm">
            {s.byMethod.map((m) => (
              <li
                key={m.method}
                className="flex justify-between py-2.5 tabular-nums"
              >
                <span>
                  {METHOD_LABEL[m.method as PaymentMethod]}{" "}
                  <span className="text-ink-4">· {m.count} tickets</span>
                </span>
                <span>{formatRWF(m.amount)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-4">No sales yet this shift.</p>
        )}
        <div className="mt-2 flex justify-between border-t border-line pt-3 text-lg font-semibold tabular-nums">
          <span>Shift total</span>
          <span>{formatRWF(s.total, true)}</span>
        </div>
      </div>
      <Callout tone="info">
        Count the cash drawer against the Cash line before handing over.
      </Callout>
      <CashUp />
    </div>
  );
}
