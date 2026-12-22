/**
 * In-memory demo store. Seeded once, persisted to localStorage per collection that changed,
 * and read through useSyncExternalStore. Records are immutable: every write replaces the
 * collection array, so React sees new references. When pec_server exists only src/data/api changes.
 */
import { buildSeed, SEED_VERSION } from "./seed/index.ts";
import type { Collection, DB } from "./schema.ts";
import { setRoleSource } from "../domain/permissions.ts";
import { DEFAULT_NUMBER_FORMATS, DocType, formatDocNumber, type NumberFormat } from "../domain/settings.ts";

export type { Collection, DB };
export const STORAGE_KEY = `pec:db:v${SEED_VERSION}`;
const STORAGE_PREFIX = "pec:db:";

let pristine: DB | undefined;
let state: DB | undefined;
const dirty = new Set<Collection | "company">();
const listeners = new Set<() => void>();

const seed = () => (pristine ??= buildSeed());
const hasStorage = () => typeof window !== "undefined" && !!window.localStorage;

function load(): DB {
  const base = seed();
  if (!hasStorage()) return base;
  try {
    for (const k of Object.keys(localStorage)) if (k.startsWith(STORAGE_PREFIX) && k !== STORAGE_KEY) localStorage.removeItem(k);
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const saved = JSON.parse(raw) as Partial<Pick<DB, Collection | "company">>;
    for (const k of Object.keys(saved) as (Collection | "company")[]) dirty.add(k);
    return { ...base, ...saved };
  } catch {
    localStorage.removeItem(STORAGE_KEY);
    return base;
  }
}

function persist() {
  if (!hasStorage() || !state) return;
  const out: Partial<Record<Collection | "company", unknown>> = {};
  for (const k of dirty) out[k] = state[k];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(out));
  } catch (e) {
    // shortcut: quota errors keep changes in memory only, fine for a demo; a real backend removes this.
    console.warn("Demo data not saved (storage full)", e);
  }
}

/** Current snapshot. Stable between writes. */
export function getDb(): DB {
  return (state ??= load());
}
/** Snapshot used while hydrating: the untouched seed, identical on server and client. */
export function getServerDb(): DB {
  return seed();
}
export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  for (const fn of listeners) fn();
}

/** Applies a patch of whole collections. The recipe must return new arrays, not mutate. */
export function mutate(recipe: (db: DB) => Partial<Pick<DB, Collection>>): void {
  const patch = recipe(getDb());
  state = { ...getDb(), ...patch };
  for (const k of Object.keys(patch) as Collection[]) dirty.add(k);
  persist();
  emit();
}

type Row<K extends Collection> = DB[K][number];
type WithId = { id: string };

export function insert<K extends Collection>(collection: K, row: Row<K>): void {
  mutate((db) => ({ [collection]: [...db[collection], row] }) as Partial<Pick<DB, Collection>>);
}
export function update<K extends Collection>(collection: K, id: string, patch: Partial<Row<K>>): void {
  mutate((db) => ({ [collection]: (db[collection] as WithId[]).map((r) => (r.id === id ? { ...r, ...patch } : r)) }) as Partial<Pick<DB, Collection>>);
}
export function remove<K extends Collection>(collection: K, id: string): void {
  mutate((db) => ({ [collection]: (db[collection] as WithId[]).filter((r) => r.id !== id) }) as Partial<Pick<DB, Collection>>);
}

/** Drops every saved change and returns to the seed. */
export function resetDemoData(): void {
  if (hasStorage()) localStorage.removeItem(STORAGE_KEY);
  dirty.clear();
  state = seed();
  emit();
}

type RefFormat = Pick<NumberFormat, "prefix" | "sep" | "year" | "pad" | "reset" | "next">;
/**
 * The live number format for a doc type ("payout") or its original prefix ("REQ"), from
 * db.numberFormats (S57-b). Unknown prefixes (EVT, MT, TRF) keep the plain PREFIX-YYYY-0000 look.
 */
export function refFormat(key: string, width = 4): RefFormat {
  const formats = getDb().numberFormats ?? DEFAULT_NUMBER_FORMATS;
  const type = (DocType.safeParse(key).success ? key : DEFAULT_NUMBER_FORMATS.find((f) => f.prefix === key)?.docType) as DocType | undefined;
  return formats.find((f) => f.docType === type) ?? { prefix: key, sep: "-", year: "YYYY", pad: width, reset: "yearly" };
}
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\/-]/g, "\\$&");
/** Matches refs written with this format; group 1 is the running number. Yearly reset only counts this year. */
export function refPattern(f: Pick<RefFormat, "prefix" | "sep" | "year" | "reset">, year: string): RegExp {
  const y = f.year === "none" ? "" : f.reset === "yearly" ? (f.year === "YYYY" ? year : year.slice(2)) : f.year === "YYYY" ? "\\d{4}" : "\\d{2}";
  return new RegExp(`^${[esc(f.prefix), y, "(\\d+)"].filter(Boolean).join(esc(f.sep))}$`);
}
/** Highest running number already used for this format in `rows`. */
export function lastRefNumber(rows: readonly { ref: string }[], f: Pick<RefFormat, "prefix" | "sep" | "year" | "reset">, year = "2026"): number {
  const re = refPattern(f, year);
  return rows.reduce((m, r) => Math.max(m, Number(re.exec(r.ref)?.[1] ?? 0)), 0);
}
/** `count` consecutive refs, e.g. nextRefs(db.transactions, "TX", 2) → ["TX-2026-000412", "TX-2026-000413"]. */
export function nextRefs(rows: readonly { ref: string }[], key: string, count: number, year = "2026", width = 4): string[] {
  const f = refFormat(key, width);
  const start = Math.max(lastRefNumber(rows, f, year) + 1, f.next ?? 1);
  return Array.from({ length: count }, (_, i) => formatDocNumber(f, `${year}-01-01`, start + i));
}
/** Next human ref for a doc type or prefix, e.g. nextRef(db.requisitions, "REQ") → "REQ-2026-0071". Reads the S57-b number formats. */
export function nextRef(rows: readonly { ref: string }[], key: string, year = "2026", width = 4): string {
  return nextRefs(rows, key, 1, year, width)[0]!;
}

/** Replaces the company profile (a singleton, not a collection). */
export function setCompany(recipe: (c: DB["company"]) => DB["company"]): void {
  state = { ...getDb(), company: recipe(getDb().company) };
  dirty.add("company");
  persist();
  emit();
}

// S55 role edits live in db.roles; every permission check reads them through this.
setRoleSource(() => getDb().roles);
