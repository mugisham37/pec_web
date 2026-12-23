"use client";

/** A contractor's jobs on site: quotes, start, finish with photos, invoice. Writes wait in the outbox when offline. */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { AutoForm, type FieldSpec } from "@/components/blocks/auto-form";
import { Loadable } from "@/components/blocks/loadable";
import { EmptyState, OfflineBanner } from "@/components/blocks/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import * as api from "@/data/account";
import { newKey } from "@/data/public/client";
import { useOnline } from "@/hooks/use-online";
import { formatRWF } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { flush, outbox, type Queued } from "@/lib/outbox";

type Body = Record<string, unknown> & { files?: File[]; invoiceFile?: File };

/** Uploads any kept files first and remembers their keys, so a retry resends the same body under the same key. */
async function send(item: Queued) {
  const { files, invoiceFile, ...body } = item.body as Body;
  if (files?.length) body.photos = await Promise.all(files.map((f) => api.uploadPhoto("contractor", f)));
  if (invoiceFile) body.file = await api.uploadPhoto("contractor", invoiceFile);
  item.body = body;
  await outbox.put(item);
  await api.act(item.url, body, item.id);
}

const PHOTOS: FieldSpec[] = [1, 2, 3].map((n) => ({ name: `photo${n}`, label: `Photo ${n}`, type: "file" }));
const DONE: FieldSpec[] = [{ name: "notes", label: "What was done", type: "textarea", required: true }, { name: "materials", label: "Materials used" }, { name: "minutes", label: "Time spent (minutes)", type: "number" }, ...PHOTOS];
const QUOTE: FieldSpec[] = [{ name: "amount", label: "Total price (RWF)", type: "number", required: true }, { name: "leadDays", label: "Days to do it", type: "number", required: true }, { name: "note", label: "Note", type: "textarea" }];
const INVOICE: FieldSpec[] = [{ name: "number", label: "Invoice number", required: true }, { name: "amount", label: "Amount (RWF)", type: "number", required: true }, { name: "invoiceFile", label: "Invoice (PDF or photo)", type: "file", accept: "application/pdf,image/*", required: true }];

/** Empty inputs are dropped; photos travel as `files`, the invoice as `invoiceFile`. */
function toBody(values: Record<string, string>): Body {
  const body: Body = {};
  const files: File[] = [];
  for (const [name, value] of Object.entries(values)) {
    const v = value as unknown;
    if (!(v instanceof File)) {
      if (v !== "") body[name] = v;
    } else if (v.size) {
      if (name === "invoiceFile") body.invoiceFile = v;
      else files.push(v);
    }
  }
  return files.length ? { ...body, files } : body;
}

type Job = api.Row & { ref: string; title: string; status: string; amount?: string; property?: string; address?: string; invoiceNumber?: string; actions: string[] };
type Act = (path: string, body: Body) => Promise<void>;

function Card({ job, section, act }: { job: Job; section: "work-orders" | "quote-requests"; act: Act }) {
  const [open, setOpen] = useState<string>();
  const t = useT();
  const url = (verb: string) => `${section}/${job.id}/${verb}`;
  const form = { submit: ["Send quote", QUOTE], done: ["Mark done", DONE], invoice: ["Send invoice", INVOICE] } as const;
  const current = open ? form[open as keyof typeof form] : undefined;
  return (
    <li className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-medium">{job.title}</p>
          <p className="text-sm text-ink-4">{[job.ref, job.property, job.address].filter(Boolean).join(" · ")}</p>
          {job.amount ? <p className="text-sm tabular-nums">{formatRWF(Number(job.amount), true)}</p> : null}
          {job.invoiceNumber ? <p className="text-sm text-ink-4">{t("Invoice")} {job.invoiceNumber}</p> : null}
        </div>
        <Badge variant="neutral">{t(job.status)}</Badge>
      </div>
      <div className="flex flex-wrap gap-2">
        {job.actions.map((verb) => (
          <Button
            key={verb}
            variant={open === verb ? "default" : "outline"}
            aria-expanded={verb === "start" ? undefined : open === verb}
            onClick={async () => {
              if (verb !== "start") return setOpen(open === verb ? undefined : verb);
              await act(url("start"), {}).catch((e: Error) => toast.error(e.message));
            }}
          >
            {t(verb === "start" ? "Start work" : form[verb as keyof typeof form][0])}
          </Button>
        ))}
      </div>
      {current ? (
        <AutoForm
          key={open}
          fields={current[1]}
          submit={current[0]}
          onSubmit={async (v) => {
            await act(url(open!), toBody(v));
            setOpen(undefined);
          }}
        />
      ) : null}
    </li>
  );
}

export function Contractor() {
  const online = useOnline();
  const client = useQueryClient();
  const t = useT();
  const [waiting, setWaiting] = useState<Queued[]>([]);
  const sync = useCallback(async () => {
    if (navigator.onLine) await flush(outbox, send);
    if (navigator.onLine) await client.invalidateQueries({ queryKey: ["field"] });
    return outbox.all();
  }, [client]);
  useEffect(() => {
    void navigator.serviceWorker?.register("/sw.js", { scope: "/field" });
  }, []);
  useEffect(() => {
    void sync().then(setWaiting, () => {});
  }, [online, sync]);

  /** Queue first, then try to send: nothing typed on site is lost. */
  const act: Act = async (url, body) => {
    const id = newKey();
    await outbox.put({ id, url, body });
    const failed = (await sync()).find((i) => i.id === id);
    setWaiting(await outbox.all());
    if (failed?.error) {
      await outbox.remove(id);
      setWaiting(await outbox.all());
      throw new Error(failed.error);
    }
    toast.success(t(failed ? "Saved on this phone. It will be sent when you are online." : "Saved"));
  };

  const orders = useQuery({ queryKey: ["field", "work-orders"], queryFn: () => api.list("contractor/work-orders") });
  const quotes = useQuery({ queryKey: ["field", "quote-requests"], queryFn: () => api.list("contractor/quote-requests") });
  const list = (section: "work-orders" | "quote-requests", title: string, empty: string, q: typeof orders) => (
    <section className="space-y-2">
      <h2 className="font-semibold">{t(title)}</h2>
      <Loadable q={q}>
        {(d) =>
          d.items.length ? (
            <ul className="divide-y divide-divider rounded-card border border-line bg-surface">
              {(d.items as Job[]).map((j) => (
                <Card key={j.id} job={j} section={section} act={(path, body) => act(`contractor/${path}`, body)} />
              ))}
            </ul>
          ) : (
            <EmptyState title={t(empty)} />
          )
        }
      </Loadable>
    </section>
  );

  return (
    <div className="space-y-5 p-4">
      {online ? null : <OfflineBanner />}
      <h1 className="text-title">{t("Your jobs")}</h1>
      {waiting.map((w) => (
        <p key={w.id} role="status" className="flex items-center justify-between gap-3 rounded-card bg-warning-tint p-3 text-sm text-warning">
          <span>{w.error ?? t("1 change waiting to be sent.")}</span>
          <Button variant="ghost" size="sm" onClick={() => confirm(t("Discard this change?")) && void outbox.remove(w.id).then(sync).then(setWaiting)}>
            {t("Discard")}
          </Button>
        </p>
      ))}
      {list("work-orders", "Work orders", "No work orders.", orders)}
      {list("quote-requests", "Quote requests", "No quote requests.", quotes)}
    </div>
  );
}
