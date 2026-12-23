"use client";

/**
 * Plan / Sell / Run / Close screens: one list-and-form per kind of event record (server
 * src/events/ops/kinds.ts). A view is a few kinds shown together.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { notFound, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import QRCode from "react-qr-code";
import { toast } from "sonner";
import { AutoForm, type FieldSpec } from "@/components/blocks/auto-form";
import { Loadable } from "@/components/blocks/loadable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import * as api from "@/data/http/event-ops";
import { formatDate, formatRWF } from "@/lib/format";

type Source = "ticketTypes" | "users" | "zones" | "agents" | "backers" | "vendors" | "templates";
type Field = FieldSpec & {
  /** Where the value goes: the record itself (title, amount, dates) or `data`. */
  top?: boolean;
  from?: Source;
  /** Comma-separated text, or one choice wrapped, becomes an array. */
  list?: boolean;
  /** A yes/no choice. */
  bool?: boolean;
};
type Spec = {
  title: string;
  add?: string;
  /** Kept company-wide, not per event. */
  global?: boolean;
  /** Creating it names an outside person or company. */
  party?: boolean;
  fields?: Field[];
  /** data keys shown under the title. */
  show?: string[];
};

const name: Field = { name: "title", label: "Name", required: true, top: true };
const fee = (label: string, required = true): Field => ({ name: "amount", label, type: "number", required, top: true });
const when = (field: "startsAt" | "endsAt", label: string): Field => ({ name: field, label, placeholder: "2027-03-14T19:00", hint: "Date and time, Kigali.", top: true });
const pick = (field: string, label: string, from: Source, extra: Partial<Field> = {}): Field => ({ name: field, label, type: "select", required: true, from, ...extra });
const opts = (field: string, label: string, options: string[]): Field => ({ name: field, label, type: "select", required: true, options });
const t = (field: string, label: string, extra: Partial<Field> = {}): Field => ({ name: field, label, ...extra });
const num = (field: string, label: string, extra: Partial<Field> = {}): Field => ({ name: field, label, type: "number", ...extra });
const phone = t("phone", "Phone", { type: "tel" });
const yesNo = (field: string, label: string, defaultValue: "yes" | "no"): Field => ({ name: field, label, type: "select", required: true, defaultValue, options: ["yes", "no"], bool: true });

