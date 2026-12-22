/** Sidebar per workspace + shared groups, filtered by permissions. Icons are components: compute client-side. */
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRightIcon, BarChart3Icon, BellIcon, BoxesIcon, Building2Icon, CalendarDaysIcon, CheckCheckIcon, ClipboardListIcon,
  CoinsIcon, FileSignatureIcon, FileTextIcon, FolderIcon, GaugeIcon, HandCoinsIcon, HistoryIcon, HomeIcon, KeyRoundIcon,
  LandmarkIcon, LayoutGridIcon, LockIcon, PackageIcon, SettingsIcon, PiggyBankIcon, ReceiptIcon, ScaleIcon, ShieldCheckIcon, ShoppingCartIcon,
  TicketIcon,
  ScanLineIcon, TruckIcon, Undo2Icon, UserRoundIcon, UsersIcon, WorkflowIcon, WrenchIcon,
} from "lucide-react";
import type { User } from "../domain/people.ts";
import { can, grantFor, type Action, type Module } from "../domain/permissions.ts";

export type NavItem = { label: string; href: string; icon?: LucideIcon; badge?: number };
export type NavSection = { title: string; items: NavItem[] };

export const WORKSPACES = ["company", "real-estate", "events", "ecommerce", "finance"] as const;
export type Workspace = (typeof WORKSPACES)[number];
export const WORKSPACE_LABELS: Record<Workspace, string> = {
  company: "Company", "real-estate": "Real estate", events: "Events & ticketing", ecommerce: "E-commerce", finance: "Finance",
};
export const WORKSPACE_HOME: Record<Workspace, string> = {
  company: "/", "real-estate": "/real-estate", events: "/events", ecommerce: "/ecommerce", finance: "/finance",
};

type Guard = { module: Module; action?: Action } | ((u: User) => boolean);
type Def = NavItem & { guard?: Guard; badgeKey?: BadgeKey };
export type BadgeKey = "approvals" | "notifications";
export type Badges = Partial<Record<BadgeKey, number>>;

const view = (module: Module): Guard => ({ module });
const WORKSPACE_NAV: Record<Workspace, { title: string; items: Def[] }> = {
  company: {
    title: "Company",
    items: [
      { label: "My work", href: "/", icon: HomeIcon },
      { label: "Dashboard", href: "/dashboard", icon: GaugeIcon, guard: (u) => u.role === "ceo" || u.role === "finance-manager" || u.role === "auditor" },
    ],
  },
  "real-estate": {
    title: "Real estate",
    items: [
      { label: "Overview", href: "/real-estate", icon: LayoutGridIcon },
      { label: "Properties", href: "/real-estate/properties", icon: Building2Icon },
      { label: "Rent", href: "/real-estate/rent", icon: CoinsIcon },
      { label: "Tenants", href: "/real-estate/tenants", icon: UsersIcon },
      { label: "Landlords", href: "/real-estate/landlords", icon: KeyRoundIcon },
      { label: "Commissions", href: "/real-estate/commissions", icon: HandCoinsIcon },
      { label: "Maintenance", href: "/real-estate/maintenance", icon: WrenchIcon },
      { label: "Sales", href: "/real-estate/sales", icon: BarChart3Icon },
    ].map((i) => ({ ...i, guard: view("real-estate") })),
  },
  events: {
    title: "Events",
    items: [
      { label: "Overview", href: "/events", icon: LayoutGridIcon, guard: view("events") },
      { label: "All events", href: "/events/list", icon: CalendarDaysIcon, guard: view("events") },
      { label: "Box office", href: "/events/sell", icon: TicketIcon, guard: { module: "events", action: "sell" } },
      { label: "Check-in", href: "/events/check-in", icon: ScanLineIcon, guard: { module: "events", action: "check-in" } },
    ],
  },
  ecommerce: {
    title: "E-commerce",
    items: [
      { label: "Overview", href: "/ecommerce", icon: LayoutGridIcon },
      { label: "Orders", href: "/ecommerce/orders", icon: ShoppingCartIcon },
      { label: "Products", href: "/ecommerce/products", icon: PackageIcon },
      { label: "Inventory", href: "/ecommerce/inventory", icon: BoxesIcon },
      { label: "Purchases", href: "/ecommerce/purchases", icon: TruckIcon },
      { label: "Returns", href: "/ecommerce/returns", icon: Undo2Icon },
      { label: "Customers", href: "/ecommerce/customers", icon: UsersIcon },
      { label: "Suppliers", href: "/ecommerce/suppliers", icon: Building2Icon },
    ].map((i) => ({ ...i, guard: view("ecommerce") })),
  },
  finance: {
    title: "Finance",
    items: [
      { label: "Overview", href: "/finance", icon: LayoutGridIcon, guard: view("transactions") },
      { label: "Transactions", href: "/finance/transactions", icon: ArrowLeftRightIcon, guard: view("transactions") },
      { label: "Invoices", href: "/finance/invoices", icon: FileTextIcon, guard: view("invoices") },
      { label: "Bills", href: "/finance/bills", icon: ReceiptIcon, guard: view("invoices") },
      { label: "Accounts", href: "/finance/accounts", icon: LandmarkIcon, guard: view("accounts") },
      { label: "Reconciliation", href: "/finance/reconciliation", icon: ScaleIcon, guard: view("reconciliation") },
      { label: "Budgets", href: "/finance/budgets", icon: PiggyBankIcon, guard: view("budgets") },
      { label: "Month-end close", href: "/finance/close", icon: LockIcon, guard: view("reconciliation") },
      { label: "Reports", href: "/reports", icon: BarChart3Icon, guard: view("reports") },
    ],
  },
};

