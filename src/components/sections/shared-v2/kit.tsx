"use client";

/** The few pieces the People, Support, Calendar, HR and payroll screens share. */
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loadable } from "@/components/blocks/loadable";
import { Button } from "@/components/ui/button";
import { http, newKey } from "@/data/http/client";
import { formatDate, formatRWF } from "@/lib/format";

/** Refetched after any successful write (see data/http/client). */
export const useGet = <T,>(url: string, enabled = true) => useQuery({ queryKey: ["server", url], queryFn: async () => (await http.get<T>(url)).data, enabled });

export const post = async <T = unknown,>(url: string, body?: unknown, key = newKey()) => (await http.post<T>(url, body ?? {}, { idempotencyKey: key })).data;

export function Show<T>({ url, children }: { url: string; children: (data: T) => React.ReactNode }) {
  return <Loadable q={useGet<T>(url)}>{children}</Loadable>;
}

export const money = (v: unknown) => (v === undefined || v === null ? "–" : formatRWF(Number(v)));
export const when = (v: unknown) => (v ? formatDate(String(v), "datetime") : "–");
export const day = (v: unknown) => (v ? formatDate(String(v), "long") : "–");

/** A button that runs one command and reports what happened. */
export function Run({ label, run, done = "Done", variant = "outline" }: { label: string; run: () => Promise<unknown>; done?: string; variant?: "default" | "outline" | "ghost" }) {
  return (
    <Button
      variant={variant}
      size="sm"
      onClick={async () => {
        try {
          await run();
          toast.success(done);
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Something went wrong. Try again.");
        }
      }}
    >
      {label}
    </Button>
  );
}

export function Panel({ title, actions, children }: { title?: string; actions?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-line bg-surface p-4">
      {title || actions ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">{title}</h2>
          <div className="flex flex-wrap gap-2">{actions}</div>
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** A scrollable table: `head` names the columns, each row lists its cells. */
export function Grid({ head, rows, empty }: { head: string[]; rows: { key: string; cells: React.ReactNode[] }[]; empty: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-ink-4">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-ink-4">
            {head.map((h) => (
              <th key={h} scope="col" className="px-2 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-divider">
          {rows.map((r) => (
            <tr key={r.key}>
              {r.cells.map((c, i) => (
                <td key={i} className="px-2 py-2 align-top">
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