const KINDS: Record<string, Spec> = {
  policy: {
    title: "Ticket rules",
    add: "Set the rules",
    fields: [{ ...name, defaultValue: "Ticket rules" }, num("bookingFee", "Booking fee per ticket online (RWF)"), num("tillFee", "Fee at the box office and agents (empty = same)"), num("perBuyer", "Most tickets per buyer (0 = no limit)"), yesNo("transfers", "Buyers may transfer tickets", "yes"), yesNo("refunds", "Buyers may ask for refunds", "yes"), yesNo("reentry", "Re-entry after leaving", "no")],
    show: ["bookingFee", "tillFee", "perBuyer", "transfers", "refunds", "reentry"],
  },
  tier: { title: "Price steps and group prices", add: "Add price step", fields: [name, pick("ticketTypeId", "Ticket type", "ticketTypes"), num("price", "Price (RWF)", { required: true }), t("from", "From date", { type: "date" }), num("afterSold", "After this many are sold"), num("minQty", "Group price from this many tickets")], show: ["price", "from", "afterSold", "minQty"] },
  "type-meta": { title: "Bundles, tables and day passes", add: "Add", fields: [name, pick("ticketTypeId", "Ticket type", "ticketTypes"), num("admits", "People admitted per ticket", { defaultValue: "1" }), t("days", "Valid days (2027-03-14, 2027-03-15)", { list: true })], show: ["admits", "days"] },
  "access-code": { title: "Presale and access codes", add: "New code", fields: [name, t("code", "Code", { required: true }), pick("ticketTypeIds", "Unlocks", "ticketTypes", { list: true }), t("until", "Valid until", { type: "date" })], show: ["code", "until"] },
  request: { title: "Upgrade and refund requests", show: ["type", "reason"] },
  agent: { title: "Agents and resellers", add: "Add agent", global: true, party: true, fields: [name, phone, num("commissionPercent", "Commission %", { required: true })], show: ["commissionPercent", "float"] },
  allocation: { title: "Allocations", add: "Allocate tickets", fields: [name, pick("agentId", "Agent", "agents"), pick("ticketTypeId", "Ticket type", "ticketTypes"), num("qty", "Tickets", { required: true })], show: ["qty", "sold"] },
  booking: { title: "Corporate and block bookings", add: "New booking", party: true, fields: [{ ...name, label: "Company or group" }, pick("ticketTypeId", "Ticket type", "ticketTypes"), num("qty", "Tickets", { required: true }), fee("Agreed total, VAT included (empty = list price)", false), t("email", "Email", { type: "email" }), phone], show: ["qty", "email", "invoiceRef", "orderRef"] },
  allowance: { title: "Complimentary allowances", add: "Set allowance", fields: [name, pick("userId", "Staff member", "users"), num("qty", "Guests they may invite", { required: true })], show: ["qty"] },
  guest: { title: "Guest list", add: "Request a guest", fields: [name, opts("category", "Category", ["vip", "artist", "media", "sponsor", "staff"]), phone, t("email", "Email", { type: "email" }), num("plusOnes", "Plus-ones")], show: ["category", "phone", "plusOnes"] },
  zone: { title: "Zones and capacity", add: "Add zone", fields: [name, num("capacity", "Capacity", { required: true }), t("gates", "Gates (comma separated)", { list: true })], show: ["capacity", "gates"] },
  pass: { title: "Accreditation passes", add: "New pass", fields: [name, opts("role", "Role", ["staff", "crew", "artist", "media", "vendor", "security"]), pick("zones", "Zone", "zones", { list: true, required: false }), phone], show: ["role"] },
  artist: { title: "Artists", add: "Draft an offer", party: true, fields: [name, t("role", "Billing", { placeholder: "Headliner" }), phone, fee("Fee (RWF, before 15% withholding)"), num("deposit", "Deposit (RWF)"), pick("templateId", "Contract template (signed with a code)", "templates", { required: false }), when("startsAt", "Set starts"), when("endsAt", "Set ends"), t("rider", "Rider", { type: "textarea" }), t("travel", "Travel and accommodation", { type: "textarea" })], show: ["role", "deposit", "rider", "signedName"] },
  partner: { title: "Promoters and partners", add: "Add deal", party: true, fields: [name, phone, opts("basis", "Share of", ["revenue", "profit"]), num("sharePercent", "Their share %", { required: true }), num("flat", "Flat fee (RWF)"), pick("templateId", "Contract template (signed with a code)", "templates", { required: false })], show: ["basis", "sharePercent", "flat", "signedName"] },
  sponsor: { title: "Sponsors", add: "Add sponsor", party: true, fields: [name, t("package", "Package", { required: true }), fee("Value (RWF)"), t("customerEmail", "Invoice email", { type: "email" })], show: ["package", "invoiceRef"] },
  vendor: { title: "Vendors and exhibitors", add: "Add vendor", party: true, fields: [name, t("package", "Package", { defaultValue: "Stall" }), fee("Fee (RWF)"), t("power", "Power needs"), t("space", "Space needs"), t("customerEmail", "Invoice email", { type: "email" })], show: ["package", "power", "space", "invoiceRef"] },
  deliverable: { title: "Deliverables", add: "Add deliverable", fields: [name, pick("parentId", "For", "backers"), when("endsAt", "Due")], show: ["note"] },
  booth: { title: "Booths", add: "Add booth", fields: [name, t("number", "Booth number", { required: true }), pick("vendorId", "Vendor", "vendors", { required: false }), t("size", "Size"), t("power", "Power")], show: ["number", "size", "power"] },
  shift: { title: "Roster", add: "Add shift", fields: [name, t("role", "Role", { required: true }), pick("userId", "Staff member", "users", { required: false }), phone, { name: "casual", label: "Casual worker", type: "checkbox" }, fee("Pay for the shift (RWF)", false), when("startsAt", "Starts"), when("endsAt", "Ends")], show: ["role", "phone"] },
  equipment: { title: "Equipment and logistics", add: "Add item", fields: [name, t("supplier", "Supplier"), num("qty", "Quantity"), when("startsAt", "Delivery"), when("endsAt", "Return")], show: ["supplier", "qty", "damage"] },
  permit: { title: "Permits and compliance", add: "Add permit", fields: [name, t("authority", "Authority", { required: true, placeholder: "RDB, Police, City of Kigali" }), t("number", "Permit number"), t("documentName", "Document on file"), when("endsAt", "Expires")], show: ["authority", "number", "documentName"] },
  cue: { title: "Run-of-show", add: "Add cue", fields: [name, when("startsAt", "Time"), t("owner", "Who"), t("note", "Notes", { type: "textarea" })], show: ["owner", "note"] },
  incident: { title: "Incident log", add: "Log incident", fields: [name, opts("category", "Type", ["security", "medical", "lost-found", "safety", "other"]), opts("severity", "Severity", ["low", "medium", "high"]), t("place", "Where"), t("note", "What happened", { type: "textarea" })], show: ["category", "severity", "place", "note"] },
  settlement: { title: "Partner settlements", show: ["query"] },
  cashup: { title: "Box-office cash-ups", show: ["expected", "counted", "variance", "note"] },
  notify: { title: "Waitlist", show: ["phone"] },
  series: { title: "Series and multi-day festivals", add: "New series", global: true, fields: [name, opts("cadence", "Repeats", ["weekly", "monthly", "yearly", "multi-day"])], show: ["cadence", "eventIds"] },
};

