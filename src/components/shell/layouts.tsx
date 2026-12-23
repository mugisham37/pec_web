"use client";

import { useQuery as useServerQuery } from "@tanstack/react-query";
import { IS_API } from "@/data/api/source";
import { useShellDb } from "@/data/api/ops-db";
import { formatDistanceStrict } from "date-fns";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useSession } from "@/components/auth/session";
import {
  ProfileNav,
  SettingsNav,
  type ProfilePerson,
  type SettingsNavEntry,
  type SettingsNavGroup,
} from "@/components/blocks/settings";
import { StockImage } from "@/components/ui/stock-image";
import { STOCK } from "@/data/media";
import {
  SidebarInset,
  SidebarProvider,
  useSidebar,
} from "@/components/ui/sidebar";
import { MotionConfig } from "motion/react";
import {
  BellIcon,
  CheckCheckIcon,
  HomeIcon,
  MenuIcon,
  PlusIcon,
} from "lucide-react";
import { ResponsiveSheet } from "@/components/blocks/overlays";
import { preferencesOf } from "@/data/api/profile";
import { peopleApi, profileApi } from "@/data/api";
import { now } from "@/data/clock";
import type { DB } from "@/data/db";
import { approvalsFor } from "@/data/selectors/operations";
import { entityName } from "@/data/selectors/names";
import { ROLE_LABELS, type User } from "@/domain/people";
import { can } from "@/domain/permissions";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import {
  activeHref,
  defaultWorkspace,
  navFor,
  WORKSPACE_HOME,
  WORKSPACE_LABELS,
  workspaceFromPath,
  workspacesFor,
  type NavItem,
  type NavSection,
  type Workspace,
} from "@/lib/nav";
import { departments } from "@/lib/tones";
import { cn } from "@/lib/utils";
import {
  AppSidebar,
  type CurrentUser,
  type WorkspaceOption,
} from "./app-sidebar";
import { CommandPalette } from "./command-palette";
import { useQuickActions } from "./quick-actions";
import { DevMenuItems } from "./dev-menu";
import {
  TopBar,
  type Crumb,
  type NewMenuItem,
  type Notification,
} from "./top-bar";
import { OPEN_PALETTE_EVENT, useBackOnlineToast } from "./route-states";
import { OfflineBanner } from "@/components/blocks/states";
import { useLiveBadges } from "@/hooks/use-live-badges";
import { useReceiptQueueSync } from "@/hooks/use-receipt-queue";

const WORKSPACE_COLOR: Record<Workspace, string> = {
  company: departments.admin.color,
  "real-estate": departments["real-estate"].color,
  events: departments.events.color,
  ecommerce: departments.ecommerce.color,
  finance: departments.finance.color,
};

const humanize = (seg: string) =>
  decodeURIComponent(seg)
    .replace(/-/g, " ")
    .replace(/^./, (c) => c.toUpperCase());

/** Breadcrumb: workspace › section › entity name (from data, not the slug) › tab. */
const SEG_LABELS: Record<string, string> = {
  paye: "PAYE & RSSB",
  wht: "WHT",
  vat: "VAT",
};
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
/** Human labels for known segments: tax kinds and "2026-11" periods ("Nov 2026"). */
function segLabel(seg: string): string | undefined {
  const m = /^(\d{4})-(\d{2})$/.exec(seg);
  if (m && +m[2] >= 1 && +m[2] <= 12) return `${MONTHS[+m[2] - 1]} ${m[1]}`;
  return SEG_LABELS[seg];
}

/** Settings and profile pages own their trail ("Settings / Company"), not the sidebar section. */
const AREA_ROOTS: Record<
  string,
  { label: string; segs: Record<string, string> }
> = {
  settings: {
    label: "Settings",
    segs: {
      company: "Company",
      departments: "Departments",
      taxes: "Taxes",
      numbering: "Numbering",
      users: "Users",
      roles: "Roles",
      "approval-rules": "Approval rules",
      import: "Import",
      history: "History",
    },
  },
  profile: {
    label: "My profile",
    segs: {
      security: "Profile & security",
      notifications: "Notifications",
      "out-of-office": "Out of office",
      display: "Display",
      activity: "My activity",
    },
  },
};

