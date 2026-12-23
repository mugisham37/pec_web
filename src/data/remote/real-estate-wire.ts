/** Wire conversions shared by the real-estate remote modules: money strings → numbers, nulls → absent. */
import { http, newKey, toMoney, type Page } from "../http/client.ts";

const MONEY = new Set(
  ("amount balance rent overdue overdueAmount owed owedNow paid outstanding billed collected commission commissionPrev income expenses net netPrev " +
    "commissionTrend netTrend due rentRoll listedRent expensesTotal carried raised remaining gross deductions cost estCost basis sale pipeline " +
    "revenue prevRevenue revenueTrend actual pending profit unitPrice vat otherIncome budgeted totalIncome costs expectedCommission receivedFromBuyers contractValue price agreedPrice deposit refund held serviceCharge total paidTotal balanceAfter spent budget limit").split(" "),
);

function wire(v: unknown, key = ""): unknown {
  if (Array.isArray(v)) return v.map((x) => wire(x, key));
  if (v && typeof v === "object")
    return Object.fromEntries(
      Object.entries(v)
        .filter(([, x]) => x !== null)
        .map(([k, x]) => [k === "renewalOfId" ? "renewalOf" : k, wire(x, k)]),
    );
  return MONEY.has(key) && typeof v === "string" && /^-?\d+$/.test(v) ? toMoney({ v }, "v").v : v;
}

export const get = async <T>(path: string, params?: object) => wire((await http.get(path, { params })).data) as T;

/** POST command; one Idempotency-Key per user action (ignored by routes that aren't idempotent). */
export const post = async <T>(path: string, body?: unknown, config?: { headers?: Record<string, string> }) => wire((await http.post(path, body, { idempotencyKey: newKey(), ...config })).data) as T;

/** Money goes out as digit strings. */
export const str = (n: number | undefined) => (n === undefined ? undefined : String(n));

/** Drops empty form fields the server would reject. */
export const filled = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== undefined));

// shortcut: the screens filter, sort and total on the client, so every page is read; move to cursor lists
// with server `sort` when a company has more than a few hundred rows.
export async function all<T, E extends object = object>(path: string, params?: object): Promise<{ items: T[] } & E> {
  let cursor: string | undefined;
  let first: (Page<T> & E) | undefined;
  const items: T[] = [];
  do {
    const page = await get<Page<T> & E>(path, { ...params, limit: 100, cursor });
    first ??= page;
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
  return { ...first!, items };
}
