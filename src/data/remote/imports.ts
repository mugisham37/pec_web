/** Server implementation of `data/contracts/imports.ts`. See docs/integration-B0.md. */
import type { EntityLink, ImportJob, ImportType } from "../../domain/index.ts";
import type { ImportContext } from "../../domain/import-rules.ts";
import type * as contract from "../contracts/imports.ts";
import { ApiError, http, newKey, type Page } from "../http/client.ts";
import { all, clean } from "./pages.ts";

type Wire = {
  id: string;
  type: ImportType;
  fileName: string;
  status: "mapping" | "checked" | "running" | "failed" | "done" | "undone";
  rowCount: number;
  mapping: Record<string, string>;
  results: ImportJob["results"] | null;
  created: EntityLink[] | null;
  kept: EntityLink[] | null;
  byId: string;
  byName?: string | null;
  createdAt: string;
  undoUntil: string | null;
  undoneAt: string | null;
  error: string | null;
};
const toJob = (j: Wire) =>
  clean<ImportJob & { byName: string }>({
    ...j,
    byName: j.byName ?? "Someone",
    at: j.createdAt,
    undoUntil: j.undoUntil ?? j.createdAt,
    status: j.status === "done" || j.status === "undone" ? j.status : "partial",
    results: j.results ?? { created: 0, updated: 0, skipped: j.rowCount, errors: 0 },
    created: j.created ?? [],
  });
const path = (id: string, rest = "") => `/imports/${encodeURIComponent(id)}${rest}`;
const read = async (id: string) => (await http.get<Wire & { records: (EntityLink & { label: string; href?: string })[] }>(path(id))).data;
const once = () => ({ idempotencyKey: newKey() });

export const listImportJobs: typeof contract.listImportJobs = async () => (await all<Wire>("/imports")).map(toJob);
export const listImportJobsPage: typeof contract.listImportJobsPage = async (p) => {
  const { data } = await http.get<Page<Wire>>("/imports", { params: p });
  return { items: data.items.map(toJob), nextCursor: data.nextCursor };
};
export const getImportJob: typeof contract.getImportJob = async (id) => toJob(await read(id));
export const getImportDetail: typeof contract.getImportDetail = async (id) => {
  const d = await read(id);
  const job = toJob(d);
  return {
    job,
    records: job.created.map((link) => ({ link, rec: d.records.find((r) => r.type === link.type && r.id === link.id) })),
  };
};
export const getImportContext: typeof contract.getImportContext = async (type) => (await http.get<ImportContext>("/imports/context", { params: { type } })).data;

/** Upload rows, queue the job and wait for the worker (about a minute at most). */
export const runImport: typeof contract.runImport = async ({ type, fileName, rows, fileRows }) => {
  // Rows already carry field keys, so every key maps to itself.
  const mapping = Object.fromEntries([...new Set(rows.flatMap(Object.keys))].map((k) => [k, k]));
  const { data: created } = await http.post<Wire>("/imports", { type, fileName, rows, mapping }, once());
  await http.post(path(created.id, "/check"));
  await http.post(path(created.id, "/run"), undefined, once());
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    const d = await read(created.id);
    if (d.status === "failed") throw new ApiError(d.error ?? "The import failed.", "invalid");
    if (d.status === "done") {
      const job = toJob(d);
      return { ...job, results: { ...job.results, skipped: (fileRows ?? rows.length) - job.results.created } };
    }
  }
  throw new ApiError("The import is still running. Check Import history in a minute.", "network");
};

export const recordImportJob: typeof contract.recordImportJob = async () => {
  throw new ApiError("The server creates records itself; use runImport.", "invalid");
};

const accountNames = async () => new Map((await http.get<{ id: string; name: string }[]>("/accounts")).data.map((a) => [a.id, a.name]));
export const importOpeningBalances: typeof contract.importOpeningBalances = async (rows, fileName) => {
  const [names, ctx] = await Promise.all([accountNames(), getImportContext("opening-balances")]);
  return runImport({ type: "opening-balances", fileName, rows: rows.map((r) => ({ account: names.get(r.accountId) ?? r.accountId, balance: String(r.balance), asOf: ctx.booksStart ?? ctx.today })) });
};
export const importTransactions: typeof contract.importTransactions = async (rows, fileName) => {
  const names = await accountNames();
  return runImport({ type: "transactions", fileName, rows: rows.map((r) => ({ date: r.date, description: r.description, amount: String(r.amount), account: names.get(r.accountId) ?? r.accountId })) });
};

export const undoImport: typeof contract.undoImport = async (id) => ({ kept: (await http.post<Wire>(path(id, "/undo"), undefined, once())).data.kept ?? [] });
export const undoPreview: typeof contract.undoPreview = async (id) => (await http.get<{ kept: number; removable: number }>(path(id, "/undo-preview"))).data;