const SHARED: { title: string; items: Def[] }[] = [
  {
    title: "Operations",
    items: [
      { label: "Requisitions", href: "/requisitions", icon: ClipboardListIcon, guard: view("requisitions") },
      { label: "Approvals", href: "/approvals", icon: CheckCheckIcon, guard: view("approvals"), badgeKey: "approvals" },
    ],
  },
  {
    title: "Compliance",
    items: [
      { label: "Taxes", href: "/taxes", icon: ReceiptIcon, guard: view("taxes") },
      { label: "Contracts", href: "/contracts", icon: FileSignatureIcon, guard: view("contracts") },
    ],
  },
  {
    title: "Records",
    items: [
      { label: "Documents", href: "/documents", icon: FolderIcon, guard: view("documents") },
      { label: "Notifications", href: "/notifications", icon: BellIcon, guard: view("notifications"), badgeKey: "notifications" },
      { label: "Audit log", href: "/audit-log", icon: HistoryIcon, guard: (u) => can(u, "audit-log", "view") && grantFor(u, "audit-log").scope !== "own" },
    ],
  },
  {
    title: "Admin",
    items: [
      { label: "Users", href: "/settings/users", icon: UserRoundIcon, guard: { module: "users", action: "edit" } },
      { label: "Roles", href: "/settings/roles", icon: ShieldCheckIcon, guard: { module: "users", action: "edit" } },
      { label: "Approval rules", href: "/settings/approval-rules", icon: WorkflowIcon, guard: { module: "settings", action: "edit" } },
      // Hub for company, departments, taxes, numbering, import, setup; longest-href keeps Users/Roles/Rules active on their own pages.
      { label: "Settings", href: "/settings", icon: SettingsIcon, guard: (u) => can(u, "settings", "view") || can(u, "settings.company", "view") || can(u, "settings.taxes", "view") },
    ],
  },
];

const allowed = (u: User, g?: Guard) => !g || (typeof g === "function" ? g(u) : can(u, g.module, g.action ?? "view"));
const build = (u: User, defs: Def[], badges: Badges): NavItem[] =>
  defs.filter((d) => allowed(u, d.guard)).map((d) => ({ label: d.label, href: d.href, icon: d.icon, ...(d.badgeKey && badges[d.badgeKey] ? { badge: badges[d.badgeKey] } : {}) }));

/** Workspaces this user can open (Company is always there). */
export function workspacesFor(user: User): Workspace[] {
  return WORKSPACES.filter((w) => w === "company" || build(user, WORKSPACE_NAV[w].items, {}).length > 0);
}

/** Sidebar for a workspace: its own group first, then the shared groups the user may see. */
export function navFor(workspace: Workspace, user: User, badges: Badges = {}): NavSection[] {
  const own = WORKSPACE_NAV[workspace];
  return [{ title: own.title, items: build(user, own.items, badges) }, ...SHARED.map((s) => ({ title: s.title, items: build(user, s.items, badges) }))].filter((s) => s.items.length > 0);
}

/** Every page the user can reach, de-duplicated (command palette). */
export function allNavFor(user: User): NavSection[] {
  const seen = new Set<string>();
  return [...workspacesFor(user).map((w) => WORKSPACE_NAV[w]), ...SHARED]
    .map((s) => ({ title: s.title, items: build(user, s.items, {}).filter((i) => !seen.has(i.href) && seen.add(i.href)) }))
    .filter((s) => s.items.length > 0);
}

/** Workspace a URL belongs to; null for shared pages (requisitions, taxes…) which keep the current one. */
export function workspaceFromPath(pathname: string): Workspace | null {
  const seg = pathname.split("/")[1] ?? "";
  if (seg === "" || seg === "dashboard") return "company";
  if (seg === "real-estate" || seg === "events" || seg === "ecommerce" || seg === "finance") return seg;
  if (seg === "reports") return "finance";
  return null;
}

/** Where a user lands when the URL doesn't pick a workspace. */
export function defaultWorkspace(user: User): Workspace {
  if (user.department) return user.department;
  if (user.role === "finance-manager" || user.role === "accountant") return "finance";
  return "company";
}

/** Routes without their own nav row, highlighted as the row they belong to. */
const NAV_ALIASES: [from: string, to: string][] = [["/real-estate/leases", "/real-estate/tenants"]];

/** Exactly one active row: the longest href that prefixes the path ("/" only matches itself). */
export function activeHref(path: string, hrefs: string[]): string | undefined {
  const alias = NAV_ALIASES.find(([f]) => path === f || path.startsWith(f + "/"));
  const pathname = alias ? alias[1] + path.slice(alias[0].length) : path;
  return hrefs.filter((h) => (h === "/" ? pathname === "/" : pathname === h || pathname.startsWith(h + "/"))).sort((a, b) => b.length - a.length)[0];
}
