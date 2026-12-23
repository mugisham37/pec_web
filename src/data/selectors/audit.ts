/**
 * S56 audit log views: display module group, verbs, range + filters, record links, CSV rows.
 * Pure; the role scope is applied first with `visibleAuditEvents()` (domain/audit.ts).
 */
import { auditModule } from "../../domain/audit.ts";
import type { AuditEvent } from "../../domain/people.ts";
import type { Module } from "../../domain/permissions.ts";
import { addDays } from "../clock.ts";
import type { DB } from "../schema.ts";
import { taxReturnHref } from "./compliance.ts";

/** Module chip shown on a row (ModuleBadge key). */
export type AuditGroup =
  | "finance"
  | "real-estate"
  | "events"
  | "ecommerce"
  | "tax"
  | "operations"
  | "admin"
  | "people"
  | "security"
  | "settings";
export const AUDIT_GROUP_LABEL: Record<AuditGroup, string> = {
  finance: "Finance",
  "real-estate": "Real estate",
  events: "Events",
  ecommerce: "E-commerce",
  tax: "Tax",
  operations: "Operations",
  admin: "Admin",
  people: "People",
  security: "Security",
  settings: "Settings",
};
const GROUP_OF: Record<Module, AuditGroup> = {
  "real-estate": "real-estate",
  events: "events",
  ecommerce: "ecommerce",
  transactions: "finance",
  invoices: "finance",
  accounts: "finance",
  budgets: "finance",
  reconciliation: "finance",
  reports: "finance",
  requisitions: "operations",
  approvals: "operations",
  taxes: "tax",
  "settings.taxes": "tax",
  contracts: "admin",
  documents: "admin",
  notifications: "admin",
  "audit-log": "security",
  users: "people",
  settings: "settings",
  "settings.company": "settings",
};
const SECURITY_ACTIONS = new Set([
  "login",
  "sign-in-failed",
  "permission-change",
]);
export function auditGroup(
  e: Pick<AuditEvent, "action" | "entity" | "module">,
): AuditGroup {
  if (SECURITY_ACTIONS.has(e.action)) return "security";
  return GROUP_OF[auditModule(e)] ?? "settings";
}

/** Plain verbs for the Action column. */
export const AUDIT_ACTION_LABEL: Record<AuditEvent["action"], string> = {
  create: "created",
  view: "viewed",
  update: "edited",
  approve: "approved",
  reject: "rejected",
  delete: "deleted",
  login: "signed in",
  export: "exported",
  "sign-in-failed": "failed sign-in",
  "permission-change": "changed permission",
  import: "imported",
  pay: "paid",
  transfer: "transferred money",
  post: "posted",
  file: "filed",
};

export type AuditRange = "today" | "7d" | "30d" | "month" | "custom";
export const AUDIT_RANGE_LABEL: Record<AuditRange, string> = {
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  month: "This month",
  custom: "Custom",
};
/** Inclusive date span (Kigali dates, yyyy-mm-dd) of a range. */
export function auditSpan(
  range: AuditRange,
  asOf: string,
  from?: string,
  to?: string,
): { from: string; to: string } {
  if (range === "today") return { from: asOf, to: asOf };
  if (range === "7d") return { from: addDays(asOf, -6), to: asOf };
  if (range === "month") return { from: `${asOf.slice(0, 7)}-01`, to: asOf };
  if (range === "custom" && from)
    return { from, to: to && to >= from ? to : asOf };
  return { from: addDays(asOf, -29), to: asOf };
}

/** yyyy-mm-dd of an ISO timestamp in Kigali (UTC+2, no DST). */
export const kigaliDate = (iso: string) =>
  new Date(Date.parse(iso) + 2 * 3_600_000).toISOString().slice(0, 10);