export const VIEWS: Record<string, { title: string; kinds: string[] }> = {
  dashboard: { title: "Event dashboard", kinds: ["series"] },
  sales: { title: "Ticket sales setup", kinds: ["policy", "tier", "type-meta", "access-code", "request", "notify"] },
  agent: { title: "Agents", kinds: ["agent", "allocation"] },
  booking: { title: "Corporate bookings", kinds: ["booking"] },
  artist: { title: "Artists", kinds: ["artist"] },
  partner: { title: "Partners, sponsors and vendors", kinds: ["partner", "sponsor", "vendor", "deliverable", "booth"] },
  guest: { title: "Guests and accreditation", kinds: ["guest", "allowance", "pass", "zone"] },
  shift: { title: "Roster and logistics", kinds: ["shift", "equipment", "permit"] },
  cue: { title: "Run-of-show", kinds: ["cue"] },
  incident: { title: "Incidents", kinds: ["incident"] },
  settlement: { title: "Settlements", kinds: ["settlement", "cashup"] },
};

const METHOD: FieldSpec = { name: "method", label: "Pay with", type: "select", required: true, defaultValue: "momo", options: [{ value: "momo", label: "MTN MoMo" }, { value: "airtel", label: "Airtel Money" }, { value: "bank", label: "Bank" }, { value: "cash", label: "Cash" }] };
const PAY_FIELDS: FieldSpec[] = [METHOD, { name: "phone", label: "Phone to pay", type: "tel" }];
const ACTION_FIELDS: Record<string, FieldSpec[]> = {
  pay: PAY_FIELDS,
  "pay-deposit": PAY_FIELDS,
  issue: [{ name: "csv", label: "Named list (CSV file: name, phone, email)", type: "file", accept: ".csv,text/csv" }],
  "top-up": [{ name: "amount", label: "Amount (RWF)", type: "number", required: true }, { ...METHOD, label: "Received by", defaultValue: "cash" }],
  sell: [{ name: "buyerName", label: "Buyer name", required: true }, { name: "phone", label: "Buyer phone", type: "tel", required: true }, { name: "qty", label: "Tickets", type: "number", required: true, defaultValue: "1" }],
};

