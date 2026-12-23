"use client";

/** S160–S163: the caretaker's jobs, a job or inspection, and the meter round. Writes wait in the outbox when offline. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { AutoForm, type FieldSpec } from "@/components/blocks/auto-form";
import { Loadable } from "@/components/blocks/loadable";
import { EmptyState } from "@/components/blocks/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { http, newKey, type Page } from "@/data/http/client";
import { formatDate } from "@/lib/format";
import { sendQueued } from "@/data/remote/upload";
import { flush, outbox } from "@/lib/outbox";

type Job = { id: string; title: string; status: string; type: string; dueAt?: string; entityType?: string; entityId?: string; description?: string };
type Meter = { id: string; number: string; type: string; unitId: string };

/** Queue first, then try to send: nothing typed on site is lost. */
async function queue(url: string, body: unknown) {
  await outbox.put({ id: newKey(), url, body });
  if (navigator.onLine) await flush(outbox, sendQueued);
  const failed = (await outbox.all()).find((i) => i.url === url && i.error);
  if (failed) throw new Error(failed.error);
  toast.success(navigator.onLine ? "Saved" : "Saved on this phone. It will be sent when you are online.");
}

const PHOTOS: FieldSpec[] = [1, 2, 3].map((n) => ({ name: `photo${n}`, label: `Photo ${n}`, type: "file" }));

/** The chosen photos travel with the write as `files`; empty inputs are dropped. */
function withFiles(values: Record<string, string>) {
  const body: Record<string, unknown> = {};
  const files: File[] = [];
  for (const [name, value] of Object.entries(values)) {
    const v = value as unknown;
    if (!(v instanceof File)) body[name] = v;
    else if (v.size) files.push(v);
  }
  return files.length ? { ...body, files } : body;
}

const INSPECT: FieldSpec[] = [
  { name: "score", label: "Score (1 poor, 5 excellent)", type: "number", required: true },
  { name: "notes", label: "Notes", type: "textarea" },
  { name: "findings", label: "Things to fix, one per line", type: "textarea" },
  ...PHOTOS,
];

function JobCard({ job }: { job: Job }) {
  const [open, setOpen] = useState(false);
  const client = useQueryClient();
  const after = async () => {
    setOpen(false);
    await client.invalidateQueries({ queryKey: ["field"] });
  };
  return (
    <li className="space-y-3 p-4">
      <button type="button" className="flex w-full items-center justify-between gap-3 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span>
          <span className="font-medium">{job.title}</span>
          {job.dueAt ? <span className="block text-sm text-ink-4">Due {formatDate(job.dueAt, "datetime")}</span> : null}
        </span>
        <Badge variant="neutral">{job.status}</Badge>
      </button>
      {open ? (
        <div className="space-y-3">
          {job.description ? <p className="text-sm text-ink-3">{job.description}</p> : null}
          {job.entityType === "inspection" ? (
            <AutoForm fields={INSPECT} submit="Finish inspection" onSubmit={async (v) => (await queue(`/rentals/inspections/${job.entityId}/complete`, withFiles(v)), after())} />
          ) : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={async () => (await queue(`/work-items/${job.id}/comments`, { text: "On site" }), after())}>
                I am on site
              </Button>
              <AutoForm
                className="w-full"
                fields={[{ name: "text", label: "Work done, materials and time", type: "textarea", required: true }, { name: "signedBy", label: "Tenant's name (sign-off)" }]}
                submit="Report"
                onSubmit={async (v) => (await queue(`/work-items/${job.id}/comments`, { text: v.signedBy ? `${v.text}\nSigned off by ${v.signedBy}` : v.text }), after())}
              />
              {job.entityType === "maintenance" ? (
                <AutoForm className="w-full" fields={PHOTOS} submit="Add photos" onSubmit={async (v) => (await queue(`/maintenance/${job.entityId}/photos`, withFiles(v)), after())} />
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </li>
  );
}

export function Caretaker() {
  const jobs = useQuery({ queryKey: ["field", "jobs"], queryFn: async () => (await http.get<Page<Job>>("/work-items", { params: { mine: true, open: true } })).data });
  const meters = useQuery({ queryKey: ["field", "meters"], queryFn: async () => (await http.get<Page<Meter>>("/rentals/meters", { params: { status: "active", limit: 100 } })).data });
  const [tab, setTab] = useState<"jobs" | "meters">("jobs");
  return (
    <div className="space-y-4 p-4">
      <h1 className="text-title">Caretaker</h1>
      <div className="flex gap-2">
        <Button variant={tab === "jobs" ? "default" : "outline"} onClick={() => setTab("jobs")}>Today&apos;s jobs</Button>
        <Button variant={tab === "meters" ? "default" : "outline"} onClick={() => setTab("meters")}>Meter round</Button>
      </div>
      {tab === "jobs" ? (
        <Loadable q={jobs}>
          {(d) => (d.items.length ? <ul className="divide-y divide-divider rounded-card border border-line bg-surface">{d.items.map((j) => <JobCard key={j.id} job={j} />)}</ul> : <EmptyState title="No jobs assigned to you" />)}
        </Loadable>
      ) : (
        <Loadable q={meters}>
          {(d) =>
            d.items.length ? (
              <ul className="space-y-3">
                {d.items.map((m) => (
                  <li key={m.id} className="rounded-card border border-line bg-surface p-4">
                    <AutoForm fields={[{ name: "value", label: `${m.type} meter ${m.number}`, type: "number", required: true }, { name: "photo", label: "Photo of the meter", type: "file" }]} submit="Save reading" onSubmit={(v) => queue("/rentals/readings", { meterId: m.id, ...withFiles(v) })} />
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No meters set up" />
            )
          }
        </Loadable>
      )}
    </div>
  );
}