export function crumbsFor(
  pathname: string,
  workspace: Workspace,
  sections: NavSection[],
  db: DB,
): Crumb[] {
  const [root, ...tail] = pathname.split("/").filter(Boolean);
  const area = root ? AREA_ROOTS[root] : undefined;
  if (area) {
    let path = `/${root}`;
    return [
      { label: area.label, href: path },
      ...tail.map((seg) => {
        path += `/${seg}`;
        return {
          label:
            area.segs[seg] ??
            segLabel(seg) ??
            entityName(db, seg) ??
            humanize(seg),
          href: path,
        };
      }),
    ];
  }
  const href = activeHref(
    pathname,
    sections.flatMap((s) => s.items.map((i) => i.href)),
  );
  const item = sections.flatMap((s) => s.items).find((i) => i.href === href);
  const crumbs: Crumb[] = [
    { label: WORKSPACE_LABELS[workspace], href: WORKSPACE_HOME[workspace] },
  ];
  if (!item || !href) return crumbs;
  if (item.href !== WORKSPACE_HOME[workspace])
    crumbs.push({ label: item.label, href: item.href });
  const rest = pathname.slice(href.length).split("/").filter(Boolean);
  let path = href === "/" ? "" : href;
  for (const seg of rest) {
    path += `/${seg}`;
    crumbs.push({
      label: segLabel(seg) ?? entityName(db, seg) ?? humanize(seg),
      href: path,
    });
  }
  return crumbs;
}

const NEW_ITEMS: (NewMenuItem & { allowed: (u: User) => boolean })[] = [
  {
    label: "Invoice",
    href: "/finance/invoices/new",
    group: "Money in",
    allowed: (u) => can(u, "invoices", "create"),
  },
  {
    label: "Lease",
    href: "/real-estate/leases/new",
    group: "Money in",
    allowed: (u) => can(u, "real-estate", "create"),
  },
  {
    label: "Order",
    href: "/ecommerce/orders/new",
    group: "Money in",
    allowed: (u) => can(u, "ecommerce", "create"),
  },
  {
    label: "Requisition",
    href: "/requisitions/new",
    group: "Money out",
    allowed: (u) => can(u, "requisitions", "create"),
  },
  {
    label: "Event",
    href: "/events/new",
    group: "Operations",
    allowed: (u) => can(u, "events", "create"),
  },
];

const toCurrentUser = (u: User): CurrentUser => ({
  name: u.name,
  email: u.email,
  role: u.title || ROLE_LABELS[u.role],
});

/**
 * S63 phone tabs: My work · Approvals (badge) · New (sheet of what the role may create) ·
 * Notifications (badge) · More (opens the sidebar drawer). Roles without approvals get their
 * workspace's first page instead; New is dropped when the role can create nothing.
 */
function PhoneNav({
  user,
  sections,
  newItems,
  approvals,
  unread,
}: {
  user: User;
  sections: NavSection[];
  newItems: NewMenuItem[];
  approvals: number;
  unread: number;
}) {
  const { setOpenMobile } = useSidebar();
  const [newOpen, setNewOpen] = useState(false);
  const router = useRouter();
  const first = sections[0]?.items.find((i) => i.href !== "/" && i.icon);
  const items = (
    [
      { label: "My work", href: "/", icon: HomeIcon, match: ["/dashboard"] },
      can(user, "approvals", "view")
        ? {
            label: "Approvals",
            href: "/approvals",
            icon: CheckCheckIcon,
            badge: approvals,
          }
        : first
          ? { label: first.label, href: first.href, icon: first.icon! }
          : null,
      newItems.length
        ? { label: "New", icon: PlusIcon, onSelect: () => setNewOpen(true) }
        : null,
      {
        label: "Notifications",
        href: "/notifications",
        icon: BellIcon,
        badge: unread,
      },
      { label: "More", icon: MenuIcon, onSelect: () => setOpenMobile(true) },
    ] as (BottomNavItem | null)[]
  ).filter((i): i is BottomNavItem => !!i);
  const groups = [...new Set(newItems.map((i) => i.group ?? ""))];
  return (
    <>
      <MobileBottomNav items={items} />
      <ResponsiveSheet
        open={newOpen}
        onOpenChange={setNewOpen}
        title="Create new"
      >
        <div className="flex flex-col gap-4">
          {groups.map((g) => (
            <section key={g} className="flex flex-col gap-1">
              {g ? <h3 className="eyebrow text-ink-4">{g}</h3> : null}
              {newItems
                .filter((i) => (i.group ?? "") === g)
                .map((i) => (
                  <button
                    key={i.label}
                    type="button"
                    className="flex min-h-12 items-center gap-3 rounded-control px-3 text-left text-sm font-medium hover:bg-sunken active:bg-sunken"
                    onClick={() => {
                      setNewOpen(false);
                      if (i.href) router.push(i.href);
                      else i.onSelect?.();
                    }}
                  >
                    <PlusIcon className="size-4 text-ink-4" />
                    {i.label}
                  </button>
                ))}
            </section>
          ))}
        </div>
      </ResponsiveSheet>
    </>
  );
}

