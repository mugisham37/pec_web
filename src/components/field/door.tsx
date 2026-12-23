"use client";

/** Door: scan tickets and badges in and out (S166), live gate figures (S164), report an incident (S165). */
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRef, useState } from "react";
import { AutoForm } from "@/components/blocks/auto-form";
import { OccupancyPanel } from "@/components/sections/events/ops";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import * as api from "@/data/http/event-ops";
import { ApiError, newKey } from "@/data/http/client";
import { getCheckInList } from "@/data/remote/events";
import { checkInVerdict } from "@/data/selectors/events";
import { useOnline } from "@/hooks/use-online";
import { outbox } from "@/lib/outbox";

const SAID: Record<string, string> = {
  valid: "Let them in",
  "already-used": "Already used",
  "not-found": "Not a ticket",
  refunded: "Refunded or cancelled",
  unpaid: "Not paid",
  "wrong-event": "Wrong event",
  "wrong-gate": "Wrong gate",
  "wrong-day": "Not valid today",
  "not-inside": "Not recorded as inside",
  "not-allowed": "Pass not active",
  "not-yet-open": "Doors are not open",
};

export function Door() {
  const online = useOnline();
  // `always`: with no signal the service worker answers from its copy.
  const events = useQuery({ queryKey: ["event-ops", "events"], queryFn: api.events, networkMode: "always" });
  const [slug, setSlug] = useState("");
  const [gate, setGate] = useState("Main");
  const [dir, setDir] = useState<"in" | "out">("in");
  const [last, setLast] = useState<api.GateResult | { error: string }>();
  const [report, setReport] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const event = slug || events.data?.find((e) => e.status === "on-sale" || e.status === "completed")?.slug;

  // Fetched as soon as an event is picked, so the ticket list is on the phone before the signal goes.
  const list = useQuery({ queryKey: ["field", "check-in", event], queryFn: () => getCheckInList(event!), enabled: !!event, networkMode: "always", refetchInterval: 60_000 });

  /** Entry from the cached list; the scan is queued and the server has the last word on sync. */
  async function offline(code: string): Promise<api.GateResult | { error: string }> {
    const eventId = events.data?.find((x) => x.slug === event)?.id;
    if (!list.data || !eventId) return { error: "No signal, and the ticket list is not on this phone yet." };
    if (dir === "out" || /^(PASS|GST)-/i.test(code)) return { error: "Exits, passes and guest codes need a signal." };
    const url = `/events/${encodeURIComponent(event!)}/check-ins/sync`;
    const queued = (await outbox.all()).filter((i) => i.url === url).flatMap((i) => (i.body as { scans: { code: string; gate: string; at: string }[] }).scans);
    const localUsed = new Map(queued.map((s) => [s.code, { ...s, id: s.code, ticketId: "", eventId, deviceId: "field-door", staffId: "", offlineSynced: false }]));
    const key = code.startsWith("PEC1.") ? code : code.toUpperCase();
    const r = checkInVerdict(list.data, { eventId, code: key, gate, now: new Date(), localUsed });
    const used = !!r.ticket && queued.some((s) => s.code === key || s.code === r.ticket!.code);
    const verdict = used ? "already-used" : r.verdict;
    if (verdict === "valid") await outbox.put({ id: newKey(), url, body: { scans: [{ code: key, gate, at: new Date().toISOString(), deviceId: "field-door" }] } });
    return { verdict, occupancy: 0, holder: r.ticket && { name: r.ticket.holder, role: r.ticketType?.name ?? "" } };
  }

  async function scan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = input.current!.value.trim();
    input.current!.value = "";
    if (!code || !event) return;
    try {
      let r: Awaited<ReturnType<typeof offline>>;
      try {
        r = online ? await api.gate(event, { code, gate, dir, deviceId: "field-door" }) : await offline(code);
      } catch (err) {
        if (!(err instanceof ApiError && err.code === "network")) throw err;
        r = await offline(code);
      }
      setLast(r);
      navigator.vibrate?.("verdict" in r && r.verdict === "valid" ? 80 : [200, 80, 200]);
    } catch (err) {
      setLast({ error: err instanceof Error ? err.message : "Scan failed." });
    }
  }

  const ok = last && !("error" in last) && last.verdict === "valid";
  return (
    <div className="space-y-4 p-4">
      <h1 className="text-title">Door</h1>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-sm">
          Event
          <select value={event ?? ""} onChange={(e) => setSlug(e.target.value)} className="block h-11 w-full rounded-control border border-input bg-surface px-2">
            {(events.data ?? []).map((e) => (
              <option key={e.id} value={e.slug}>{e.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          Gate
          <Input value={gate} onChange={(e) => setGate(e.target.value)} />
        </label>
      </div>
      <div role="group" aria-label="Direction" className="grid grid-cols-2 gap-2">
        {(["in", "out"] as const).map((d) => (
          <Button key={d} size="lg" variant={dir === d ? "default" : "outline"} aria-pressed={dir === d} onClick={() => setDir(d)}>
            {d === "in" ? "Entry" : "Exit"}
          </Button>
        ))}
      </div>
      {/* Handheld scanners type the code and press Enter. */}
      <form onSubmit={scan} className="flex gap-2">
        <Input ref={input} autoFocus autoCapitalize="characters" aria-label="Ticket or badge code" placeholder="Scan or type a code" />
        <Button type="submit">Check</Button>
      </form>
      {online ? null : <p className="text-sm text-ink-4">Offline: tickets are checked against the copy on this phone and sent when the signal is back.</p>}
      {event ? (
        <Link href={`/events/${event}/check-in`} className="text-sm text-brand-ink underline">
          Scan with the camera (entry only)
        </Link>
      ) : null}
      <div role="status" aria-live="assertive">
        {last ? (
          <div className={`rounded-panel p-5 text-center ${ok ? "bg-success-soft" : "bg-warning-soft"}`}>
            {"error" in last ? (
              <p className="font-semibold">{last.error}</p>
            ) : (
              <>
                <p className="text-2xl font-bold">{ok && dir === "out" ? "Checked out" : (SAID[last.verdict] ?? last.verdict)}</p>
                {last.reentry ? <p>Coming back in</p> : null}
                {last.holder?.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- data URL
                  <img src={last.holder.photo} alt={last.holder.name} className="mx-auto my-3 size-32 rounded-card object-cover" />
                ) : null}
                {last.holder ? <p>{last.holder.name} · {last.holder.role}</p> : null}
              </>
            )}
          </div>
        ) : null}
      </div>
      {event && online ? <OccupancyPanel event={event} /> : null}
      <Button variant="outline" className="w-full" aria-expanded={report} onClick={() => setReport(!report)}>
        Report an incident
      </Button>
      {report && event ? (
        <AutoForm
          fields={[
            { name: "title", label: "What happened", required: true },
            { name: "category", label: "Type", type: "select", required: true, options: ["security", "medical", "lost-found", "safety", "other"] },
            { name: "severity", label: "Severity", type: "select", required: true, defaultValue: "low", options: ["low", "medium", "high"] },
            { name: "note", label: "Details", type: "textarea" },
          ]}
          submit="Send report"
          done={<p className="text-sm">Report sent.</p>}
          onSubmit={({ title, category, severity, note }, key) => api.create({ kind: "incident", event, title, data: { category, severity, place: gate, note: note || undefined } }, key)}
        />
      ) : null}
    </div>
  );
}
