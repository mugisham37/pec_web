"use client";

/**
 * Records kit (S56 audit log): IntegritySeal, MetaList, DiffRow, AuditFilterBar,
 * AuditEventDetail, SavedViewsMenu. Plain typed props; pages adapt domain types.
 */

import {
  ArrowRightIcon,
  BookmarkIcon,
  ChevronDownIcon,
  CopyIcon,
  ExternalLinkIcon,
  LoaderCircleIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FilterDropdown } from "@/components/ui/filters";
import { PeopleStack, PersonAvatar } from "@/components/ui/identity";
import { RiskBadge, type RiskLevel } from "@/components/ui/indicators";
import { Input } from "@/components/ui/input";
import { SearchInput } from "@/components/ui/search-input";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------- IntegritySeal */

export type SealState = "verified" | "broken" | "checking";

/** "Entry sealed · hash a91f…7c2e · chain verified". Turns danger when the chain breaks. */
export function IntegritySeal({
  hash,
  state,
  entry,
  className,
}: {
  hash: string;
  state: SealState;
  /** Entry number, named when the chain is broken. */
  entry?: number;
  className?: string;
}) {
  const short =
    hash.length > 12 ? `${hash.slice(0, 4)}…${hash.slice(-4)}` : hash;
  const Icon =
    state === "verified"
      ? ShieldCheckIcon
      : state === "broken"
        ? ShieldAlertIcon
        : LoaderCircleIcon;
  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex items-start gap-2 rounded-[10px] border px-3 py-2 text-[13px]",
        state === "verified" &&
          "border-success/25 bg-success-tint/50 text-success",
        state === "broken" && "border-danger/30 bg-danger-soft text-danger",
        state === "checking" && "border-line bg-subtle text-ink-3",
        className,
      )}
    >
      <Icon
        aria-hidden
        className={cn(
          "mt-px size-4 shrink-0",
          state === "checking" && "motion-safe:animate-spin",
        )}
      />
      <span className="min-w-0">
        {state === "broken" ? "Chain broken" : "Entry sealed"} · hash{" "}
        <span className="font-mono tabular-nums" title={hash}>
          {short}
        </span>{" "}
        ·{" "}
        {state === "verified"
          ? "chain verified"
          : state === "checking"
            ? "checking chain…"
            : `entry${entry !== undefined ? ` #${entry}` : ""} doesn't match`}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------- MetaList */

export type MetaItem = { label: ReactNode; value: ReactNode; icon?: ReactNode };

/** Who / where / when rows. Stacks label over value in narrow containers. */
export function MetaList({
  items,
  className,
}: {
  items: MetaItem[];
  className?: string;
}) {
  return (
    <dl
      className={cn(
        "@container flex flex-col divide-y divide-divider text-sm",
        className,
      )}
    >
      {items.map((it, i) => (
        <div
          key={i}
          className="grid gap-0.5 py-2 @[18rem]:grid-cols-[minmax(6.5rem,36%)_1fr] @[18rem]:gap-3"
        >
          <dt className="flex items-center gap-1.5 text-ink-4 [&_svg]:size-3.5">
            {it.icon}
            {it.label}
          </dt>
          <dd className="min-w-0 break-words text-ink">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/* -------------------------------------------------------------- DiffRow */

/**
 * One before → after line. Unchanged values are neutral with "(unchanged)": the S56 image
 * tinted an unchanged row red (plan-2 §7).
 */
export function DiffRow({
  field,
  before,
  after,
  unchanged,
  className,
}: {
  field: ReactNode;
  before?: ReactNode;
  after: ReactNode;
  unchanged?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5 py-2 text-sm", className)}>
      <span className="text-[13px] text-ink-3">{field}</span>
      {unchanged ? (
        <span className="text-ink-2">
          {after} <span className="text-xs text-ink-4">(unchanged)</span>
        </span>
      ) : (
        <span className="flex flex-wrap items-center gap-2">
          {before !== undefined ? (
            <>
              <del className="rounded-[6px] bg-danger-tint px-2 py-0.5 text-danger">
                <span className="sr-only">Before: </span>
                {before}
              </del>
              <ArrowRightIcon aria-hidden className="size-3.5 text-ink-5" />
            </>
          ) : null}
          <ins className="rounded-[6px] bg-success-tint px-2 py-0.5 text-success no-underline">
            <span className="sr-only">After: </span>
            {after}
          </ins>
        </span>
      )}
    </div>
  );
}

/* ------------------------------------------------------- AuditFilterBar */

export type FilterOption = { value: string; label: string };
export type AuditFilterKey = "person" | "module" | "action" | "risk";
export type AuditFilters = Record<AuditFilterKey, string[]>;

const filterLabels: Record<AuditFilterKey, string> = {
  person: "Person",
  module: "Module",
  action: "Action",
  risk: "Risk",
};

/**
 * Search + Person / Module / Action / Risk multi-selects + Clear. On phone the dropdowns
 * fold behind one "Filters (n)" toggle so the search keeps the full width.
 */
export function AuditFilterBar({
  query,
  onQueryChange,
  options,
  value,
  onChange,
  onClear,
  placeholder = "Search by record, e.g. REQ-2026-0066",
  className,
}: {
  query: string;
  onQueryChange: (q: string) => void;
  options: Record<AuditFilterKey, FilterOption[]>;
  value: AuditFilters;
  onChange: (key: AuditFilterKey, next: string[]) => void;
  onClear: () => void;
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const active = Object.values(value).reduce(
    (n, v) => n + (v.length ? 1 : 0),
    0,
  );
  const dirty = active > 0 || query.length > 0;
  return (
    <div
      role="search"
      className={cn(
        "flex flex-col gap-2 rounded-card border border-line bg-surface p-3 shadow-xs md:flex-row md:flex-wrap md:items-center",
        className,
      )}
    >
      <div className="flex gap-2 md:min-w-64 md:flex-1">
        <SearchInput
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          aria-label="Search events"
          placeholder={placeholder}
          className="flex-1"
        />
        <Button
          variant="outline"
          className="h-11 md:hidden"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
        >
          <SlidersHorizontalIcon />
          Filters{active ? ` (${active})` : ""}
        </Button>
      </div>
      <div
        id={panelId}
        className={cn(
          "flex-wrap items-center gap-2 max-md:[&_button]:h-11",
          open ? "flex" : "hidden md:flex",
        )}
      >
        {(Object.keys(filterLabels) as AuditFilterKey[]).map((k) => (
          <FilterDropdown
            key={k}
            label={
              k === "risk" && value.risk.length
                ? `Risk: ${value.risk
                    .map(
                      (r) =>
                        options.risk.find((o) => o.value === r)?.label ?? r,
                    )
                    .join(" & ")}`
                : filterLabels[k]
            }
            options={options[k]}
            value={value[k]}
            onChange={(next) => onChange(k, next)}
          />
        ))}
        {dirty ? (
          <Button variant="ghost" onClick={onClear}>
            Clear
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------ AuditEventDetail */

export type AuditChange = {
  field: ReactNode;
  before?: ReactNode;
  after: ReactNode;
  unchanged?: boolean;
};

export type AuditEventView = {
  id: string;
  risk: RiskLevel;
  title: string;
  at: Date | string;
  actor: { name: string; role?: string; system?: boolean };
  meta?: MetaItem[];
  changes?: AuditChange[];
  reason?: string;
  affects?: string[];
  seal: { hash: string; state: SealState; entry?: number };
};

/** Side-panel body for one audit event. Read-only: no edit or delete, by design. */
export function AuditEventDetail({
  event,
  onClose,
  onOpenRecord,
  openLabel = "Open record",
  onCopyLink,
  className,
}: {
  event: AuditEventView;
  onClose?: () => void;
  onOpenRecord?: () => void;
  openLabel?: string;
  onCopyLink?: () => void;
  className?: string;
}) {
  const headingId = useId();
  return (
    <article
      aria-labelledby={headingId}
      className={cn("@container flex flex-col gap-4 text-sm", className)}
    >
      <header className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <RiskBadge level={event.risk} long />
          <h2 id={headingId} className="text-base font-semibold text-ink">
            {event.title}
          </h2>
          <time
            dateTime={new Date(event.at).toISOString()}
            className="text-[13px] text-ink-4 tabular-nums"
          >
            {formatDate(event.at, "datetime")}
          </time>
        </div>
        {onClose ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close details"
            onClick={onClose}
            className="max-md:size-11"
          >
            <XIcon />
          </Button>
        ) : null}
      </header>
      <div className="flex items-center gap-2">
        {event.actor.system ? (
          <span className="grid size-7 place-items-center rounded-full bg-sunken text-[10px] font-semibold text-ink-3">
            SYS
          </span>
        ) : (
          <PersonAvatar name={event.actor.name} />
        )}
        <span className="min-w-0 truncate">
          {event.actor.name}
          {event.actor.role ? (
            <span className="text-ink-4"> · {event.actor.role}</span>
          ) : null}
        </span>
      </div>
      {event.meta?.length ? <MetaList items={event.meta} /> : null}
      {event.changes?.length ? (
        <section
          aria-label="Before and after"
          className="rounded-[12px] border border-line"
        >
          <h3 className="border-b border-line px-3 py-2 text-[11px] font-semibold tracking-wide text-ink-4 uppercase">
            Before → after
          </h3>
          <div className="divide-y divide-divider px-3">
            {event.changes.map((c, i) => (
              <DiffRow key={i} {...c} />
            ))}
          </div>
        </section>
      ) : null}
      {event.reason ? (
        <blockquote className="rounded-[10px] bg-subtle px-3 py-2 text-ink-2">
          Reason: “{event.reason}”
        </blockquote>
      ) : null}
      {event.affects?.length ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-ink-3">
            Affects {event.affects.length}{" "}
            {event.affects.length === 1 ? "person" : "people"}
          </span>
          <PeopleStack names={event.affects} max={5} />
        </div>
      ) : null}
      <IntegritySeal {...event.seal} />
      {onOpenRecord || onCopyLink ? (
        <div className="flex flex-wrap gap-2 max-md:[&>button]:h-11 max-md:[&>button]:flex-1">
          {onOpenRecord ? (
            <Button variant="outline" onClick={onOpenRecord}>
              <ExternalLinkIcon />
              {openLabel}
            </Button>
          ) : null}
          {onCopyLink ? (
            <Button variant="outline" onClick={onCopyLink}>
              <CopyIcon />
              Copy link
            </Button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

/* ------------------------------------------------------- SavedViewsMenu */

export type SavedView = { id: string; label: string; builtIn?: boolean };

/**
 * "Saved views ▾" for any list: pick a view, save the current filters under a name, delete
 * your own. Storage is the caller's (localStorage today, server prefs later).
 */
export function SavedViewsMenu({
  views,
  activeId,
  onSelect,
  onSave,
  onDelete,
  className,
}: {
  views: SavedView[];
  activeId?: string;
  onSelect: (id: string) => void;
  onSave?: (name: string) => void;
  onDelete?: (id: string) => void;
  className?: string;
}) {
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("");
  const active = views.find((v) => v.id === activeId);
  const builtIn = views.filter((v) => v.builtIn);
  const mine = views.filter((v) => !v.builtIn);
  const taken = views.some(
    (v) => v.label.trim().toLowerCase() === name.trim().toLowerCase(),
  );
  const item = (v: SavedView) => (
    <DropdownMenuItem
      key={v.id}
      onSelect={() => onSelect(v.id)}
      aria-current={v.id === activeId || undefined}
      className={cn(
        "min-h-10 md:min-h-8",
        v.id === activeId && "font-semibold text-brand-ink",
      )}
    >
      <span className="flex-1 truncate">{v.label}</span>
      {!v.builtIn && onDelete ? (
        <button
          type="button"
          aria-label={`Delete view ${v.label}`}
          onClick={(e) => {
            e.stopPropagation();
            onDelete(v.id);
          }}
          className="-mr-1 grid size-8 place-items-center rounded text-ink-4 hover:bg-subtle hover:text-danger"
        >
          <Trash2Icon className="size-3.5" />
        </button>
      ) : null}
    </DropdownMenuItem>
  );
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" className={cn("max-md:h-11", className)}>
            <BookmarkIcon />
            <span className="max-w-40 truncate">
              {active?.label ?? "Saved views"}
            </span>
            <ChevronDownIcon className="text-ink-5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60">
          {builtIn.length ? (
            <>
              <DropdownMenuLabel>Suggested</DropdownMenuLabel>
              {builtIn.map(item)}
            </>
          ) : null}
          {mine.length ? (
            <>
              {builtIn.length ? <DropdownMenuSeparator /> : null}
              <DropdownMenuLabel>Mine</DropdownMenuLabel>
              {mine.map(item)}
            </>
          ) : null}
          {onSave ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setSaving(true)}>
                Save current view…
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {onSave ? (
        <Dialog open={saving} onOpenChange={setSaving}>
          <DialogContent className="sm:max-w-sm">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!name.trim() || taken) return;
                onSave(name.trim());
                setName("");
                setSaving(false);
              }}
              className="flex flex-col gap-4"
            >
              <DialogHeader>
                <DialogTitle>Save this view</DialogTitle>
                <DialogDescription>
                  Keeps the current filters and range under a name.
                </DialogDescription>
              </DialogHeader>
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="font-medium">Name</span>
                <Input
                  autoFocus
                  value={name}
                  maxLength={40}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={taken || undefined}
                  placeholder="e.g. High risk this week"
                />
                {taken ? (
                  <span className="text-xs text-danger" role="alert">
                    A view with this name already exists.
                  </span>
                ) : null}
              </label>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSaving(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={!name.trim() || taken}>
                  Save view
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