/** AutoForm strings → the typed body the server validates. */
function toBody(fields: Field[], values: Record<string, string>) {
  const top: Record<string, unknown> = {};
  const data: Record<string, unknown> = {};
  for (const f of fields) {
    const raw = values[f.name];
    const value = f.bool ? raw === "yes" : f.type === "checkbox" ? !!raw : f.list ? (raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : undefined) : raw || undefined;
    if (value !== undefined) (f.top ? top : data)[f.name] = value;
  }
  return { ...top, data };
}

function useOptions(fields: Field[], event: string | undefined) {
  const needed = [...new Set(fields.flatMap((f) => (f.from ? [f.from] : [])))];
  return useQuery({
    queryKey: ["event-ops", "options", event, needed],
    enabled: needed.length > 0,
    queryFn: async () => {
      const load: Record<Source, () => Promise<{ value: string; label: string }[]>> = {
        ticketTypes: async () => (event ? (await api.ticketTypes(event)).map((x) => ({ value: x.id, label: x.name })) : []),
        templates: api.templates,
        users: async () => (await api.users()).map((u) => ({ value: u.id, label: u.name })),
        zones: async () => (await api.records("zone", event)).map((r) => ({ value: r.id, label: r.title })),
        agents: async () => (await api.records("agent")).map((r) => ({ value: r.id, label: r.title })),
        vendors: async () => (await api.records("vendor", event)).map((r) => ({ value: r.id, label: r.title })),
        backers: async () => (await Promise.all(["sponsor", "vendor", "artist", "partner"].map((k) => api.records(k, event)))).flat().map((r) => ({ value: r.id, label: r.title })),
      };
      return Object.fromEntries(await Promise.all(needed.map(async (s) => [s, await load[s]()] as const)));
    },
  });
}

/** Small canvas resize so a phone photo fits the 300 kB a badge may hold. */
async function badgePhoto(file: File) {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 400 / Math.max(image.width, image.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: image.width * scale, height: image.height * scale });
  canvas.getContext("2d")!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

/** A ticket a customer asks about at the desk or on the phone. */
function TicketDesk() {
  const others = useQuery({ queryKey: ["event-ops", "sellable-types"], queryFn: api.sellableTypes });
  return (
    <section aria-label="Change a ticket" className="max-w-md space-y-3 rounded-card border border-line bg-surface p-4">
      <h2 className="text-lg font-semibold">Change a ticket</h2>
      <AutoForm
        fields={[
          { name: "code", label: "Ticket code", required: true },
          { name: "action", label: "Do", type: "select", required: true, options: [{ value: "transfer", label: "Transfer to another phone" }, { value: "name-change", label: "Change the name" }, { value: "exchange", label: "Exchange for another event" }, { value: "refund", label: "Refund" }] },
          { name: "exchangeTo", label: "Exchange for", type: "select", options: others.data ?? [] },
          { name: "name", label: "New name" },
          { name: "phone", label: "New phone", type: "tel" },
          { name: "reason", label: "Reason" },
        ]}
        submit="Apply"
        onSubmit={({ code, action, name, phone: to, reason, exchangeTo }) => api.ticketAction(code!.trim(), action!, { name: name || undefined, phone: to || undefined, reason: reason || undefined, exchangeTo: exchangeTo || undefined })}
      />
    </section>
  );
}

const show = (v: unknown) => (typeof v === "boolean" ? (v ? "yes" : "no") : Array.isArray(v) ? v.join(", ") : String(v));

