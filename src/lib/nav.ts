/** Sidebar per workspace + shared groups, filtered by permissions. Icons are components: compute client-side. */
import type { LucideIcon } from "lucide-react";
import {
  ArrowLeftRightIcon, CalendarIcon, LifeBuoyIcon, UserCogIcon, BarChart3Icon, BellIcon, BoxesIcon, Building2Icon,
  ClockIcon, CalendarDaysIcon, CheckCheckIcon, ClipboardListIcon,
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
type Group = { title: string; items: Def[] };
const WORKSPACE_NAV: Record<Workspace, Group | Group[]> = {
  company: {
    title: "Company",
    items: [
      { label: "My work", href: "/", icon: HomeIcon },
      { label: "Dashboard", href: "/dashboard", icon: GaugeIcon, guard: (u) => u.role === "ceo" || u.role === "finance-manager" || u.role === "auditor" },
    ],
  },
  // Ordered by life cycle (plan §10.1). Old page URLs are unchanged.
  "real-estate": (
    [
      ["Real estate", [["Overview", "", LayoutGridIcon]]],
      ["Market", [["Listings", "listings", Building2Icon], ["Leads", "leads", UsersIcon], ["Viewings", "viewings", CalendarDaysIcon], ["Viewing hours", "availability", ClockIcon], ["Applications", "applications", ClipboardListIcon]]],
      ["Lease", [["Tenants and leases", "tenants", UsersIcon], ["Condition reports", "condition-reports", FileTextIcon], ["Move-outs", "move-outs", Undo2Icon], ["Deposit settlements", "settlements", HandCoinsIcon], ["Notices", "notices", BellIcon], ["Sub-lets", "sublets", UserRoundIcon]]],
      ["Bill", [["Payments", "rent", CoinsIcon], ["Service charges", "charge-pools", ReceiptIcon], ["Meters", "meters", GaugeIcon], ["Readings", "readings", ScanLineIcon], ["Prepaid tokens", "tokens", KeyRoundIcon], ["USD rates", "fx-rates", ArrowLeftRightIcon], ["Payment plans", "payment-plans", PiggyBankIcon], ["Collections", "collections", ScaleIcon]]],
      ["Maintain", [["Work orders", "maintenance", WrenchIcon], ["Quotes", "quotes", FileSignatureIcon], ["Contractor jobs", "work-orders", CheckCheckIcon], ["Inspections", "inspections", ShieldCheckIcon], ["Preventive", "preventive", HistoryIcon], ["Contractors", "contractors", UsersIcon], ["Assets", "assets", BoxesIcon]]],
      ["Owners", [["Landlords", "landlords", KeyRoundIcon], ["Agreements", "agreements", FileSignatureIcon], ["Owner approvals", "approvals", CheckCheckIcon], ["Expenses", "expenses", ReceiptIcon], ["Commissions", "commissions", HandCoinsIcon]]],
      ["Sell", [["Sales pipeline", "sales", BarChart3Icon], ["Offers", "offers", HandCoinsIcon], ["Due diligence", "checklist", ClipboardListIcon], ["Co-agents", "co-agents", UsersIcon], ["Instalments", "instalments", CoinsIcon], ["Developments", "projects", LandmarkIcon], ["Development units", "project-units", LayoutGridIcon], ["Reservations", "reservations", LockIcon]]],
      ["Properties", [["Properties", "properties", Building2Icon], ["Compliance", "compliance", ShieldCheckIcon]]],
      ["Associations", [["Associations", "associations", LandmarkIcon], ["Unit owners", "members", UsersIcon], ["Budgets", "association-budgets", ClipboardListIcon], ["Contributions", "contributions", CoinsIcon], ["Fund spending", "fund-expenses", HandCoinsIcon]]],
    ] as [string, [string, string, LucideIcon][]][]
  ).map(([title, items]) => ({ title, items: items.map(([label, path, icon]) => ({ label, href: path ? `/real-estate/${path}` : "/real-estate", icon, guard: view("real-estate") })) })),
  events: (
    [
      ["Events", [["Overview", "", LayoutGridIcon, "view"]]],
      ["Plan", [["All events", "list", CalendarDaysIcon, "view"], ["Venues and layouts", "venues", LandmarkIcon, "edit"], ["Artists", "manage/artist", UsersIcon, "edit"], ["Partners and sponsors", "manage/partner", HandCoinsIcon, "edit"]]],
      ["Sell", [["Ticket sales", "manage/sales", CoinsIcon, "edit"], ["Agents", "manage/agent", KeyRoundIcon, "edit"], ["Box office", "sell", TicketIcon, "sell"]]],
      ["Run", [["Guests and passes", "manage/guest", ShieldCheckIcon, "edit"], ["Roster and logistics", "manage/shift", ClipboardListIcon, "edit"], ["Run-of-show", "manage/cue", HistoryIcon, "edit"], ["Check-in", "check-in", ScanLineIcon, "check-in"], ["Incidents", "manage/incident", BellIcon, "edit"]]],
      ["Close", [["Settlements", "manage/settlement", ScaleIcon, "edit"], ["Event dashboard", "manage/dashboard", BarChart3Icon, "edit"]]],
    ] as [string, [string, string, LucideIcon, Action][]][]
  ).map(([title, items]) => ({ title, items: items.map(([label, path, icon, action]) => ({ label, href: path ? `/events/${path}` : "/events", icon, guard: { module: "events" as const, action } })) })),
  // Catalogue, Sell, Fulfil, Stock, Buy (plan §10.1). Old page URLs are unchanged.
  ecommerce: (
    [
      ["E-commerce", [["Overview", "/ecommerce", LayoutGridIcon]]],
      ["Catalogue", [["Products", "/ecommerce/products", PackageIcon], ["Catalogue details", "/ecommerce/m/catalogue", PackageIcon], ["Categories", "/ecommerce/m/categories", FolderIcon], ["Price lists", "/ecommerce/m/price-lists", CoinsIcon], ["Promotions", "/ecommerce/m/promotions", TicketIcon], ["Reviews", "/ecommerce/m/reviews", FileTextIcon], ["Sales channels", "/ecommerce/m/channels", WorkflowIcon]]],
      ["Sell", [["Orders", "/ecommerce/orders", ShoppingCartIcon], ["Till", "/field/till", ScanLineIcon], ["Till sales", "/ecommerce/m/till-sales", ReceiptIcon], ["Shifts", "/ecommerce/m/till-shifts", LockIcon], ["Till discounts", "/ecommerce/m/till-discounts", CheckCheckIcon], ["Customers", "/ecommerce/customers", UsersIcon], ["Business customers", "/ecommerce/m/business-accounts", Building2Icon], ["Sales quotes", "/ecommerce/m/quotes", FileSignatureIcon], ["Gift cards", "/ecommerce/m/gift-cards", HandCoinsIcon]]],
      ["Fulfil", [["Pick and ship", "/ecommerce/m/fulfilment", TruckIcon], ["Delivery zones", "/ecommerce/m/zones", TruckIcon], ["Rider cash", "/ecommerce/m/cod-cash", HandCoinsIcon], ["Returns", "/ecommerce/returns", Undo2Icon], ["Claims", "/ecommerce/m/claims", WrenchIcon]]],
      ["Stock", [["Inventory", "/ecommerce/inventory", BoxesIcon], ["Transfers", "/ecommerce/m/transfers", ArrowLeftRightIcon], ["Stock counts", "/ecommerce/m/counts", ClipboardListIcon], ["Batches", "/ecommerce/m/batches", BoxesIcon], ["Serial numbers", "/ecommerce/m/serials", ScanLineIcon], ["Reorder", "/ecommerce/m/reorder", BellIcon], ["Ageing", "/ecommerce/m/ageing", HistoryIcon]]],
      ["Buy", [["Purchases", "/ecommerce/purchases", TruckIcon], ["Quote requests", "/ecommerce/m/rfqs", FileTextIcon], ["Three-way match", "/ecommerce/m/supplier-invoices", ScaleIcon], ["Landed cost", "/ecommerce/m/landed-costs", CoinsIcon], ["Supplier returns", "/ecommerce/m/supplier-returns", Undo2Icon], ["Suppliers", "/ecommerce/suppliers", Building2Icon], ["Supplier performance", "/ecommerce/m/supplier-performance", BarChart3Icon], ["Shop settings", "/ecommerce/m/settings", WrenchIcon]]],
    ] as [string, [string, string, LucideIcon][]][]
  ).map(([title, items]) => ({ title, items: items.map(([label, href, icon]) => ({ label, href, icon, guard: view("ecommerce") })) })),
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
      { label: "People", href: "/people", icon: UsersIcon, guard: view("parties") },
      { label: "Finance", href: "/finance", icon: LandmarkIcon, guard: view("transactions") },
      { label: "Requisitions", href: "/requisitions", icon: ClipboardListIcon, guard: view("requisitions") },
      { label: "Approvals", href: "/approvals", icon: CheckCheckIcon, guard: view("approvals"), badgeKey: "approvals" },
      { label: "Support", href: "/support", icon: LifeBuoyIcon, guard: view("parties") },
      { label: "Calendar", href: "/calendar", icon: CalendarIcon },
      { label: "HR & leave", href: "/hr", icon: UserCogIcon },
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
      { label: "Reports", href: "/reports", icon: BarChart3Icon, guard: view("reports") },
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
  return WORKSPACES.filter((w) => w === "company" || [WORKSPACE_NAV[w]].flat().some((g) => build(user, g.items, {}).length > 0));
}

/** Sidebar for a workspace: its own group first, then the shared groups the user may see. */
export function navFor(workspace: Workspace, user: User, badges: Badges = {}): NavSection[] {
  const own = [WORKSPACE_NAV[workspace]].flat().map((g) => ({ title: g.title, items: build(user, g.items, badges) }));
  const mine = own.flatMap((g) => g.items);
  // A page the workspace already lists isn't repeated below.
  return [...own, ...SHARED.map((s) => ({ title: s.title, items: build(user, s.items, badges).filter((i) => !mine.some((m) => m.href === i.href)) }))].filter((s) => s.items.length > 0);
}

/** Every page the user can reach, de-duplicated (command palette). */
export function allNavFor(user: User): NavSection[] {
  const seen = new Set<string>();
  return [...workspacesFor(user).flatMap((w) => [WORKSPACE_NAV[w]].flat()), ...SHARED]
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
