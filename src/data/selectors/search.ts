/**
 * S65 global search. No stored index: `buildSearchIndex(db)` maps the store to SearchDocs
 * (memoise it on the db snapshot), `searchDocs()` filters by permission FIRST, then ranks and counts,
 * so counts never reveal hidden records. shortcut: linear scan, move to server search with pec_server.
 */
import {
  can,
  type Module,
  type PermissionUser,
} from "../../domain/permissions.ts";
import { addDays, today } from "../clock.ts";
import type { DB } from "../schema.ts";
import { invoiceTotals } from "../../domain/rules.ts";

export type SearchKind =
  | "requisition"
  | "bill"
  | "invoice"
  | "supplier"
  | "tenant"
  | "property"
  | "event"
  | "order"
  | "product"
  | "contract"
  | "document"
  | "person"
  | "page"
  | "action";
export type SearchScope = "all" | "money" | "records" | "people" | "actions";
export const SCOPE_KINDS: Record<
  Exclude<SearchScope, "all">,
  readonly SearchKind[]
> = {
  money: ["requisition", "bill", "invoice", "supplier"],
  records: ["document", "contract", "event", "property", "order", "product"],
  people: ["person", "tenant"],
  actions: ["page", "action"],
};

export type SearchDoc = {
  id: string;
  kind: SearchKind;
  module: Module;
  title: string;
  ref?: string;
  amount?: number;
  status?: string;
  /** Digits-only identifiers (TIN, phone) matched exactly. */
  ids?: string[];
  subtitle: string;
  date?: string;
  open?: boolean;
  href: string;
  keywords: string[];
  department?: string;
  ownerId?: string;
  /** Pages/actions arrive already permission-checked by the caller. */
  checked?: boolean;
};

type IndexDb = Pick<
  DB,
  | "requisitions"
  | "bills"
  | "invoices"
  | "suppliers"
  | "tenants"
  | "properties"
  | "events"
  | "orders"
  | "products"
  | "contracts"
  | "documents"
  | "users"
  | "customers"
>;

