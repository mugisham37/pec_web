/** Server implementation of `data/contracts/home.ts`. See docs/integration-B0.md. */
import type * as contract from "../contracts/home.ts";
import { http } from "../http/client.ts";
import { openApprovals } from "../selectors/operations.ts";
import { loadContext, num, toRequisition } from "./ops-context.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;
const get = async (url: string, params?: object) => (await http.get<Raw>(url, { params })).data;
const nums = (o: Raw, ...keys: string[]): Raw => ({ ...o, ...Object.fromEntries(keys.map((k) => [k, Number(o[k])])) });

export const getMyKpis: typeof contract.getMyKpis = async (range) =>
  (await get("/home/kpis", { range })).items.map((k: Raw) => ({ ...k, value: Number(k.value), trend: k.trend?.map(Number) }));

export const listMyTasks: typeof contract.listMyTasks = async () => (await get("/home/tasks")).items;

export const listUpcomingEvents: typeof contract.listUpcomingEvents = async (days = 7) =>
  (await get("/home/upcoming-events", { days })).items.map((e: Raw) => ({
    event: e,
    summary: { sold: e.sold, capacity: e.capacity, sellThrough: e.capacity ? e.sold / e.capacity : 0, revenue: Number(e.revenue) },
  }));

const STATE: Record<string, string> = { skipped: "upcoming" };
export const listMyRequests: typeof contract.listMyRequests = async () =>
  (await get("/home/my-requests")).items.map((x: Raw) => ({
    requisition: toRequisition(x.requisition),
    total: Number(x.total),
    progress: x.track
      .filter((d: Raw) => d.label !== "Complete")
      .map((d: Raw) => ({ label: ["Manager", "Finance", "CEO"].includes(d.label) ? `${d.label} approval` : d.label, state: STATE[d.state] ?? d.state })),
  }));

export const listMyActivity: typeof contract.listMyActivity = async (limit = 6) =>
  (await get("/home/activity", { limit })).items.map((x: Raw) => ({ ...x, href: x.href ?? undefined, actorId: x.actorId ?? undefined }));

export const getCompanyOverview: typeof contract.getCompanyOverview = async (cur, prev) => {
  const d = await get("/company/overview", { from: cur.from, to: cur.to, prevFrom: prev.from, prevTo: prev.to });
  const k = d.kpis;
  return {
    kpis: {
      ...nums(k, "revenue", "expenses", "net"),
      cash: { total: Number(k.cash.total), accounts: k.cash.accounts, byKind: nums(k.cash.byKind, "bank", "momo", "cash"), rows: k.cash.rows.map((a: Raw) => ({ account: a, balance: Number(a.balance) })) },
      owed: nums(k.owed, "total", "tenants", "customers", "overdue"),
    },
    units: d.units.map((u: Raw) => nums(u, "revenue", "expenses", "profit")),
    requisitions: d.requisitions.map((g: Raw) => nums(g, "amount")),
    taxes: d.taxes.map((t: Raw) => ({ taxReturn: t, amount: num(t.amount) ?? 0, estimate: t.status === "draft" })),
    alerts: d.alerts,
  };
};

export const getCompanySeries: typeof contract.getCompanySeries = async (anchor, months) =>
  (await get("/company/series", { anchor, months })).items.map((r: Raw) => nums(r, "income", "expenses", "net", "profit"));

export const listDecisionQueue: typeof contract.listDecisionQueue = async () => {
  const db = await loadContext("inbox");
  const approvals = openApprovals(db).sort((a, b) => Number(db.decidable.has(b.id)) - Number(db.decidable.has(a.id)) || a.dueAt.localeCompare(b.dueAt));
  return { approvals, mine: approvals.filter((a) => db.decidable.has(a.id)).length };
};
