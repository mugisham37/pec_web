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
import { addDays,today } from "../clock.ts";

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