export function buildSearchIndex(db: IndexDb): SearchDoc[] {
  const out: SearchDoc[] = [];
  for (const r of db.requisitions)
    out.push({
      id: r.id,
      kind: "requisition",
      module: "requisitions",
      title: r.title,
      ref: r.ref,
      amount: r.items.reduce((t, i) => t + i.qty * i.unitPrice, 0),
      status: r.status,
      subtitle: `Requisition · ${r.payee.name}`,
      date: r.createdAt.slice(0, 10),
      open: !["paid", "closed", "rejected", "cancelled"].includes(r.status),
      href: `/requisitions/${r.ref}`,
      keywords: [r.payee.name, r.status],
      department: r.departmentId,
      ownerId: r.requesterId,
      ids: r.payee.tin ? [r.payee.tin] : undefined,
    });
  for (const b of db.bills)
    out.push({
      id: b.id,
      kind: "bill",
      module: "invoices",
      title: `${b.supplierName} – ${b.description}`,
      ref: b.ref,
      amount: b.net + b.vat - b.withholding,
      status: b.status,
      subtitle: `Bill · ${b.status}`,
      date: b.billDate,
      open: b.status !== "paid" && b.status !== "void",
      href: `/finance/bills?bill=${b.ref}`,
      keywords: [b.supplierName, b.supplierRef ?? ""],
      department: b.departmentId,
    });
  for (const i of db.invoices)
    out.push({
      id: i.id,
      kind: "invoice",
      module: "invoices",
      title: i.customer.name,
      ref: i.ref,
      amount: invoiceTotals(i.lines).total,
      status: i.status,
      subtitle: `Invoice · ${i.status}`,
      date: i.issueDate,
      open: i.status === "issued",
      href: `/finance/invoices/${i.ref}`,
      keywords: [i.customer.name],
      department: i.departmentId,
      ids: i.customer.tin ? [i.customer.tin] : undefined,
    });
  for (const s of db.suppliers)
    out.push({
      id: s.id,
      kind: "supplier",
      module: "invoices",
      title: s.name,
      subtitle: `Supplier · TIN ${s.tin}`,
      href: `/ecommerce/suppliers/${s.slug}`,
      keywords: [],
      ids: [s.tin],
    });
  for (const t of db.tenants)
    out.push({
      id: t.id,
      kind: "tenant",
      module: "real-estate",
      title: t.name,
      subtitle: "Tenant",
      href: `/real-estate/tenants/${t.slug}`,
      keywords: [],
      department: "real-estate",
      ids: [t.contact.phone?.replace(/\D/g, ""), t.tin, t.idNumber].filter((x): x is string => !!x),
    });
  for (const p of db.properties)
    out.push({
      id: p.id,
      kind: "property",
      module: "real-estate",
      title: p.name,
      subtitle: "Property",
      href: `/real-estate/properties/${p.slug}`,
      keywords: [],
      department: "real-estate",
    });
  for (const e of db.events)
    out.push({
      id: e.id,
      kind: "event",
      module: "events",
      title: e.name,
      ref: e.ref,
      subtitle: `Event · ${e.startsAt.slice(0, 10)}`,
      date: e.startsAt.slice(0, 10),
      open: e.startsAt.slice(0, 10) >= today(),
      href: `/events/${e.slug}`,
      keywords: [],
      department: "events",
    });
  const customer = new Map(db.customers.map((c) => [c.id, c.name]));
  for (const o of db.orders)
    out.push({
      id: o.id,
      kind: "order",
      module: "ecommerce",
      title: customer.get(o.customerId) ?? o.ref,
      ref: o.ref,
      status: o.status,
      subtitle: `Order · ${o.status}`,
      date: o.createdAt.slice(0, 10),
      href: `/ecommerce/orders/${o.ref}`,
      keywords: [o.status],
      department: "ecommerce",
    });
  for (const p of db.products)
    out.push({
      id: p.id,
      kind: "product",
      module: "ecommerce",
      title: p.name,
      ref: p.sku,
      subtitle: `Product · ${p.sku}`,
      href: `/ecommerce/products/${p.sku}`,
      keywords: [],
      department: "ecommerce",
    });
  for (const c of db.contracts)
    out.push({
      id: c.id,
      kind: "contract",
      module: "contracts",
      title: c.title,
      ref: c.ref,
      status: c.status,
      subtitle: `Contract · ${c.parties.map((p) => p.name).join(", ")}`,
      date: c.start,
      href: `/contracts/${c.ref}`,
      keywords: c.parties.map((p) => p.name),
      department: c.departmentId,
      ownerId: c.ownerId,
    });
  for (const d of db.documents)
    out.push({
      id: d.id,
      kind: "document",
      module: "documents",
      title: d.name,
      subtitle: `Document · ${d.folder}`,
      date: d.createdAt.slice(0, 10),
      href: `/documents?doc=${d.id}`,
      keywords: [d.folder],
      ownerId: d.uploaderId,
    });
  for (const u of db.users)
    out.push({
      id: u.id,
      kind: "person",
      module: "users",
      title: u.name,
      subtitle: `${u.title}${u.department ? ` · ${u.department}` : ""}`,
      href: `/settings/users?edit=${u.slug}`,
      keywords: [u.title, u.role],
      ids: [u.phone.replace(/\D/g, "")],
    });
  return out;
}

/** Lowercase, no accents, single spaces. */
export const normalise = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** Exact ref/TIN 100 › title prefix 60 › every word prefixes a title word 40 › substring 20 › keyword 10; +10 open, +5 recent (≤30 d). 0 = no match. */
export function scoreDoc(
  doc: SearchDoc,
  query: string,
  asOf = today(),
): number {
  const q = normalise(query);
  if (!q) return 0;
  const digits = q.replace(/[\s-]/g, "");
  const title = normalise(doc.title);
  let base = 0;
  if (
    (doc.ref && normalise(doc.ref) === q) ||
    (/^\d{6,}$/.test(digits) &&
      doc.ids?.some((i) => i === digits || i.endsWith(digits)))
  )
    base = 100;
  else if (title.startsWith(q)) base = 60;
  else if (
    q
      .split(" ")
      .every((t) => title.split(/[\s–-]+/).some((w) => w.startsWith(t)))
  )
    base = 40;
  else if (
    title.includes(q) ||
    (doc.ref && normalise(doc.ref).includes(q)) ||
    normalise(doc.subtitle).includes(q)
  )
    base = 20;
  else if (doc.keywords.some((k) => normalise(k).includes(q))) base = 10;
  if (!base) return 0;
  return (
    base +
    (doc.open ? 10 : 0) +
    (doc.date && doc.date >= addDays(asOf, -30) ? 5 : 0)
  );
}

/** Staff without users:view still find people, as a light directory (name, title, department). */
const canSee = (user: PermissionUser, d: SearchDoc) =>
  d.kind === "person" || d.checked
    ? true
    : can(user, d.module, "view", {
        department: d.department,
        ownerId: d.ownerId,
      });

export type SearchHit = SearchDoc & { score: number };
export type SearchResult = {
  hits: SearchHit[];
  counts: Record<SearchScope, number>;
  top?: SearchHit;
};