export type AuditFilter = {
  from: string;
  to: string;
  person: string[];
  module: string[];
  action: string[];
  risk: string[];
  q: string;
};
export function filterAuditEvents<E extends AuditEvent>(
  events: readonly E[],
  f: AuditFilter,
  nameOf: (id: string) => string = (x) => x,
): E[] {
  const q = f.q.trim().toLowerCase();
  return events
    .filter((e) => {
      const d = kigaliDate(e.at);
      if (d < f.from || d > f.to) return false;
      if (f.person.length && !f.person.includes(e.actorId)) return false;
      if (f.module.length && !f.module.includes(auditGroup(e))) return false;
      if (f.action.length && !f.action.includes(e.action)) return false;
      if (f.risk.length && !f.risk.includes(e.risk ?? "low")) return false;
      if (
        q &&
        !`${e.entityRef} ${e.summary} ${nameOf(e.actorId)}`
          .toLowerCase()
          .includes(q)
      )
        return false;
      return true;
    })
    .sort((a, b) => b.at.localeCompare(a.at) || (b.seq ?? 0) - (a.seq ?? 0));
}

/** "197.243.12.4" → "197.243.xx.xx" for people who don't see full addresses. */
export const maskIp = (ip: string) =>
  ip.replace(/^(\d+\.\d+)\.\d+\.\d+$/, "$1.xx.xx");

/** Where "Open record" goes; undefined when the record has no page. */
export function auditRecordLink(
  db: Pick<
    DB,
    | "requisitions"
    | "taxReturns"
    | "bills"
    | "contracts"
    | "users"
    | "accounts"
    | "events"
    | "leases"
    | "products"
  >,
  e: Pick<AuditEvent, "entity" | "entityRef">,
): { href: string; label: string } | undefined {
  const { type, id } = e.entity;
  switch (type) {
    case "requisition": {
      const r = db.requisitions.find((x) => x.id === id);
      return {
        href: `/requisitions/${r?.ref ?? e.entityRef}`,
        label: "Open requisition",
      };
    }
    case "tax-return": {
      // Without the record, the reference "TAX-VAT-2026-12" carries type and period.
      const ref = /^TAX-([A-Z]+)-(\d{4}.*)$/.exec(e.entityRef);
      const t = db.taxReturns.find((x) => x.id === id) ?? (ref ? { type: ref[1]!.toLowerCase() as "vat", period: ref[2]! } : undefined);
      return t ? { href: taxReturnHref(t), label: "Open return" } : undefined;
    }
    case "payroll":
      return { href: "/taxes?type=paye", label: "Open PAYE returns" };
    case "bill": {
      const b = db.bills.find((x) => x.id === id);
      return b
        ? {
            href: `/finance/bills?status=all&bill=${b.ref}`,
            label: "Open bill",
          }
        : undefined;
    }
    case "contract": {
      const c = db.contracts.find((x) => x.id === id);
      return { href: `/contracts/${c?.ref ?? e.entityRef}`, label: "Open contract" };
    }
    case "role":
      return { href: `/settings/roles`, label: "Open role" };
    case "user": {
      const u = db.users.find((x) => x.id === id);
      return u
        ? { href: `/settings/users?edit=${u.slug}`, label: "Open user" }
        : undefined;
    }
    case "account":
    case "transfer": {
      const a = db.accounts.find((x) => x.id === id);
      return a
        ? { href: `/finance/accounts?account=${a.slug}`, label: "Open account" }
        : { href: "/finance/transactions", label: "Open transactions" };
    }
    case "lease": {
      const l = db.leases.find((x) => x.id === id);
      return l
        ? { href: `/real-estate/leases/${l.ref}`, label: "Open lease" }
        : undefined;
    }
    case "event": {
      const ev = db.events.find((x) => x.id === id);
      return ev
        ? { href: `/events/${ev.slug}`, label: "Open event" }
        : undefined;
    }
    case "product": {
      const p = db.products.find((x) => x.id === id);
      return p
        ? { href: `/ecommerce/products/${p.sku}`, label: "Open product" }
        : undefined;
    }
    case "document":
      return { href: `/documents?file=${id}`, label: "Open document" };
    case "report":
      return { href: "/reports", label: "Open reports" };
    default:
      return undefined;
  }
}

/** CSV header order of the audit export. */
export const auditCsvColumns = [
  "Seq",
  "When",
  "Person",
  "Action",
  "Record",
  "Summary",
  "Module",
  "Risk",
  "IP",
  "Hash",
] as const;
