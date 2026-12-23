"use client";

/** Venue layout designer over the venue's seat map: sections of rows of seats, and tables. */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Loadable } from "@/components/blocks/loadable";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import * as api from "@/data/http/event-ops";

type Seat = { label: string; accessible: boolean; priceZone?: string };
type Section = { name: string; priceZone: string; rows: { name: string; seats: Seat[] }[] };

const seats = (n: number, priceZone: string): Seat[] => Array.from({ length: n }, (_, i) => ({ label: String(i + 1), accessible: false, priceZone: priceZone || undefined }));

function fromMap(map: api.MapSeat[]): Section[] {
  const out: Section[] = [];
  for (const s of map) {
    let section = out.find((x) => x.name === s.section);
    if (!section) out.push((section = { name: s.section, priceZone: s.priceZone ?? "", rows: [] }));
    let row = section.rows.find((r) => r.name === s.row);
    if (!row) section.rows.push((row = { name: s.row, seats: [] }));
    row.seats.push({ label: s.label, accessible: !!s.accessible, priceZone: s.priceZone });
  }
  return out;
}

function Designer({ venueId, initial }: { venueId: string; initial: Section[] }) {
  const [sections, setSections] = useState(initial);
  const [busy, setBusy] = useState(false);
  const total = sections.reduce((n, s) => n + s.rows.reduce((m, r) => m + r.seats.length, 0), 0);
  function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    const rows = Number(v.rows);
    const per = Number(v.seats);
    const zone = v.zone!.trim();
    if (v.type === "tables")
      setSections([...sections, ...Array.from({ length: rows }, (_, i) => ({ name: `${v.name} ${i + 1}`, priceZone: zone, rows: [{ name: `T${i + 1}`, seats: seats(per, zone) }] }))]);
    else setSections([...sections, { name: v.name!, priceZone: zone, rows: Array.from({ length: rows }, (_, i) => ({ name: String.fromCharCode(65 + (i % 26)) + (i > 25 ? Math.floor(i / 26) : ""), seats: seats(per, zone) })) }]);
    e.currentTarget.reset();
  }
  const toggle = (si: number, ri: number, i: number) =>
    setSections(sections.map((s, a) => (a !== si ? s : { ...s, rows: s.rows.map((r, b) => (b !== ri ? r : { ...r, seats: r.seats.map((x, c) => (c !== i ? x : { ...x, accessible: !x.accessible })) })) })));
  return (
    <div className="space-y-4">
      <form onSubmit={add} className="flex flex-wrap items-end gap-2 rounded-card border border-line bg-surface p-4">
        <label className="text-sm">Add<select name="type" className="block h-9 rounded-control border border-input bg-surface px-2"><option value="section">Seated section</option><option value="tables">Tables</option></select></label>
        <label className="text-sm">Name<Input name="name" required /></label>
        <label className="text-sm">Ticket type that sells it<Input name="zone" placeholder="VIP" required /></label>
        <label className="text-sm">Rows or tables<Input name="rows" type="number" min={1} max={100} required /></label>
        <label className="text-sm">Seats each<Input name="seats" type="number" min={1} max={200} required /></label>
        <Button type="submit" variant="outline">Add</Button>
      </form>
      <p className="text-sm text-ink-4">{total} seats. Tap a seat to mark it accessible.</p>
      {sections.map((s, si) => (
        <section key={s.name + si} aria-label={s.name} className="rounded-card border border-line bg-surface p-4">
          <div className="mb-2 flex justify-between gap-3">
            <h2 className="font-semibold">{s.name} <span className="font-normal text-ink-4">{s.priceZone}</span></h2>
            <Button size="sm" variant="ghost" onClick={() => setSections(sections.filter((_, i) => i !== si))}>Remove</Button>
          </div>
          <div className="space-y-1 overflow-x-auto">
            {s.rows.map((r, ri) => (
              <div key={r.name} className="flex items-center gap-1">
                <span className="w-8 shrink-0 text-xs text-ink-4">{r.name}</span>
                {r.seats.map((x, i) => (
                  <button key={x.label} type="button" aria-pressed={x.accessible} aria-label={`Row ${r.name} seat ${x.label}${x.accessible ? ", accessible" : ""}`} onClick={() => toggle(si, ri, i)} className="size-7 shrink-0 rounded-control border border-line text-[10px] aria-pressed:border-info aria-pressed:bg-info aria-pressed:text-white">
                    {x.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
      <Button
        loading={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await api.saveSeatMap(venueId, { sections: sections.map((s) => ({ name: s.name, priceZone: s.priceZone || undefined, rows: s.rows })) });
            toast.success("Layout saved");
          } catch (e) {
            toast.error(e instanceof Error ? e.message : "Could not save the layout.");
          }
          setBusy(false);
        }}
      >
        Save layout
      </Button>
    </div>
  );
}

export function VenuesPage() {
  const venues = useQuery({ queryKey: ["event-ops", "venues"], queryFn: api.venues });
  const [id, setId] = useState<string>();
  const map = useQuery({ queryKey: ["event-ops", "seat-map", id], queryFn: () => api.seatMap(id!), enabled: !!id, staleTime: Infinity, gcTime: 0 });
  return (
    <div className="space-y-5">
      <h1 className="text-[24px] font-semibold md:text-[30px]">Venues and layouts</h1>
      <Loadable q={venues}>
        {(items) => (
          <div className="flex flex-wrap gap-2">
            {items.map((v) => (
              <Button key={v.id} variant={v.id === id ? "default" : "outline"} onClick={() => setId(v.id)}>{v.name}</Button>
            ))}
          </div>
        )}
      </Loadable>
      {id ? <Loadable q={map}>{(seatsList) => <Designer key={id} venueId={id} initial={fromMap(seatsList)} />}</Loadable> : null}
    </div>
  );
}
