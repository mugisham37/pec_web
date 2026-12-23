"use client";

import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/blocks/entity-header";
import { Button } from "@/components/ui/button";
import { Panel, Run, Show, post } from "./kit";

type Item = { id: string; type: "event" | "work" | "shift" | "leave" | "viewing" | "move-in" | "move-out" | "delivery"; title: string; start: string; end?: string; allDay?: boolean; href: string };
const VIEWS = ["month", "week", "agenda"] as const;
const DAY = 86_400_000;
const TONE: Record<Item["type"], string> = { event: "bg-tickets-tint", work: "bg-brand-tint", shift: "bg-shop-tint", leave: "bg-sunken", viewing: "bg-brand-tint", "move-in": "bg-brand-tint", "move-out": "bg-sunken", delivery: "bg-shop-tint" };
/** Calendar days are Kigali days, whatever the device thinks. */
const kigali = (d: string | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Kigali" }).format(new Date(d));
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const time = (i: Item) => (i.allDay ? "" : new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Kigali", hour: "2-digit", minute: "2-digit" }).format(new Date(i.start)) + " ");

/** First day shown (a Monday for month and week) and the number of days. */
function range(view: (typeof VIEWS)[number], anchor: string) {
  const d = new Date(`${anchor}T00:00:00Z`);
  if (view === "agenda") return { from: d.getTime(), days: 30 };
  if (view === "month") d.setUTCDate(1);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return { from: d.getTime(), days: view === "week" ? 7 : 42 };
}

function step(view: (typeof VIEWS)[number], anchor: string, by: 1 | -1) {
  const d = new Date(`${anchor}T00:00:00Z`);
  if (view === "month") d.setUTCMonth(d.getUTCMonth() + by, 1);
  else d.setUTCDate(d.getUTCDate() + by * (view === "week" ? 7 : 30));
  return d.toISOString().slice(0, 10);
}

export function CalendarPage() {
  const [view, setView] = useState<(typeof VIEWS)[number]>("month");
  const [anchor, setAnchor] = useState(() => kigali(new Date()));
  const [feed, setFeed] = useState("");
  const { from, days } = range(view, anchor);
  const url = `/calendar?from=${iso(from)}&to=${iso(from + days * DAY)}`;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Calendar"
        description={new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${anchor}T00:00:00Z`))}
        actions={<Run label="Get calendar link" done="Link ready below" run={async () => setFeed((await post<{ url: string }>("/calendar/feed")).url)} />}
      />
      {feed ? (
        <Panel title="Add to Google Calendar or Outlook">
          <p className="text-sm text-ink-4">Subscribe to this address. It is shown once, and a new link replaces it.</p>
          <code className="mt-2 block break-all text-xs">{feed}</code>
        </Panel>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setAnchor(step(view, anchor, -1))}>
          Previous
        </Button>
        <Button variant="outline" size="sm" onClick={() => setAnchor(kigali(new Date()))}>
          Today
        </Button>
        <Button variant="outline" size="sm" onClick={() => setAnchor(step(view, anchor, 1))}>
          Next
        </Button>
        <span className="ml-auto flex gap-1">
          {VIEWS.map((v) => (
            <Button key={v} size="sm" variant={view === v ? "default" : "ghost"} aria-pressed={view === v} onClick={() => setView(v)}>
              {v}
            </Button>
          ))}
        </span>
      </div>
      <Show<{ items: Item[] }> url={url}>
        {({ items }) => {
          const all = Array.from({ length: days }, (_, n) => {
            const date = iso(from + n * DAY);
            return { date, items: items.filter((i) => kigali(i.start) <= date && kigali(i.end ?? i.start) >= date) };
          });
          const entry = (i: Item) => (
            <Link key={i.type + i.id} href={i.href} className={`block truncate rounded-control px-1.5 py-0.5 text-xs ${TONE[i.type]}`} title={i.title}>
              {time(i)}
              {i.title}
            </Link>
          );
          if (view === "agenda") {
            const busy = all.filter((d) => d.items.length);
            return (
              <Panel>
                {busy.length ? (
                  busy.map((d) => (
                    <div key={d.date} className="border-b border-divider py-2 last:border-0">
                      <h2 className="text-sm font-semibold">{d.date}</h2>
                      <div className="space-y-1">{d.items.map(entry)}</div>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-ink-4">Nothing in the next 30 days.</p>
                )}
              </Panel>
            );
          }
          return (
            <div className="grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-7">
              {all.map((d) => (
                <div key={d.date} className={`min-h-24 space-y-1 p-1.5 ${d.date.slice(0, 7) === anchor.slice(0, 7) || view === "week" ? "bg-surface" : "bg-subtle"}`}>
                  <p className={d.date === kigali(new Date()) ? "text-xs font-bold text-brand-ink" : "text-xs text-ink-4"}>{Number(d.date.slice(8))}</p>
                  {d.items.map(entry)}
                </div>
              ))}
            </div>
          );
        }}
      </Show>
    </div>
  );
}
