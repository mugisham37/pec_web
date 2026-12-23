"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notFound, useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AutoForm } from "@/components/blocks/auto-form";
import { PageHeader } from "@/components/blocks/entity-header";
import { Paged } from "@/components/blocks/loadable";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { everyPage } from "@/hooks/use-cursor-list";
import { uploadFile } from "@/data/remote/upload";
import { http, newKey, type Page } from "@/data/http/client";
import { formatDate, formatRWF } from "@/lib/format";
import { REGISTERS, WEEKDAYS, type Act, type Column, type Field, type Register } from "./register-config";

type Row = Record<string, unknown> & { id: string; ref: string; status: string };
type Options = Record<string, { value: string; label: string }[]>;

/** Empty inputs are left out; a chosen file is uploaded and replaced by its key. */
async function payload(values: Record<string, string>) {
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(values)) {
    const file = value as unknown;
    if (file instanceof File) {
      if (file.size) out[name] = await uploadFile(file, "/real-estate/uploads");
    } else if (value !== "") out[name] = value;
  }
  return out;
}

function Form({ fields, submit, send, done }: { fields: Field[]; submit: string; send: (body: unknown, key: string) => Promise<unknown>; done: () => void }) {
  const needsOptions = fields.some((f) => f.from);
  const options = useOptions(needsOptions);
  const client = useQueryClient();
  if (needsOptions && !options.data) return <p className="text-sm text-ink-4">{options.isError ? "The choices didn't load. Reload the page." : "Loading…"}</p>;
  return (
    <AutoForm
      className="max-w-lg"
      fields={fields.map((f) => (f.from ? { ...f, options: options.data?.[f.from] ?? [] } : f))}
      submit={submit}
      onSubmit={async (values, key) => {
        await send(await payload(values), key);
        toast.success("Saved");
        await client.invalidateQueries({ queryKey: ["register-options"] });
        await client.invalidateQueries({ queryKey: ["register"] });
        done();
      }}
    />
  );
}

const useOptions = (enabled = true) =>
  useQuery({ queryKey: ["register-options"], queryFn: async () => (await http.get<Options>("/real-estate/options")).data, enabled });

function AgentName({ id }: { id: string }) {
  return <>{useOptions().data?.agents?.find((a) => a.value === id)?.label ?? "–"}</>;
}

type Stored = { name: string; url: string };
const hasFiles = (row: Row) => {
  const r = row as { photos?: unknown[]; documents?: unknown[]; result?: { photos?: unknown[] }; completion?: { photos?: unknown[] } };
  return [r.photos, r.documents, r.result?.photos, r.completion?.photos].some((f) => f?.length);
};

/** An applicant's documents and the photos taken on site, as short-lived download links. */
function Files({ slug, id }: { slug: string; id: string }) {
  const [open, setOpen] = useState(false);
  const files = useQuery({ queryKey: ["register-files", slug, id], queryFn: async () => (await http.get<Stored[]>(`/rentals/${slug}/${id}/files`)).data, enabled: open, staleTime: 0 });
  if (!open)
    return (
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>
        Show files
      </Button>
    );
  return (
    <ul className="flex flex-wrap gap-3 text-sm">
      {files.data?.map((f) => (
        <li key={f.url}>
          <a className="underline" href={f.url} target="_blank" rel="noreferrer">
            {f.name}
          </a>
        </li>
      )) ?? <li className="text-ink-4">{files.isError ? "The files didn't load." : "Loading…"}</li>}
    </ul>
  );
}

function Cell({ row, column: [key, , kind] }: { row: Row; column: Column }) {
  const v = row[key];
  if (v === undefined || v === null || v === "") return <>–</>;
  if (kind === "weekday") return <>{WEEKDAYS[Number(v)]}</>;
  if (kind === "agent") return <AgentName id={String(v)} />;
  if (kind === "money") return <span className="tabular-nums">{formatRWF(Number(v))}</span>;
  if (kind === "date") return <>{formatDate(String(v), "long")}</>;
  return <>{String(v)}</>;
}

function Actions({ slug, row, register }: { slug: string; row: Row; register: Register }) {
  const [open, setOpen] = useState<Act>();
  const client = useQueryClient();
  const available = register.actions?.filter((a) => (!a.when || a.when.includes(row.status)) && (!a.path || a.path(row))) ?? [];
  const run = (a: Act, body: unknown, key?: string) => http.post(a.path?.(row) ?? `/rentals/${slug}/${row.id}/${a.verb}`, body, { idempotencyKey: key ?? newKey() });
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {available.map((a) => (
          <Button
            key={a.verb}
            size="sm"
            variant={open?.verb === a.verb ? "default" : "outline"}
            onClick={async () => {
              if (a.fields) return setOpen(open?.verb === a.verb ? undefined : a);
              try {
                await run(a, {});
                toast.success("Done");
                await client.invalidateQueries({ queryKey: ["register"] });
              } catch (e) {
                toast.error(e instanceof Error ? e.message : "That didn't work.");
              }
            }}
          >
            {a.label}
          </Button>
        ))}
      </div>
      {open?.fields ? <Form key={open.verb} fields={open.fields} submit={open.label} send={(body, key) => run(open, body, key)} done={() => setOpen(undefined)} /> : null}
    </div>
  );
}

export function RegisterPage() {
  const { register: slug } = useParams<{ register: string }>();
  const register = Object.hasOwn(REGISTERS, slug) ? REGISTERS[slug] : undefined;
  const [adding, setAdding] = useState(false);
  if (!register) notFound();
  return (
    <div className="space-y-5">
      <PageHeader title={register.title} description={register.lead} />
      {/* No filters or selection on these card registers: the whole list downloads. */}
      <ExportMenu
        key={slug}
        title={register.title}
        noun="records"
        module="real-estate"
        rows={() => everyPage(async ({ cursor, limit }) => (await http.get<Page<Row>>(`/rentals/${slug}`, { params: { cursor, limit } })).data, {})}
        columns={[{ header: "Ref", value: (row: Row) => row.ref }, ...register.columns.map(([key, header]) => ({ header, value: (row: Row) => String(row[key] ?? "") })), { header: "Status", value: (row: Row) => row.status }]}
      />
      {register.create ? (
        <>
          <Button onClick={() => setAdding(!adding)} aria-expanded={adding}>
            {adding ? "Cancel" : "Add"}
          </Button>
          {adding ? (
            <div className="rounded-card border border-line bg-surface p-4">
              <Form fields={register.create} submit="Save" send={(body, key) => http.post(`/rentals/${slug}`, body, { idempotencyKey: key })} done={() => setAdding(false)} />
            </div>
          ) : null}
        </>
      ) : null}
      <Paged<Row>
        key={slug}
        queryKey={["register", slug]}
        load={async (cursor) => (await http.get<Page<Row>>(`/rentals/${slug}`, { params: { cursor } })).data}
        empty={{ title: `No ${register.title.toLowerCase()} yet`, description: register.lead }}
      >
        {(rows) => (
          <ul className="divide-y divide-divider rounded-card border border-line bg-surface">
            {rows.map((row) => (
              <li key={row.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <dl className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    {register.columns.map((c) => (
                      <div key={c[0]}>
                        <dt className="text-xs text-ink-4">{c[1]}</dt>
                        <dd className="max-w-xs font-medium break-words">
                          <Cell row={row} column={c} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <Badge variant="neutral">{row.status}</Badge>
                </div>
                {hasFiles(row) ? <Files slug={slug} id={row.id} /> : null}
                <Actions slug={slug} row={row} register={register} />
              </li>
            ))}
          </ul>
        )}
      </Paged>
    </div>
  );
}
