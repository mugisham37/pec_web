"use client";

/**
 * S65 global search body, shared by the Ctrl K palette (desktop) and `/search` (phone + "Show all").
 * Ranking and permissions come from `selectors/search` via `useGlobalSearch`; this file only maps
 * SearchDocs to kit rows/previews and handles keys (↑↓ move, ↵ open, Ctrl ↵ new tab, Tab actions,
 * Ctrl ⇧ Y first entity action, ←/→ or Ctrl 1–5 scope, Esc clears then closes).
 */

import {
  BuildingIcon,
  CalendarIcon,
  ClockIcon,
  FileTextIcon,
  InboxIcon,
  LayoutGridIcon,
  PackageIcon,
  PlusIcon,
  ReceiptIcon,
  SearchIcon,
  ShoppingBagIcon,
  StoreIcon,
  UserIcon,
  WalletIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import {
  KeyHintBar,
  ScopeTabs,
  SearchPreview,
  SearchResultRow,
  type SearchHit as KitHit,
  type SearchPreviewData,
} from "@/components/blocks/search";
import { Kbd } from "@/components/ui/kbd";
import { can } from "@/domain/permissions";
import type { User } from "@/domain";
import type { DB } from "@/data/schema";
import { IS_API } from "@/data/api/source";
import { useLiveBadges } from "@/hooks/use-live-badges";
import { approvalsFor } from "@/data/selectors/operations";
import {
  type SearchHit as Doc,
  type SearchKind,
  type SearchScope,
} from "@/data/selectors/search";
import { useGlobalSearch, type QuickAction } from "@/hooks/use-global-search";
import { useRecentSearches } from "@/hooks/use-recent-searches";
import { formatDate } from "@/lib/format";
import type { StatusTone } from "@/lib/tones";
import { cn } from "@/lib/utils";

export type { QuickAction };

export const SCOPES: { value: SearchScope; label: string }[] = [
  { value: "all", label: "All" },
  { value: "money", label: "Money" },
  { value: "records", label: "Records" },
  { value: "people", label: "People" },
  { value: "actions", label: "Actions" },
];
export const isScope = (s: string): s is SearchScope =>
  SCOPES.some((x) => x.value === s);

const GROUPS: { kind: SearchKind; label: string }[] = [
  { kind: "requisition", label: "Requests" },
  { kind: "bill", label: "Bills" },
  { kind: "invoice", label: "Invoices" },
  { kind: "supplier", label: "Suppliers" },
  { kind: "document", label: "Documents" },
  { kind: "contract", label: "Contracts" },
  { kind: "event", label: "Events" },
  { kind: "property", label: "Properties" },
  { kind: "order", label: "Orders" },
  { kind: "product", label: "Products" },
  { kind: "person", label: "People" },
  { kind: "tenant", label: "Tenants" },
  { kind: "page", label: "Pages" },
  { kind: "action", label: "Actions" },
];

const ICON: Record<SearchKind, ReactNode> = {
  requisition: <WalletIcon />,
  bill: <ReceiptIcon />,
  invoice: <FileTextIcon />,
  supplier: <StoreIcon />,
  document: <FileTextIcon />,
  contract: <FileTextIcon />,
  event: <CalendarIcon />,
  property: <BuildingIcon />,
  order: <ShoppingBagIcon />,
  product: <PackageIcon />,
  person: <UserIcon />,
  tenant: <UserIcon />,
  page: <LayoutGridIcon />,
  action: <ZapIcon />,
};

const DONE = [
  "paid",
  "closed",
  "accepted",
  "approved",
  "active",
  "delivered",
  "completed",
];
const BAD = [
  "rejected",
  "void",
  "cancelled",
  "refunded",
  "expired",
  "terminated",
];
const WAIT = [
  "submitted",
  "pending",
  "pending-approval",
  "issued",
  "draft",
  "overdue",
];
export function statusOf(
  s?: string,
): { label: string; tone: StatusTone } | undefined {
  if (!s) return undefined;
  const tone: StatusTone = DONE.includes(s)
    ? "success"
    : BAD.includes(s)
      ? "danger"
      : WAIT.includes(s)
        ? "warning"
        : "neutral";
  const label = s.replace(/-/g, " ");
  return { label: label[0]!.toUpperCase() + label.slice(1), tone };
}

const kitKind = (k: SearchKind): KitHit["kind"] =>
  k === "requisition"
    ? "request"
    : k === "supplier" ||
        k === "bill" ||
        k === "document" ||
        k === "event" ||
        k === "person" ||
        k === "page" ||
        k === "action"
      ? k
      : k === "invoice"
        ? "bill"
        : k === "tenant"
          ? "person"
          : k === "contract"
            ? "document"
            : "page";

const TAG: Partial<Record<SearchKind, string>> = {
  supplier: "supplier",
  tenant: "tenant",
  person: "person",
  property: "property",
  product: "product",
  order: "order",
  page: "page",
};

export function toKitHit(d: Doc, shortcut?: string[]): KitHit {
  return {
    id: d.id,
    kind: kitKind(d.kind),
    title: d.title,
    refCode: d.ref,
    amount: d.amount,
    meta: d.subtitle,
    tag: TAG[d.kind],
    status:
      d.kind === "page" || d.kind === "action" ? undefined : statusOf(d.status),
    icon: ICON[d.kind],
    href: d.href,
    shortcut,
  };
}

const kb = (n: number) =>
  n >= 1_000_000
    ? `${(n / 1_000_000).toFixed(1)} MB`
    : `${Math.max(1, Math.round(n / 1024))} KB`;

/** One preview per kind, read from the live store. */
export function previewFor(d: Doc, db: DB): SearchPreviewData {
  switch (d.kind) {
    case "supplier": {
      const s = db.suppliers.find((x) => x.id === d.id);
      const bills = db.bills.filter((b) => b.supplierName === d.title);
      const open = bills.filter(
        (b) => b.status !== "paid" && b.status !== "void",
      );
      const last = bills
        .map((b) => b.paidAt)
        .filter((x): x is string => !!x)
        .sort()
        .at(-1);
      return {
        kind: "supplier",
        name: d.title,
        subtitle: `Supplier · ${bills.length} bill${bills.length === 1 ? "" : "s"}`,
        tin: s?.tin.replace(/(\d{3})(?=\d)/g, "$1 "),
        tinVerified: !!s?.tin && /^\d{9}$/.test(s.tin),
        openBills: {
          count: open.length,
          amount: open.reduce((t, b) => t + b.net + b.vat - b.withholding, 0),
        },
        lastPaid: last ? formatDate(last) : undefined,
      };
    }
    case "person":
    case "tenant": {
      const u = db.users.find((x) => x.id === d.id);
      const t = db.tenants.find((x) => x.id === d.id);
      return {
        kind: "person",
        name: d.title,
        role: d.kind === "tenant" ? "Tenant" : (u?.title ?? "Staff"),
        department: u?.department ?? undefined,
        email: u?.email ?? t?.contact.email,
        phone: u?.phone ?? t?.contact.phone,
      };
    }
    case "requisition":
    case "bill":
    case "invoice": {
      const r = db.requisitions.find((x) => x.id === d.id);
      const b = db.bills.find((x) => x.id === d.id);
      const owner = r
        ? db.users.find((u) => u.id === r.requesterId)?.name
        : undefined;
      return {
        kind: d.kind === "requisition" ? "request" : "bill",
        title: d.title,
        refCode: d.ref ?? "",
        amount: d.amount ?? 0,
        status: statusOf(d.status) ?? { label: "Open", tone: "neutral" },
        party: r?.payee.name ?? b?.supplierName,
        owner,
        due: b?.dueDate ? formatDate(b.dueDate) : undefined,
      };
    }
    case "document": {
      const doc = db.documents.find((x) => x.id === d.id);
      return {
        kind: "document",
        name: d.title,
        size: doc
          ? `${doc.mime.split("/")[1]?.split(".").at(-1)?.toUpperCase()} · ${kb(doc.sizeBytes)}`
          : undefined,
        attachedTo: doc?.link ? `${doc.link.type} ${doc.link.id}` : undefined,
      };
    }
    case "event": {
      const e = db.events.find((x) => x.id === d.id);
      const sold = db.tickets?.filter((t) => t.eventId === d.id).length;
      return {
        kind: "event",
        name: d.title,
        refCode: d.ref ?? "",
        date: d.date ? formatDate(d.date) : "",
        venue: e?.venue,
        ticketsSold: sold,
        status: d.open
          ? { label: "Upcoming", tone: "info" }
          : { label: "Past", tone: "neutral" },
      };
    }
    case "contract":
      return {
        kind: "document",
        name: d.title,
        refCode: d.ref,
        status: statusOf(d.status),
      };
    default:
      return {
        kind: d.kind === "action" ? "action" : "page",
        title: d.title,
        description: d.subtitle,
      };
  }
}

/** Contextual actions per record, hidden when not allowed. First one gets Ctrl ⇧ Y. */
export function entityActions(d: Doc, user: User): QuickAction[] {
  const out: QuickAction[] = [];
  if (d.kind === "supplier" && can(user, "requisitions", "create"))
    out.push({
      label: `New requisition for ${d.title}`,
      href: "/requisitions/new",
    });
  if (
    d.kind === "requisition" &&
    d.status === "paid" &&
    (d.ownerId === user.id || can(user, "requisitions", "edit"))
  )
    out.push({ label: "Add receipts", href: `${d.href}/receipts` });
  if (
    d.kind === "requisition" &&
    can(user, "approvals", "edit") &&
    ["submitted", "pending"].includes(d.status ?? "")
  )
    out.push({
      label: "Review approval",
      href: `/approvals/requisition/${d.ref}`,
    });
  if (d.kind === "event" && can(user, "events", "edit"))
    out.push({ label: "Check in guests", href: `${d.href}/check-in` });
  if (d.kind === "tenant" && can(user, "real-estate", "edit"))
    out.push({ label: "Record rent payment", href: "/real-estate/rent" });
  return out;
}

const HINTS = [
  { keys: ["↑", "↓"], label: "Move" },
  { keys: ["↵"], label: "Open" },
  { keys: ["Tab"], label: "Actions" },
  { keys: ["Ctrl", "K"], label: "Close" },
];
const PALETTE_CAP = 3;

/**
 * Search body. `variant="palette"` caps groups at 3 and shows the preview pane from lg;
 * `variant="page"` lists everything. `onOpen(href, newTab)` navigates (and closes the palette).
 */
export function GlobalSearch({
  variant,
  query,
  onQueryChange,
  scope,
  onScopeChange,
  onOpen,
  onShowAll,
  quickActions = [],
  autoFocus = true,
}: {
  variant: "palette" | "page";
  query: string;
  onQueryChange: (q: string) => void;
  scope: SearchScope;
  onScopeChange: (s: SearchScope) => void;
  onOpen: (href: string, newTab?: boolean) => void;
  onShowAll?: () => void;
  quickActions?: QuickAction[];
  autoFocus?: boolean;
}) {
  const { result, user, db } = useGlobalSearch(query, scope, quickActions);
  const live = useLiveBadges(user?.id);
  const { recent, remember, clear } = useRecentSearches(user?.id);
  const inputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<string>();
  const palette = variant === "palette";
  const q = query.trim();

  // Groups: TOP RESULT, then per kind (capped in the palette), then entity actions of the top hit.
  const { groups, flat, total } = useMemo(() => {
    const hits = result.hits;
    const top = result.top;
    const g: { label: string; docs: Doc[] }[] = [];
    if (top) g.push({ label: "Top result", docs: [top] });
    // Groups follow their best hit (hits are ranked), so a strong bill group beats weak requests.
    const rest = hits.filter((h) => h.id !== top?.id);
    for (const kind of new Set(rest.map((h) => h.kind))) {
      const label = GROUPS.find((x) => x.kind === kind)?.label ?? kind;
      const docs = rest.filter((h) => h.kind === kind);
      g.push({ label, docs: palette ? docs.slice(0, PALETTE_CAP) : docs });
    }
    return { groups: g, flat: g.flatMap((x) => x.docs), total: hits.length };
  }, [result, palette]);

  const active = flat.find((h) => h.id === activeId) ?? flat[0];
  const actions = active && user ? entityActions(active, user) : [];
  const ctxActions = result.top && user ? entityActions(result.top, user) : [];

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const open = (d: { href: string }, newTab = false) => {
    remember(query);
    onOpen(d.href, newTab);
  };

  const move = (dir: 1 | -1) => {
    if (!flat.length) return;
    const i = flat.findIndex((h) => h.id === active?.id);
    const next = flat[(i + dir + flat.length) % flat.length]!;
    setActiveId(next.id);
    document
      .getElementById(`gs-${next.id}`)
      ?.scrollIntoView({ block: "nearest" });
  };

  const enabledScopes = SCOPES.filter(
    (s) => s.value === "all" || result.counts[s.value] > 0 || s.value === scope,
  );
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      move(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter" && active) {
      e.preventDefault();
      open(active, e.ctrlKey || e.metaKey);
    } else if (
      e.key === "Tab" &&
      !e.shiftKey &&
      palette &&
      actions.length + (active ? 1 : 0) > 0
    ) {
      const btn = previewRef.current?.querySelector("button");
      if (btn) {
        e.preventDefault();
        btn.focus();
      }
    } else if (e.key === "Escape" && query) {
      e.preventDefault();
      e.stopPropagation();
      onQueryChange("");
    } else if (
      e.key.toLowerCase() === "y" &&
      e.shiftKey &&
      (e.ctrlKey || e.metaKey) &&
      actions[0]
    ) {
      e.preventDefault();
      open(actions[0]);
    } else if (q && (e.ctrlKey || e.metaKey) && /^[1-5]$/.test(e.key)) {
      e.preventDefault();
      const s = SCOPES[Number(e.key) - 1]!;
      if (enabledScopes.includes(s)) onScopeChange(s.value);
    } else if (
      q &&
      e.altKey &&
      (e.key === "ArrowRight" || e.key === "ArrowLeft")
    ) {
      e.preventDefault();
      const i = enabledScopes.findIndex((s) => s.value === scope);
      const n =
        enabledScopes[
          (i + (e.key === "ArrowRight" ? 1 : -1) + enabledScopes.length) %
            enabledScopes.length
        ]!;
      onScopeChange(n.value);
    }
  };

  const showPreview = palette && !!q && !!active;
  const listId = "gs-list";

  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col",
        !palette && "rounded-card border border-line bg-surface",
      )}
    >
      {/* Input row */}
      <div className="flex items-center gap-3 border-b border-line px-4">
        <SearchIcon aria-hidden className="size-5 shrink-0 text-ink-4" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            onQueryChange(e.target.value);
            setActiveId(undefined);
          }}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-expanded={!!q}
          aria-controls={listId}
          aria-activedescendant={active ? `gs-${active.id}` : undefined}
          aria-label="Search"
          placeholder="Search records, people, actions…"
          enterKeyHint="search"
          className="h-14 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-4 md:text-lg"
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              onQueryChange("");
              inputRef.current?.focus();
            }}
            className="grid size-11 place-items-center rounded-control text-ink-4 hover:bg-subtle md:size-8"
            aria-label="Clear search"
          >
            <XIcon className="size-4" />
          </button>
        ) : null}
        {palette ? (
          <Kbd className="max-md:hidden" aria-hidden>
            Esc
          </Kbd>
        ) : null}
      </div>

      {q ? (
        <ScopeTabs
          scopes={SCOPES.map((s) => ({ ...s, count: result.counts[s.value] }))}
          value={scope}
          onChange={onScopeChange}
          className="border-b border-line px-3 py-1.5"
        />
      ) : null}

      <p aria-live="polite" className="sr-only">
        {q
          ? `${result.counts[scope]} ${result.counts[scope] === 1 ? "result" : "results"}`
          : ""}
      </p>

      <div
        className={cn(
          "flex min-h-0 flex-1",
          palette && "lg:h-[30rem] max-h-[min(30rem,70dvh)]",
        )}
      >
        <div
          id={listId}
          role="listbox"
          aria-label="Search results"
          className={cn(
            "min-h-0 flex-1 overflow-y-auto py-1",
            showPreview && "lg:border-r lg:border-line",
          )}
        >
          {!q ? (
            <EmptyQuery
              recent={recent}
              onRecent={(r) => onQueryChange(r)}
              onClearRecent={clear}
              waiting={live ? live.waiting : user ? approvalsFor(db, user).length : 0}
              quickActions={quickActions}
              onOpen={(href) => onOpen(href)}
            />
          ) : flat.length === 0 ? (
            <NoResults
              query={q}
              scope={scope}
              onAll={() => onScopeChange("all")}
            />
          ) : (
            <>
              {groups.map((g) => (
                <div
                  key={g.label}
                  role="group"
                  aria-labelledby={`gs-g-${g.label}`}
                >
                  <div
                    id={`gs-g-${g.label}`}
                    role="presentation"
                    className="px-4 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-ink-4 uppercase"
                  >
                    {g.label}
                  </div>
                  {g.docs.map((d) => (
                    <SearchResultRow
                      key={d.id}
                      id={`gs-${d.id}`}
                      hit={toKitHit(d)}
                      query={q}
                      active={d.id === active?.id}
                      onSelect={() => open(d)}
                      onHover={() => setActiveId(d.id)}
                    />
                  ))}
                </div>
              ))}
              {ctxActions.length && scope !== "people" ? (
                <div role="group" aria-label="Actions for top result">
                  <div
                    role="presentation"
                    className="px-4 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-ink-4 uppercase"
                  >
                    Actions
                  </div>
                  {ctxActions.map((a, i) => (
                    <SearchResultRow
                      key={a.label}
                      id={`gs-ctx-${i}`}
                      hit={{
                        id: `ctx-${i}`,
                        kind: "action",
                        title: a.label,
                        icon: <PlusIcon />,
                        shortcut:
                          i === 0 && active?.id === result.top?.id
                            ? ["Ctrl", "⇧", "Y"]
                            : undefined,
                      }}
                      query=""
                      onSelect={() => open(a)}
                    />
                  ))}
                </div>
              ) : null}
            </>
          )}
        </div>
        {showPreview ? (
          <div
            ref={previewRef}
            className="hidden w-[38%] shrink-0 overflow-y-auto lg:block"
          >
            <SearchPreview
              // Server ids aren't in the demo store: show the plain preview.
              data={IS_API && active.kind !== "action" ? { kind: "page", title: active.title, description: active.subtitle } : previewFor(active, db)}
              actions={[
                { label: "Open", primary: true, onClick: () => open(active) },
                ...actions.map((a) => ({
                  label: a.label,
                  onClick: () => open(a),
                })),
              ]}
            />
          </div>
        ) : null}
      </div>

      {palette && q && onShowAll && total > flat.length ? (
        <button
          type="button"
          onClick={() => {
            remember(query);
            onShowAll();
          }}
          className="flex min-h-11 items-center justify-between border-t border-line px-4 text-sm font-medium text-brand-ink hover:bg-subtle"
        >
          Show all {total} results
          <span aria-hidden>→</span>
        </button>
      ) : null}
      <KeyHintBar
        hints={HINTS}
        note="Only shows what you're allowed to see"
        className={cn(!palette && "rounded-b-card")}
      />
    </div>
  );
}

