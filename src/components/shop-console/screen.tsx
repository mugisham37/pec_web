"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { notFound, useParams } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { AutoForm } from "@/components/blocks/auto-form";
import { EmptyState } from "@/components/blocks/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { http, newKey, type Page, type PageParams } from "@/data/http/client";
import { uploadFile } from "@/data/remote/upload";
import { useCursorList } from "@/hooks/use-cursor-list";
import { formatDate, formatRWF } from "@/lib/format";
import { SCREENS, type Action, type Column } from "./config";

type Row = Record<string, unknown> & { id: string; actions?: string[] };
const post = (url: string, body: unknown, key = newKey()) => http.post(url, body, { idempotencyKey: key });
const fail = (e: unknown) => toast.error(e instanceof Error ? e.message : "Something went wrong.");

function Value({ row, column }: { row: Row; column: Column }) {
  const v = row[column.key];
  if (v === undefined || v === null || v === "") return <>–</>;
  if (column.kind === "money") return <>{formatRWF(Number(v))}</>;
  if (column.kind === "date") return <>{formatDate(String(v), "long")}</>;
  if (column.kind === "status") return <Badge variant="neutral">{String(v)}</Badge>;
  return <>{String(v)}</>;
}

type ShopPage = Page<Row> & { counts?: Record<string, number>; sortable?: string[] };
const fetchPage = async ({ section, ...params }: { section: string; q?: string; status?: string } & PageParams) => (await http.get<ShopPage>(`/retail/${section}`, { params })).data;

export function ShopScreen() {
  const { section } = useParams<{ section: string }>();
  return <Section key={section} section={section} />;
}

function Section({ section }: { section: string }) {
  const screen = Object.hasOwn(SCREENS, section) ? SCREENS[section] : undefined;
  const client = useQueryClient();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<{ row: Row; action: Action }>();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const list = useCursorList(fetchPage, { section, q: search || undefined, status: status || undefined });
  const { table, data } = list;
  const sortable = (key: string) => !!data?.sortable?.includes(key);
  const sorted = table.sorting[0];
  const riders = useQuery({ queryKey: ["retail", "riders"], enabled: section === "fulfilment", queryFn: async () => (await http.get<{ items: { id: string; name: string }[] }>("/retail/riders")).data.items });
  if (!screen) notFound();

  const done = async () => {
    setOpen(undefined);
    setAdding(false);
    toast.success("Saved");
    list.retry();
    await client.invalidateQueries({ queryKey: ["retail"] });
  };
  const run = (row: Row, action: Action, body: unknown, key?: string) => post(`/retail/${section}/${encodeURIComponent(row.id)}/${action.verb}`, body, key).then(done);
  const fields = (action: Action) => (action.fields ?? []).map((f) => (f.name === "riderId" ? { ...f, options: (riders.data ?? []).map((r) => ({ value: r.id, label: r.name })) } : f));

  return (
    <div className="space-y-4 p-4 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-title">{screen.title}</h1>
          {screen.hint ? <p className="text-sm text-ink-4">{screen.hint}</p> : null}
        </div>
        {screen.create ? (
          <Button onClick={() => setAdding(!adding)} aria-expanded={adding}>
            {adding ? "Cancel" : screen.create.label}
          </Button>
        ) : null}
      </div>
      {adding && screen.create ? (
        <div className="max-w-lg rounded-card border border-line bg-surface p-4">
          <AutoForm fields={screen.create.fields} submit={screen.create.label} onSubmit={(v, key) => post(`/retail/${section}`, v, key).then(done)} />
        </div>
      ) : null}
      {open ? (
        <div className="max-w-lg space-y-3 rounded-card border border-line bg-surface p-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">
              {open.action.label}: {String(open.row[screen.columns[0]!.key] ?? "")}
            </h2>
            <Button variant="ghost" size="sm" onClick={() => setOpen(undefined)}>
              Close
            </Button>
          </div>
          <AutoForm key={open.row.id + open.action.verb} fields={fields(open.action)} submit={open.action.label} onSubmit={(v, key) => run(open.row, open.action, v, key)} />
          {open.action.verb === "details" ? (
            <label className="block text-sm font-medium">
              Upload a photo
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="mt-1 block text-sm"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadFile(file).then((uploadKey) => run(open.row, open.action, { uploadKey })).catch(fail);
                }}
              />
            </label>
          ) : null}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            setSearch(String(new FormData(e.currentTarget).get("q") ?? "").trim());
          }}
        >
          <Input name="q" type="search" aria-label={`Search ${screen.title}`} placeholder="Search, then press Enter" className="w-64" />
        </form>
        {data?.counts ? (
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 rounded-control border border-input bg-surface px-2 text-sm">
            <option value="">All statuses</option>
            {Object.entries(data.counts).map(([name, n]) => (
              <option key={name} value={name}>
                {name} ({n})
              </option>
            ))}
          </select>
        ) : null}
        {data?.total !== undefined ? <span className="text-sm text-ink-4">{data.total} in total</span> : null}
      </div>
      {list.error ? (
        <Banner tone="danger">
          {list.error.message}{" "}
          <Button variant="link" size="sm" onClick={list.retry}>
            Try again
          </Button>
        </Banner>
      ) : null}
      {table.loading ? (
        <p className="text-sm text-ink-4" role="status">
          Loading…
        </p>
      ) : table.data.length ? (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-line text-left text-ink-4">
                {screen.columns.map((c) => (
                  <th key={c.key} scope="col" className="p-3 font-medium" aria-sort={sorted?.id === c.key ? (sorted.desc ? "descending" : "ascending") : undefined}>
                    {sortable(c.key) ? (
                      <button type="button" onClick={() => table.onSortingChange([{ id: c.key, desc: sorted?.id === c.key && !sorted.desc }])}>
                        {c.label}
                        {sorted?.id === c.key ? (sorted.desc ? " ↓" : " ↑") : ""}
                      </button>
                    ) : (
                      c.label
                    )}
                  </th>
                ))}
                {screen.actions ? <th scope="col" className="p-3"><span className="sr-only">Actions</span></th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {table.data.map((row) => (
                <tr key={row.id}>
                  {screen.columns.map((c) => (
                    <td key={c.key} className="p-3 align-top">
                      <Value row={row} column={c} />
                    </td>
                  ))}
                  {screen.actions ? (
                    <td className="p-3">
                      <div className="flex flex-wrap justify-end gap-2">
                        {screen.actions
                          .filter((a) => a.always || !row.actions || row.actions.includes(a.verb))
                          .map((a) => (
                            <Button key={a.verb} size="sm" variant="outline" onClick={() => (a.fields ? setOpen({ row, action: a }) : void run(row, a, {}).catch(fail))}>
                              {a.label}
                            </Button>
                          ))}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : list.error ? null : (
        <EmptyState title={search || status ? "Nothing matches" : screen.empty} />
      )}
      {table.cursor.hasPrev || table.cursor.hasNext ? (
        <nav aria-label="Pages" className="flex justify-end gap-2">
          <Button variant="outline" size="sm" disabled={!table.cursor.hasPrev} onClick={table.cursor.onPrev}>
            Previous
          </Button>
          <Button variant="outline" size="sm" disabled={!table.cursor.hasNext} onClick={table.cursor.onNext}>
            Next
          </Button>
        </nav>
      ) : null}
    </div>
  );
}