/** Applies Display preferences to <html>: density (table rows) and reduce motion (CSS). */
function useDisplayPrefs(db: DB, user: User | null) {
  const server = useServerQuery({ queryKey: ["my-preferences", user?.id], queryFn: () => profileApi.getMyPreferences(), enabled: IS_API && !!user });
  const display = IS_API ? server.data?.display : user ? preferencesOf(db, user).display : undefined;
  const density = display?.density;
  const reduce = display?.reduceMotion;
  useEffect(() => {
    const root = document.documentElement;
    if (density === "compact") root.dataset.density = "compact";
    else delete root.dataset.density;
    if (reduce) root.dataset.reduceMotion = "";
    else delete root.dataset.reduceMotion;
    // shortcut: language is stored only (English UI); wire it here when translations ship.
    return () => {
      delete root.dataset.density;
      delete root.dataset.reduceMotion;
    };
  }, [density, reduce]);
  return !!reduce;
}

/** Sidebar + top bar + Ctrl K around every signed-in page. Content max width 1440. User and nav come from the session. */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const db = useShellDb();
  const { user, status } = useSession();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const quickActions = useQuickActions();
  const reduceMotion = useDisplayPrefs(db, user);
  const queuedReceipts = useReceiptQueueSync();
  const [picked, setPicked] = useState<Workspace | null>(null);

  const allowed = useMemo(
    () => (user ? workspacesFor(user) : (["company"] as Workspace[])),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- roles feed permission checks
    [user, db.roles],
  );
  const wanted =
    workspaceFromPath(pathname) ??
    picked ??
    (user ? defaultWorkspace(user) : "company");
  const workspace = allowed.includes(wanted) ? wanted : allowed[0];

  const live = useLiveBadges(user?.id);
  const mine = useMemo(
    () =>
      user
        ? db.notifications
            .filter((n) => n.userId === user.id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        : [],
    [db.notifications, user],
  );
  const unread = live ? live.unread : mine.filter((n) => !n.readAt).length;
  const demoWaiting = useMemo(
    () => (user ? approvalsFor(db, user).length : 0),
    [db, user],
  );
  const waiting = live ? live.waiting : demoWaiting;
  const sections = useMemo(
    () =>
      user
        ? navFor(workspace, user, {
            approvals: waiting,
            notifications: unread,
          })
        : [],
    [workspace, user, waiting, unread],
  );
  const crumbs = useMemo(
    () => crumbsFor(pathname, workspace, sections, db),
    [pathname, workspace, sections, db],
  );
  const options: WorkspaceOption[] = allowed.map((w) => ({
    id: w,
    name: WORKSPACE_LABELS[w],
    color: WORKSPACE_COLOR[w],
  }));
  const notifications: Notification[] = (live ? live.items : mine.slice(0, 12)).map((n) => ({
    id: n.id,
    title: n.title,
    time: formatDistanceStrict(new Date(n.createdAt), now(), {
      addSuffix: true,
    }),
    unread: !n.readAt,
    href: n.href,
  }));

  const markAllRead = async () => {
    try {
      const ids = await peopleApi.markNotificationsRead();
      toastUndo(
        `${ids.length} notification${ids.length === 1 ? "" : "s"} marked as read`,
        () => peopleApi.markNotificationsUnread(ids),
      );
    } catch (e) {
      notify.error("Couldn't mark notifications as read.", {
        description: errorText(e),
        retry: markAllRead,
      });
    }
  };

  useEffect(() => {
    const open = (e: Event) => {
      setPaletteQuery(
        typeof (e as CustomEvent).detail === "string"
          ? (e as CustomEvent<string>).detail
          : "",
      );
      setPaletteOpen(true);
    };
    window.addEventListener(OPEN_PALETTE_EVENT, open);
    return () => window.removeEventListener(OPEN_PALETTE_EVENT, open);
  }, []);
  useBackOnlineToast();

  useEffect(() => {
    if (status !== "signed-out") return;
    // Deliberate sign-out goes to a clean /sign-in, not back to the page you left.
    const left = sessionStorage.getItem("pec:signed-out"); // cleared by startSession
    router.replace(
      left
        ? "/sign-in"
        : `/sign-in?next=${encodeURIComponent(pathname + window.location.search)}`,
    );
  }, [status, pathname, router]);

  // shortcut: client-side guard; pec_server brings a proxy.ts redirect before render.
  // Children still render (hidden) while the session loads so Next can validate the route;
  // SessionProvider remounts them per user, so nothing fetched signed-out survives.
  if (!user)
    return (
      <div aria-busy="true" className="min-h-dvh bg-canvas">
        {status === "loading" ? <div hidden>{children}</div> : null}
      </div>
    );
  const current = toCurrentUser(user);
  const devMenu = <DevMenuItems />;
  const newItems = NEW_ITEMS.filter((i) => i.allowed(user)).map((i) => ({
    label: i.label,
    href: i.href,
    group: i.group,
  }));

  return (
    <MotionConfig reducedMotion={reduceMotion ? "always" : "user"}>
      <SidebarProvider>
        <a
          href="#main"
          className="sr-only z-50 rounded-control bg-brand px-3 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
        >
          Skip to content
        </a>
        <AppSidebar
          sections={sections}
          workspaces={options}
          workspace={workspace}
          onWorkspaceChange={(id) => {
            const w = id as Workspace;
            setPicked(w);
            router.push(WORKSPACE_HOME[w]);
          }}
          user={current}
          menuExtra={devMenu}
        />
        <SidebarInset className="min-w-0 bg-canvas">
          <TopBar
            crumbs={crumbs}
            onSearch={() => setPaletteOpen(true)}
            newItems={newItems}
            notifications={notifications}
            onMarkAllRead={markAllRead}
            user={current}
            menuExtra={devMenu}
          />
          <OfflineBanner
            queued={queuedReceipts}
            className="sm:mx-auto sm:mt-3 sm:w-[calc(100%-2rem)] sm:max-w-[calc(1440px-4rem)] md:w-[calc(100%-4rem)]"
          />
          <main
            id="main"
            className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 max-md:pb-[calc(1.5rem+var(--bottom-nav))] md:px-8"
          >
            {children}
          </main>
        </SidebarInset>
        <PhoneNav
          user={user}
          sections={sections}
          newItems={newItems}
          approvals={waiting}
          unread={unread}
        />
        <CommandPalette
          open={paletteOpen}
          onOpenChange={(o) => {
            setPaletteOpen(o);
            if (!o) setPaletteQuery("");
          }}
          quickActions={quickActions}
          initialQuery={paletteQuery}
        />
      </SidebarProvider>
    </MotionConfig>
  );
}

