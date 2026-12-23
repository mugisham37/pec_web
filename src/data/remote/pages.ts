import { ApiError, http, type Page } from "../http/client.ts";

/** Follows the cursor to the end; `maxPages` is for feeds that only need the newest rows. */
export async function all<T>(url: string, params: Record<string, unknown> = {}, maxPages = Infinity): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | undefined;
  for (let i = 0; i < maxPages; i++) {
    const { data } = await http.get<Page<T>>(url, { params: { ...params, limit: 100, cursor } });
    items.push(...data.items);
    if (!data.nextCursor) break;
    cursor = data.nextCursor;
  }
  return items;
}

/** The server sends null for "not set"; the domain types use undefined. */
export const clean = <T>(row: object) => Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null)) as T;

/** `fallback` when this role may not read it. */
export const allowed = <T>(p: Promise<T>, fallback: T): Promise<T> =>
  p.catch((e) => {
    if (e instanceof ApiError && (e.code === "forbidden" || e.code === "not-found")) return fallback;
    throw e;
  });
