/** Server implementation of `data/contracts/audit.ts`. See docs/integration-B0.md. */
import { auditScope } from "../../domain/audit.ts";
import { ROLE_LABELS, type AuditEvent, type User } from "../../domain/people.ts";
import type * as contract from "../contracts/audit.ts";
import { http, type Page } from "../http/client.ts";
import { auditGroup, type AuditFilter } from "../selectors/audit.ts";
import { allowed, clean } from "./pages.ts";

export { AUDIT_EXPORT_MAX } from "../rules/audit.ts";

type Person = { id: string; name: string; role: User["role"] };
type Wire = Omit<AuditEvent, "actorId" | "entity"> & { actorId: string | null; entityType: string; entityId: string };
type ListWire = Page<Wire> & { users: Person[]; actors: Person[]; scope: ReturnType<typeof auditScope>; fullIp: boolean; canExport: boolean; retentionYears: number };

function toRow(e: Wire, users: Person[] = []) {
  const user = users.find((u) => u.id === e.actorId);
  const row = clean<AuditEvent>({ ...e, actorId: e.actorId ?? "system", entity: { type: e.entityType, id: e.entityId }, ip: e.ip ?? "" });
  return { ...row, who: e.actorId ? (user?.name ?? "Former user") : "system", role: e.actorId ? user && ROLE_LABELS[user.role] : "Automated job" };
}

const params = (f: Partial<AuditFilter>) => ({
  from: f.from || undefined,
  to: f.to || undefined,
  group: f.module?.join(",") || undefined,
  actorId: f.person?.join(",") || undefined,
  action: f.action?.join(",") || undefined,
  risk: f.risk?.join(",") || undefined,
  q: f.q?.trim() || undefined,
});
const list = async (p: object) => (await http.get<ListWire>("/audit-events", { params: p })).data;

export const listAuditPage: typeof contract.listAuditPage = async ({ cursor, limit, sort, ...filter }) => {
  const d = await list({ ...params(filter), cursor, limit, sort });
  const items = d.items.map((e) => toRow(e, d.users));
  return {
    items,
    nextCursor: d.nextCursor,
    total: d.total,
    scope: d.scope,
    fullIp: d.fullIp,
    canExport: d.canExport,
    retentionYears: d.retentionYears,
    actors: d.actors?.map((a) => ({ value: a.id, label: a.name })),
    // Static menus: every group and action can be picked.
    groups: ["finance", "real-estate", "events", "ecommerce", "tax", "operations", "admin", "people", "security", "settings"] as ReturnType<typeof auditGroup>[],
    actions: ["create", "update", "approve", "reject", "delete", "login", "export", "sign-in-failed", "permission-change", "import", "pay", "transfer", "post", "file"] as AuditEvent["action"][],
  };
};

/** shortcut: newest 100 entries of one record; page it when a record collects more. */
export const getEntityActivity: typeof contract.getEntityActivity = async (entityId) => {
  const d = await allowed(list({ entityId, limit: 100 }), undefined as ListWire | undefined);
  return (d?.items ?? []).filter((e) => e.action !== "view").map((e) => toRow(e, d?.users));
};

export const listAuditEvents: typeof contract.listAuditEvents = async () => {
  const d = await list({ limit: 100 });
  return { events: d.items.map((e) => toRow(e, d.users)), scope: d.scope, fullIp: d.fullIp, canExport: d.canExport, retentionYears: d.retentionYears, me: "" };
};

export const getAuditEvent: typeof contract.getAuditEvent = async (id) => toRow((await http.get<Wire>(`/audit-events/${encodeURIComponent(id)}`)).data);

export const verifyAuditChain: typeof contract.verifyAuditChain = async () => (await http.post("/audit-events/verify")).data;

export const exportAuditCsv: typeof contract.exportAuditCsv = async (what, label) => {
  const body = Array.isArray(what) ? { ids: what, label } : { filter: params(what), label };
  const { data } = await http.post<{ count: number; csv: string }>("/audit-events/exports", body);
  return { emailed: false as const, ...data };
};

/** Api mode only: the newest change to any of these record types, for settings "Last changed by". */
export async function lastChange(types: string[]) {
  const pages = await Promise.all(types.map((entityType) => list({ entityType, sort: "-at", limit: 5 })));
  const e = pages
    .flatMap((d) => d.items.filter((x) => x.action !== "view").map((x) => toRow(x, d.users)))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  return e && { at: e.at, who: e.who, id: e.id };
}
