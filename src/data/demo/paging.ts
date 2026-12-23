import type { Page, PageParams } from "../http/client.ts";

/** Demo stand-in for the server's list paging: filter helpers and sort + offset cursor. */
type SortKeys<T> = Record<string, (row: T) => string | number>;
export function paged<T>(rows: T[], p: { sort?: string; cursor?: string; limit?: number }, keys: SortKeys<T>, fallback: string) {
  const sort = p.sort && keys[p.sort.replace(/^-/, "")] ? p.sort : fallback;
  const key = keys[sort.replace(/^-/, "")];
  const dir = sort.startsWith("-") ? -1 : 1;
  // No key for the fallback: keep the incoming order.
  const sorted = !key ? rows : [...rows].sort((a, b) => {
    const x = key(a);
    const y = key(b);
    return dir * (typeof x === "number" ? x - (y as number) : x.localeCompare(y as string));
  });
  const at = Number(p.cursor ?? 0);
  const end = at + (p.limit ?? 20);
  return { items: sorted.slice(at, end), nextCursor: end < sorted.length ? String(end) : null, total: sorted.length };
}
export const picked = (csv: string | undefined, value: string) => !csv || csv.split(",").includes(value);
export const matches = (q: string | undefined, ...values: string[]) => !q?.trim() || values.some((x) => x.toLowerCase().includes(q.trim().toLowerCase()));
export const tally = <T>(rows: T[], key: (row: T) => string) => {
  const counts: Record<string, number> = { all: rows.length };
  for (const r of rows) counts[key(r)] = (counts[key(r)] ?? 0) + 1;
  return counts;
};


/** Demo twin of the server's sorted, offset-cursor lists. */
export function pageOf<T>(rows: T[], { cursor, limit = 20, sort }: PageParams, keys: Record<string, (r: T) => string | number> = {}): Page<T> {
  const by = keys[sort?.replace(/^-/, "") ?? ""];
  const dir = sort?.startsWith("-") ? -1 : 1;
  const sorted = by
    ? [...rows].sort((a, b) => {
        const x = by(a);
        const y = by(b);
        return dir * (typeof x === "number" ? x - (y as number) : x.localeCompare(y as string));
      })
    : rows;
  const from = Number(cursor ?? 0);
  return { items: sorted.slice(from, from + limit), nextCursor: from + limit < sorted.length ? String(from + limit) : null, total: sorted.length };
}