/**
 * Sign-in family (S01–S04): plain stone canvas, a split card with the art panel on the left
 * (hidden on phones) and the form column on the right, legal links on a solid strip below.
 * `wide` drops the art for setup-style flows.
 */
export function AuthLayout({
  children,
  wide,
  art = STOCK.properties[1],
  caption = {
    title: "Real estate · Events · E-commerce",
    body: "One place to run the business.",
  },
}: {
  children: ReactNode;
  wide?: boolean;
  art?: string;
  caption?: { title: string; body: string };
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas [background-image:radial-gradient(var(--line)_1px,transparent_1px)] [background-size:20px_20px]">
      <main className="flex flex-1 items-center justify-center px-0 py-0 sm:px-6 sm:py-10">
        <div
          className={cn(
            "grid w-full overflow-hidden bg-surface max-sm:min-h-dvh sm:rounded-dialog sm:border sm:border-line sm:shadow-raised",
            wide
              ? "max-w-2xl"
              : "max-w-[960px] md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]",
          )}
        >
          {wide ? null : (
            <div className="relative hidden p-3 md:block">
              <div className="relative h-full min-h-[560px] overflow-hidden rounded-[18px]">
                <StockImage
                  src={art}
                  alt=""
                  ratio="fill"
                  priority
                  sizes="420px"
                  className="absolute inset-0"
                />
                <div
                  aria-hidden
                  className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/5 to-transparent"
                />
                <div className="absolute inset-x-4 bottom-4 rounded-[12px] bg-black/55 px-4 py-3 text-white backdrop-blur-md">
                  <div className="text-sm font-semibold">{caption.title}</div>
                  <div className="text-xs text-white/80">{caption.body}</div>
                </div>
              </div>
            </div>
          )}
          <div className="flex flex-col justify-center px-5 py-8 sm:px-10 sm:py-10">
            <div className="mx-auto w-full max-w-[400px]">{children}</div>
          </div>
        </div>
      </main>
      <footer className="border-t border-line bg-surface py-3 text-center text-xs text-ink-4">
        <nav
          aria-label="Legal"
          className="flex items-center justify-center gap-2"
        >
          <span>© 2026 PEC</span>
          <span aria-hidden>·</span>
          <a
            href="mailto:support@pec.rw?subject=Privacy"
            className="hover:text-ink hover:underline"
          >
            Privacy
          </a>
          <span aria-hidden>·</span>
          <a
            href="mailto:support@pec.rw?subject=Terms"
            className="hover:text-ink hover:underline"
          >
            Terms
          </a>
          <span aria-hidden>·</span>
          <a
            href="mailto:support@pec.rw?subject=Help%20signing%20in"
            className="hover:text-ink hover:underline"
          >
            Help
          </a>
        </nav>
      </footer>
    </div>
  );
}