function Row({ r, spec, onDone }: { r: api.OpsRecord; spec: Spec; onDone: () => Promise<unknown> }) {
  const router = useRouter();
  const [open, setOpen] = useState<string>();
  const [badge, setBadge] = useState(false);
  const events = useQuery({ queryKey: ["event-ops", "events"], queryFn: api.events, enabled: open === "add-event" });
  const actionFields: Record<string, FieldSpec[]> = { ...ACTION_FIELDS, "add-event": [{ name: "name", label: "Event", type: "select", required: true, options: (events.data ?? []).map((e) => ({ value: e.slug, label: e.name })) }] };
  async function run(action: string, values: Record<string, string> = {}, key?: string) {
    const body: Record<string, unknown> = Object.fromEntries(Object.entries(values).filter(([, v]) => v));
    if ((body.csv as unknown) instanceof File) body.csv = await (body.csv as unknown as File).text();
    if (body.qty) body.qty = Number(body.qty);
    if (r.kind === "request") await api.decide(r.id, action as "approve" | "reject");
    else {
      const out = await api.act(r.id, action, body, key);
      if (out.paymentId) toast.success("Payment created. Finance completes bank and cash payments in Payments.");
    }
    setOpen(undefined);
    await onDone();
    router.refresh();
  }
  const lines = r.data.lines as { label: string; amount: string }[] | undefined;
  return (
    <li className="space-y-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">{r.title}</p>
          <p className="text-sm text-ink-4">
            {[r.startsAt && formatDate(r.startsAt, "datetime"), r.endsAt && `until ${formatDate(r.endsAt, "datetime")}`, ...(spec.show ?? []).flatMap((k) => (r.data[k] === undefined || r.data[k] === "" ? [] : [`${k.replace(/([A-Z])/g, " $1").toLowerCase()}: ${show(r.data[k])}`])), r.code].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {r.amount !== "0" ? <span className="tabular-nums">{formatRWF(Number(r.amount))}</span> : null}
          <Badge variant="neutral">{r.status}</Badge>
        </div>
      </div>
      {lines ? (
        <dl className="max-w-md text-sm">
          {lines.map((l) => (
            <div key={l.label} className="flex justify-between">
              <dt className="text-ink-4">{l.label}</dt>
              <dd className="tabular-nums">{formatRWF(Number(l.amount))}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <div className="flex flex-wrap gap-2 print:hidden">
        {r.actions.map((a) => (
          <Button key={a} size="sm" variant="outline" onClick={() => (actionFields[a] ? setOpen(open === a ? undefined : a) : void run(a).catch((e: Error) => toast.error(e.message)))}>
            {a.replace("-", " ")}
          </Button>
        ))}
        {r.kind === "pass" ? (
          <Button size="sm" variant="ghost" aria-expanded={badge} onClick={() => setBadge(!badge)}>
            Badge
          </Button>
        ) : null}
      </div>
      {open ? <AutoForm key={open} fields={actionFields[open]!} submit={`Confirm ${open.replace("-", " ")}`} onSubmit={(v, key) => run(open, v, key)} /> : null}
      {badge ? (
        <div className="w-64 space-y-2 rounded-card border border-line bg-white p-4 text-center text-black">
          {typeof r.data.photo === "string" ? (
            // eslint-disable-next-line @next/next/no-img-element -- data URL
            <img src={r.data.photo} alt={r.title} className="mx-auto size-28 rounded-card object-cover" />
          ) : null}
          <p className="text-lg font-semibold">{r.title}</p>
          <p className="uppercase">{String(r.data.role)}</p>
          <QRCode value={r.code ?? ""} className="mx-auto h-auto w-32" title="Pass code" />
          <p className="font-mono text-xs">{r.code}</p>
          <Button size="sm" className="print:hidden" onClick={() => window.print()}>
            Print
          </Button>
        </div>
      ) : null}
    </li>
  );
}

function Kind({ kind, event }: { kind: string; event: string | undefined }) {
  const spec = KINDS[kind]!;
  const scope = spec.global ? undefined : event;
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [photo, setPhoto] = useState<string>();
  const q = useQuery({ queryKey: ["event-ops", kind, scope], queryFn: () => api.records(kind, scope), enabled: spec.global || !!event });
  const options = useOptions(adding ? (spec.fields ?? []) : [], event);
  const refresh = () => client.invalidateQueries({ queryKey: ["event-ops"] });
  if (!spec.global && !event) return null;
  return (
    <section aria-label={spec.title} className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{spec.title}</h2>
        {spec.fields ? (
          <Button size="sm" aria-expanded={adding} onClick={() => setAdding(!adding)}>
            {adding ? "Cancel" : spec.add}
          </Button>
        ) : null}
      </div>
      {adding && spec.fields ? (
        <div className="max-w-md rounded-card border border-line bg-surface p-4">
          <AutoForm
            fields={spec.fields.map((f) => (f.from ? { ...f, options: options.data?.[f.from] ?? [] } : f))}
            submit="Save"
            onSubmit={async (v, key) => {
              const body = toBody(spec.fields!, v);
              if (photo) body.data.photo = photo;
              const party = spec.party ? { name: v.title, phone: v.phone || undefined } : undefined;
              await api.create({ kind, event: scope, party, ...body }, key);
              setAdding(false);
              setPhoto(undefined);
              await refresh();
            }}
          >
            {kind === "pass" ? (
              <label className="block text-sm">
                Photo <input type="file" accept="image/*" capture="user" onChange={(e) => e.target.files?.[0] && void badgePhoto(e.target.files[0]).then(setPhoto)} />
              </label>
            ) : null}
          </AutoForm>
        </div>
      ) : null}
      <Loadable q={q} rows={2}>
        {(items) =>
          items.length ? (
            <ul className="divide-y divide-divider rounded-card border border-line bg-surface">
              {items.map((r) => (
                <Row key={r.id} r={r} spec={spec} onDone={refresh} />
              ))}
            </ul>
          ) : (
            <p className="rounded-card border border-dashed border-line p-4 text-sm text-ink-4">Nothing here yet.</p>
          )
        }
      </Loadable>
    </section>
  );
}

const Stat = ({ label, value }: { label: string; value: React.ReactNode }) => (
  <div className="rounded-card border border-line bg-surface p-3">
    <p className="text-xs text-ink-4">{label}</p>
    <p className="text-lg font-semibold tabular-nums">{value}</p>
  </div>
);

export function OccupancyPanel({ event }: { event: string }) {
  const q = useQuery({ queryKey: ["event-ops", "occupancy", event], queryFn: () => api.occupancy(event), refetchInterval: 10_000 });
  return (
    <Loadable q={q} rows={1}>
      {(o) => (
        <div className="space-y-2" aria-live="polite">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Inside now" value={`${o.total} / ${o.capacity}`} />
            {o.zones.map((z) => (
              <Stat key={z.id} label={z.name} value={`${z.inside} / ${z.capacity}`} />
            ))}
            {o.gates.map((g) => (
              <Stat key={g.gate} label={`${g.gate} scans/min`} value={g.scansPerMinute} />
            ))}
          </div>
          {[{ name: "The venue", alert: o.alert }, ...o.zones]
            .filter((z) => z.alert !== "ok")
            .map((z) => (
              <p key={z.name} role="alert" className="rounded-card bg-warning-soft p-3 text-sm font-medium">
                {z.name} is {z.alert === "full" ? "at capacity. Stop entry." : "nearly full."}
              </p>
            ))}
        </div>
      )}
    </Loadable>
  );
}

function DashboardPanel({ event }: { event: string }) {
  const q = useQuery({ queryKey: ["event-ops", "dashboard", event], queryFn: () => api.dashboard(event) });
  const [size, setSize] = useState("");
  const run = (fn: () => Promise<{ sent?: number; moved?: number } | void>) =>
    void fn()
      .then((r) => toast.success(r && "sent" in r ? `Sent to ${r.sent} buyers` : r && "moved" in r ? `${r.moved} income lines moved` : "Saved"))
      .then(() => q.refetch())
      .catch((e: Error) => toast.error(e.message));
  return (
    <div className="space-y-5">
      <Loadable q={q}>
        {(d) => (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Sold / capacity" value={`${d.sales.sold} / ${d.sales.capacity}`} />
              <Stat label="Ticket revenue" value={formatRWF(Number(d.money.tickets))} />
              <Stat label="Other income" value={formatRWF(Number(d.money.other))} />
              <Stat label="Costs (budget)" value={`${formatRWF(Number(d.money.costs))} (${formatRWF(Number(d.money.budget))})`} />
              <Stat label="Profit so far" value={formatRWF(Number(d.money.profit))} />
              <Stat label="Tickets to break even" value={d.money.breakEvenTickets ?? "Set a price"} />
              <Stat label="Open incidents" value={d.openIncidents} />
              <Stat label={`NPS (${d.survey.answered} of ${d.survey.asked})`} value={d.survey.nps ?? "No answers"} />
            </div>
            {d.permits.length ? (
              <ul className="flex flex-wrap gap-2" aria-label="Permits">
                {d.permits.map((p) => (
                  <li key={p.id}>
                    <Badge variant="neutral">{p.title}: {p.status}</Badge>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        )}
      </Loadable>
      <OccupancyPanel event={event} />
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => run(() => api.eventCommand(event, "offer-choice"))}>Ask buyers: keep or refund</Button>
        <Button variant="outline" onClick={() => run(() => api.eventCommand(event, "survey"))}>Send survey</Button>
        <Button variant="outline" onClick={() => run(() => api.eventCommand(event, "migrate-income"))}>Turn income lines into sponsors and vendors</Button>
        <label className="flex items-center gap-2 text-sm">
          Waiting room size
          <input value={size} onChange={(e) => setSize(e.target.value.replace(/\D/g, ""))} inputMode="numeric" placeholder="off" className="h-9 w-24 rounded-control border border-input bg-surface px-2" />
        </label>
        <Button variant="outline" onClick={() => run(() => api.waitingRoom(event, Number(size) || null).then(() => undefined))}>Set</Button>
      </div>
    </div>
  );
}

export function EventOps({ view }: { view: string }) {
  const router = useRouter();
  const event = useSearchParams().get("event") ?? undefined;
  const events = useQuery({ queryKey: ["event-ops", "events"], queryFn: api.events });
  const spec = VIEWS[view];
  if (!spec) notFound();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
        <h1 className="text-[24px] font-semibold md:text-[30px]">{spec.title}</h1>
        <label className="text-sm">
          <span className="mr-2 text-ink-4">Event</span>
          <select value={event ?? ""} onChange={(e) => router.replace(`/events/manage/${view}?event=${e.target.value}`)} className="h-9 rounded-control border border-input bg-surface px-2">
            <option value="">Choose an event</option>
            {(events.data ?? []).map((e) => (
              <option key={e.id} value={e.slug}>{e.name}</option>
            ))}
          </select>
        </label>
      </div>
      <nav aria-label="Event operations" className="flex gap-1 overflow-x-auto print:hidden">
        {Object.entries(VIEWS).map(([key, v]) => (
          <Link key={key} href={`/events/manage/${key}${event ? `?event=${event}` : ""}`} aria-current={key === view ? "page" : undefined} className="rounded-control px-3 py-1.5 text-sm whitespace-nowrap text-ink-3 aria-[current=page]:bg-brand-tint aria-[current=page]:text-brand-ink">
            {v.title}
          </Link>
        ))}
      </nav>
      {!event ? <p className="text-sm text-ink-4">Choose an event to see its records.</p> : view === "dashboard" ? <DashboardPanel event={event} /> : null}
      {event && view === "sales" ? <TicketDesk /> : null}
      {spec.kinds.map((kind) => (
        <Kind key={`${kind}:${event}`} kind={kind} event={event} />
      ))}
    </div>
  );
}