/** Permission filter, then rank, then count per scope. */
export function searchDocs(
  docs: readonly SearchDoc[],
  user: PermissionUser,
  query: string,
  scope: SearchScope = "all",
  asOf = today(),
): SearchResult {
  const all = docs
    .filter((d) => canSee(user, d))
    .map((d) => ({ ...d, score: scoreDoc(d, query, asOf) }))
    .filter((h) => h.score > 0)
    .sort(
      (a, b) =>
        b.score - a.score ||
        (b.date ?? "").localeCompare(a.date ?? "") ||
        a.title.localeCompare(b.title),
    );
  const inScope = (s: Exclude<SearchScope, "all">) => (h: SearchHit) =>
    SCOPE_KINDS[s].includes(h.kind);
  const counts = {
    all: all.length,
    money: all.filter(inScope("money")).length,
    records: all.filter(inScope("records")).length,
    people: all.filter(inScope("people")).length,
    actions: all.filter(inScope("actions")).length,
  };
  const hits = scope === "all" ? all : all.filter(inScope(scope));
  const [first, second] = hits;
  const top =
    first && first.score >= 40 && (!second || first.score - second.score >= 10)
      ? first
      : undefined;
  return { hits, counts, top };
}

/** Batch-2 pages that live outside the sidebar nav (settings sections, profile, tax returns, import). */
export type ExtraPage = { title: string; href: string; subtitle: string; module?: Module; action?: "view" | "edit" | "create"; keywords?: string[] };
export function extraPages(asOf = today()): ExtraPage[] {
  const month = asOf.slice(0, 7);
  return [
    { title: "Settings", href: "/settings", subtitle: "Company, money, workflow, people, data", module: "settings" },
    { title: "Company profile", href: "/settings/company", subtitle: "Settings · TIN, address, logo", module: "settings.company", keywords: ["tin", "logo"] },
    { title: "Departments", href: "/settings/departments", subtitle: "Settings · managers and colours", module: "settings.company" },
    { title: "Document numbering", href: "/settings/numbering", subtitle: "Settings · reference formats", module: "settings.company", keywords: ["prefix"] },
    { title: "Tax settings", href: "/settings/taxes", subtitle: "Settings · PAYE bands, RSSB, VAT rates", module: "settings.taxes", keywords: ["paye", "rssb", "vat"] },
    { title: "Import data", href: "/settings/import", subtitle: "Settings · tenants, products, balances from Excel", module: "settings", action: "create", keywords: ["excel", "csv", "upload"] },
    { title: "Users", href: "/settings/users", subtitle: "Settings · people and invitations", module: "users" },
    { title: "Roles & permissions", href: "/settings/roles", subtitle: "Settings · who can do what", module: "users" },
    { title: "Approval rules", href: "/settings/approval-rules", subtitle: "Settings · who approves what", module: "approvals", action: "edit" },
    { title: "Audit log", href: "/audit-log", subtitle: "Who did what, when", module: "audit-log", keywords: ["history"] },
    { title: `PAYE return ${month}`, href: `/taxes/paye/${month}`, subtitle: "Taxes · payroll tax and RSSB", module: "taxes", keywords: ["paye", "rssb", "payroll"] },
    { title: `Withholding tax ${month}`, href: `/taxes/wht/${month}`, subtitle: "Taxes · WHT 15%", module: "taxes", keywords: ["wht"] },
    { title: "My profile", href: "/profile", subtitle: "Profile · password, 2-step, sessions", keywords: ["security", "password"] },
    { title: "Notification settings", href: "/profile/notifications", subtitle: "Profile · what reaches you" },
    { title: "Out of office", href: "/profile/out-of-office", subtitle: "Profile · delegate approvals", keywords: ["delegate", "leave"] },
    { title: "Display", href: "/profile/display", subtitle: "Profile · language, density, start page" },
    { title: "My activity", href: "/profile/activity", subtitle: "Profile · your audit trail" },
  ];
}

/** Page docs from the (already guarded) nav plus permitted extra pages; deduped by href. */
export function pageDocs(
  user: PermissionUser,
  nav: readonly { title: string; items: readonly { label: string; href: string }[] }[],
  asOf = today(),
): SearchDoc[] {
  const seen = new Set<string>();
  const out: SearchDoc[] = [];
  const add = (title: string, href: string, subtitle: string, keywords: string[] = []) => {
    if (seen.has(href)) return;
    seen.add(href);
    out.push({ id: `page:${href}`, kind: "page", module: "settings", title, subtitle, href, keywords, checked: true });
  };
  for (const s of nav) for (const i of s.items) add(i.label, i.href, `Page · ${s.title}`);
  for (const p of extraPages(asOf))
    if (!p.module || can(user, p.module, p.action ?? "view")) add(p.title, p.href, p.subtitle, p.keywords);
  return out;
}