/** Index column (grouped SettingsNav card at lg+, a Select below) + content. Shared by settings and profile. */
function IndexLayout({
  index,
  children,
}: {
  index: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-6 xl:grid-cols-[16.5rem_minmax(0,1fr)]">
      <div className="lg:sticky lg:top-20 lg:max-h-[calc(100dvh-6rem)] lg:self-start lg:overflow-y-auto">
        {index}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** My profile: identity + page list on the left (compact header + Select on phones), page on the right. */
export function ProfileLayout({
  person,
  items,
  children,
}: {
  person: ProfilePerson;
  items: SettingsNavEntry[];
  children: ReactNode;
}) {
  return (
    <IndexLayout index={<ProfileNav person={person} items={items} />}>
      {children}
    </IndexLayout>
  );
}

/**
 * Left settings menu (tabs on phones) + content column.
 * `groups` (S57): grouped index card at lg+, a Select on smaller screens; `items`/`top` keep the older looks.
 */
export function SettingsLayout({
  items = [],
  groups,
  children,
  top,
}: {
  items?: NavItem[];
  groups?: SettingsNavGroup[];
  children: ReactNode;
  /** Category strip above full-width content (wide editors like approval rules). */
  top?: boolean;
}) {
  const pathname = usePathname();
  if (groups)
    return (
      <IndexLayout index={<SettingsNav groups={groups} />}>
        {children}
      </IndexLayout>
    );
  const active = activeHref(
    pathname,
    items.map((i) => i.href),
  );
  if (top)
    return (
      <div className="flex flex-col gap-6">
        <nav
          aria-label="Settings"
          className="-mx-1 overflow-x-auto border-b border-line px-1"
        >
          <ul className="flex gap-1">
            {items.map((i) => {
              const on = i.href === active;
              const Icon = i.icon;
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "-mb-px flex items-center gap-2 border-b-2 border-transparent px-3 py-2.5 text-sm whitespace-nowrap text-ink-3 hover:text-ink",
                      on && "border-brand font-medium text-brand-ink",
                    )}
                  >
                    {Icon ? <Icon className="size-4" /> : null}
                    {i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    );
  return (
    <div className="flex flex-col gap-6 lg:flex-row">
      <nav aria-label="Settings" className="lg:w-56 lg:shrink-0">
        <ul className="flex gap-1 overflow-x-auto lg:sticky lg:top-24 lg:flex-col">
          {items.map((i) => {
            const on = i.href === active;
            const Icon = i.icon;
            return (
              <li key={i.href}>
                <Link
                  href={i.href}
                  aria-current={on ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-2.5 rounded-control px-3 py-2 text-sm whitespace-nowrap text-ink-3 hover:bg-surface",
                    on &&
                      "bg-brand-tint font-medium text-brand-ink hover:bg-brand-tint",
                  )}
                >
                  {Icon ? <Icon className="size-4" /> : null}
                  {i.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="min-w-0 flex-1 lg:max-w-3xl">{children}</div>
    </div>
  );
}

/** Bare white page for print/PDF views (invoice, receipt, statement). Toolbar hidden on print. */
export function PrintLayout({
  toolbar,
  children,
}: {
  toolbar?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-canvas print:bg-white">
      {toolbar ? (
        <div className="sticky top-0 z-10 flex justify-end gap-2 border-b border-line bg-surface px-4 py-3 print:hidden">
          {toolbar}
        </div>
      ) : null}
      <div className="px-4 py-8 print:p-0">{children}</div>
    </div>
  );
}

export type BottomNavItem = {
  label: string;
  icon: NonNullable<NavItem["icon"]>;
  /** Link tab; omit for action tabs (New, More). */
  href?: string;
  onSelect?: () => void;
  badge?: number;
  /** Extra paths that light this tab ("/approvals" also for "/requisitions/…/approve"). */
  match?: string[];
};

/**
 * Phone-only bottom tab bar (S63): fixed, safe-area aware, below md. Sets `data-bottom-nav` so
 * `--bottom-nav` lifts fixed bars, sticky footers and toasts above it (globals.css). Exactly one
 * link tab is active (longest matching href); action tabs never are.
 */
export function MobileBottomNav({ items }: { items: BottomNavItem[] }) {
  const pathname = usePathname();
  const links = items.flatMap((i) =>
    i.href ? [i.href, ...(i.match ?? [])] : [],
  );
  const hit = activeHref(pathname, links);
  const active = items.find(
    (i) => i.href && (i.href === hit || i.match?.includes(hit ?? "")),
  );
  return (
    <nav
      aria-label="Main"
      data-bottom-nav
      className="fixed inset-x-0 bottom-0 z-40 grid border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden md:hidden"
      style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
    >
      {items.map((i) => {
        const on = i === active;
        const body = (
          <>
            <span className="relative">
              <i.icon className="size-[22px]" strokeWidth={on ? 2.25 : 1.75} />
              {i.badge ? (
                <span className="absolute -top-1.5 left-3.5 min-w-[18px] rounded-full bg-danger px-1 text-center text-[10px] leading-[18px] font-semibold text-white tabular-nums ring-2 ring-surface">
                  {i.badge > 99 ? "99+" : i.badge}
                  <span className="sr-only"> waiting</span>
                </span>
              ) : null}
            </span>
            <span className="max-w-full truncate px-1">{i.label}</span>
          </>
        );
        const cls = cn(
          "flex h-16 min-w-0 flex-col items-center justify-center gap-1 text-[11px] outline-none select-none [-webkit-tap-highlight-color:transparent] focus-visible:bg-sunken active:bg-sunken",
          on ? "font-semibold text-brand-ink" : "text-ink-4",
        );
        return i.href ? (
          <Link
            key={i.label}
            href={i.href}
            aria-current={on ? "page" : undefined}
            className={cls}
          >
            {body}
          </Link>
        ) : (
          <button
            key={i.label}
            type="button"
            onClick={i.onSelect}
            className={cls}
          >
            {body}
          </button>
        );
      })}
    </nav>
  );
}

/** Full-screen signed-in page without sidebar or top bar (door check-in). Same client-side guard as AppShell. */
export function FullscreenShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, status } = useSession();
  useEffect(() => {
    if (status === "signed-out")
      router.replace(
        `/sign-in?next=${encodeURIComponent(pathname + window.location.search)}`,
      );
  }, [status, pathname, router]);
  if (!user)
    return (
      <div aria-busy="true" className="min-h-dvh bg-canvas">
        {status === "loading" ? <div hidden>{children}</div> : null}
      </div>
    );
  return <div className="min-h-dvh bg-canvas">{children}</div>;
}
