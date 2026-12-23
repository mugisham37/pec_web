"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AutoForm } from "@/components/blocks/auto-form";
import * as api from "@/data/http/event-ops";

/** End of shift: count the drawer; the server works out the variance for a supervisor to sign off. */
export function CashUp() {
  const events = useQuery({ queryKey: ["event-ops", "events"], queryFn: api.events });
  const [done, setDone] = useState(false);
  const open = (events.data ?? []).filter((e) => e.status === "on-sale" || e.status === "completed");
  if (done) return <p role="status" className="rounded-card border border-line bg-surface p-4 text-sm">Cash-up sent for supervisor sign-off.</p>;
  if (!open.length) return null;
  return (
    <section aria-label="Cash-up" className="rounded-card border border-line bg-surface p-4">
      <h2 className="mb-3 font-semibold">Close the shift</h2>
      <AutoForm
        fields={[
          { name: "event", label: "Event", type: "select", required: true, options: open.map((e) => ({ value: e.slug, label: e.name })) },
          { name: "counted", label: "Cash counted (RWF)", type: "number", required: true },
          { name: "note", label: "Note", type: "textarea" },
        ]}
        submit="Submit cash-up"
        onSubmit={async ({ event, counted, note }) => {
          await api.cashUp(event!, { counted: counted!, note: note || undefined });
          setDone(true);
        }}
      />
    </section>
  );
}