function SectionLabel({
  children,
  action,
}: {
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-4 pt-3 pb-1">
      <span className="text-[11px] font-semibold tracking-wide text-ink-4 uppercase">
        {children}
      </span>
      {action}
    </div>
  );
}

const rowCls =
  "flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left text-sm text-ink-2 hover:bg-subtle focus-visible:bg-brand-tint focus-visible:outline-none md:min-h-10 [&_svg]:size-4 [&_svg]:text-ink-4";

function EmptyQuery({
  recent,
  onRecent,
  onClearRecent,
  waiting,
  quickActions,
  onOpen,
}: {
  recent: string[];
  onRecent: (q: string) => void;
  onClearRecent: () => void;
  waiting: number;
  quickActions: QuickAction[];
  onOpen: (href: string) => void;
}) {
  return (
    <div className="pb-2">
      {recent.length ? (
        <>
          <SectionLabel
            action={
              <button
                type="button"
                onClick={onClearRecent}
                className="min-h-8 px-1 text-xs text-ink-4 hover:text-ink"
              >
                Clear
              </button>
            }
          >
            Recent searches
          </SectionLabel>
          {recent.map((r) => (
            <button
              key={r}
              type="button"
              className={rowCls}
              onClick={() => onRecent(r)}
            >
              <ClockIcon aria-hidden />
              {r}
            </button>
          ))}
        </>
      ) : null}
      {waiting > 0 ? (
        <>
          <SectionLabel>Waiting for you</SectionLabel>
          <button
            type="button"
            className={rowCls}
            onClick={() => onOpen("/approvals")}
          >
            <InboxIcon aria-hidden />
            <span className="flex-1">
              {waiting} approval{waiting === 1 ? "" : "s"} waiting
            </span>
            <span className="text-xs text-brand-ink">Open →</span>
          </button>
        </>
      ) : null}
      {quickActions.length ? (
        <>
          <SectionLabel>Quick actions</SectionLabel>
          {quickActions.map((a) => (
            <button
              key={a.href + a.label}
              type="button"
              className={rowCls}
              onClick={() => onOpen(a.href)}
            >
              <PlusIcon aria-hidden />
              {a.label}
            </button>
          ))}
        </>
      ) : null}
      {!recent.length && !waiting && !quickActions.length ? (
        <p className="px-4 py-10 text-center text-sm text-ink-4">
          Type to search records, people and pages.
        </p>
      ) : null}
    </div>
  );
}

function NoResults({
  query,
  scope,
  onAll,
}: {
  query: string;
  scope: SearchScope;
  onAll: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <SearchIcon aria-hidden className="size-6 text-ink-4" />
      <p className="text-sm font-medium text-ink">No results for “{query}”</p>
      <p className="text-[13px] text-ink-4">
        Check the spelling, or try a reference like REQ-2026-0066 or a TIN.
      </p>
      {scope !== "all" ? (
        <button
          type="button"
          onClick={onAll}
          className="min-h-11 text-sm font-medium text-brand-ink hover:underline md:min-h-8"
        >
          Search in All instead
        </button>
      ) : null}
    </div>
  );
}
