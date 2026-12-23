"use client";

/**
 * Search kit (S65): SearchResultRow, ScopeTabs, KeyHintBar, SearchResults, SearchPreview.
 * Pure presentation: ranking, permissions and recent searches live in the caller.
 * Shortcuts avoid browser clashes: "Ctrl ⇧ Y", never "Ctrl ⇧ P" (Firefox private window).
 */

import { ArrowRightIcon, CheckIcon } from "lucide-react";
import {
  Fragment,
  useId,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Highlight } from "@/components/ui/highlight";
import { InitialsSquare, PersonAvatar } from "@/components/ui/identity";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Money } from "@/components/ui/money";
import { type StatusTone } from "@/lib/tones";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------ SearchResultRow */

export type SearchKind =
  | "supplier"
  | "person"
  | "request"
  | "bill"
  | "document"
  | "event"
  | "page"
  | "action";

export type SearchHit = {
  id: string;
  kind: SearchKind;
  title: string;
  /** Mono reference: REQ-2026-0066. */
  refCode?: string;
  amount?: number;
  /** Second line: "TIN 109 887 214 · 6 bills". */
  meta?: ReactNode;
  /** Small kind tag after the title ("supplier"). */
  tag?: string;
  status?: { label: string; tone: StatusTone };
  /** Action rows: shortcut keys, e.g. ["Ctrl", "⇧", "Y"]. */
  shortcut?: string[];
  icon?: ReactNode;
  href?: string;
};

/** One result: highlighted title, mono ref, amount, meta, status at the right; hints when active. */
export function SearchResultRow({
  hit,
  query,
  active,
  id,
  onSelect,
  onHover,
}: {
  hit: SearchHit;
  query: string;
  active?: boolean;
  id?: string;
  onSelect?: (hit: SearchHit) => void;
  onHover?: (hit: SearchHit) => void;
}) {
  return (
    <div
      id={id}
      role="option"
      tabIndex={-1}
      aria-selected={active ?? false}
      onClick={() => onSelect?.(hit)}
      onMouseMove={() => !active && onHover?.(hit)}
      className={cn(
        "flex min-h-12 cursor-pointer items-center gap-3 px-4 py-2 text-sm md:min-h-10",
        active
          ? "bg-brand-tint shadow-[inset_3px_0_0_var(--brand)]"
          : "hover:bg-subtle",
      )}
    >
      {hit.icon ? (
        <span aria-hidden className="text-ink-4 [&_svg]:size-4">
          {hit.icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <Highlight
            text={hit.title}
            query={query}
            className="truncate text-ink-2"
          />
          {hit.tag ? (
            <span className="rounded-[5px] bg-neutral-tint px-1.5 text-[11px] text-ink-4">
              {hit.tag}
            </span>
          ) : null}
          {hit.refCode ? (
            <span className="font-mono text-xs text-ink-4 tabular-nums">
              {hit.refCode}
            </span>
          ) : null}
          {hit.amount !== undefined ? (
            <span className="text-ink-3">
              · <Money amount={hit.amount} />
            </span>
          ) : null}
        </div>
        {hit.meta ? (
          <div className="truncate text-xs text-ink-4">{hit.meta}</div>
        ) : null}
      </div>
      {active && hit.kind !== "action" ? (
        <span
          className="hidden shrink-0 items-center gap-1 text-[11px] text-ink-4 md:flex"
          aria-hidden
        >
          <KbdGroup>
            <Kbd>↵</Kbd> Open
          </KbdGroup>
          <KbdGroup>
            <Kbd>Tab</Kbd> Actions
          </KbdGroup>
        </span>
      ) : null}
      {hit.shortcut ? (
        <KbdGroup
          aria-label={`Shortcut ${hit.shortcut.join(" ")}`}
          className="max-md:hidden"
        >
          {hit.shortcut.map((k) => (
            <Kbd key={k}>{k}</Kbd>
          ))}
        </KbdGroup>
      ) : null}
      {hit.status ? (
        <Badge variant={hit.status.tone} className="shrink-0">
          {hit.status.label}
        </Badge>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------ ScopeTabs */

export type Scope<T extends string = string> = {
  value: T;
  label: string;
  count?: number;
};

/** "All 14 · Money 6 · Records 5…" tablist; 0-count scopes are disabled; ←/→ move. Scrolls on phone. */
export function ScopeTabs<T extends string>({
  scopes,
  value,
  onChange,
  className,
}: {
  scopes: Scope<T>[];
  value: T;
  onChange: (v: T) => void;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const enabled = scopes
    .map((s, i) => (s.count === 0 && s.value !== value ? -1 : i))
    .filter((i) => i >= 0);
  const onKey = (e: KeyboardEvent, i: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const at = enabled.indexOf(i);
    const next =
      enabled[
        (at + (e.key === "ArrowRight" ? 1 : -1) + enabled.length) %
          enabled.length
      ]!;
    onChange(scopes[next]!.value);
    refs.current[next]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label="Search scope"
      className={cn(
        "flex gap-1 overflow-x-auto [scrollbar-width:none]",
        className,
      )}
    >
      {scopes.map((s, i) => {
        const on = s.value === value;
        return (
          <button
            key={s.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            disabled={s.count === 0 && !on}
            onClick={() => onChange(s.value)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-control px-3 text-[13px] font-medium transition-colors md:h-8",
              on
                ? "bg-brand-tint text-brand-ink"
                : "text-ink-3 hover:bg-subtle hover:text-ink",
              "disabled:cursor-not-allowed disabled:opacity-50",
            )}
          >
            {s.label}
            {s.count !== undefined ? (
              <span
                className={cn(
                  "rounded-full px-1.5 text-[11px] tabular-nums",
                  on ? "bg-surface" : "bg-neutral-tint text-ink-4",
                )}
              >
                {s.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ----------------------------------------------------------- KeyHintBar */

export type KeyHint = { keys: string[]; label: string };

/** Footer of key hints ("↑ ↓ Move · ↵ Open · Tab Actions · Ctrl K Close") + a note. Hidden on touch. */
export function KeyHintBar({
  hints,
  note,
  className,
}: {
  hints: KeyHint[];
  note?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line bg-subtle px-4 py-2 text-xs text-ink-4",
        className,
      )}
    >
      <ul
        className="flex flex-wrap items-center gap-x-4 gap-y-1 max-md:hidden"
        aria-label="Keyboard shortcuts"
      >
        {hints.map((h) => (
          <li key={h.label} className="flex items-center gap-1.5">
            <KbdGroup>
              {h.keys.map((k) => (
                <Kbd key={k} className="bg-surface shadow-xs">
                  {k}
                </Kbd>
              ))}
            </KbdGroup>
            {h.label}
          </li>
        ))}
      </ul>
      {note ? <span className="md:ml-auto">{note}</span> : null}
    </div>
  );
}

/* -------------------------------------------------------- SearchResults */

export type SearchGroup = { label: string; hits: SearchHit[] };

/**
 * Grouped listbox (TOP RESULT, REQUESTS, BILLS…) with ↑/↓/↵ when focused, hover-to-preview and
 * a polite result count. In the palette, cmdk can own focus instead and reuse SearchResultRow.
 */
export function SearchResults({
  groups,
  query,
  activeId,
  onActiveChange,
  onSelect,
  totalCount,
  onShowAll,
  empty,
  className,
}: {
  groups: SearchGroup[];
  query: string;
  activeId?: string;
  onActiveChange: (id: string) => void;
  onSelect: (hit: SearchHit) => void;
  totalCount?: number;
  onShowAll?: () => void;
  empty?: ReactNode;
  className?: string;
}) {
  const listId = useId();
  const flat = groups.flatMap((g) => g.hits);
  const count = totalCount ?? flat.length;
  const optId = (id: string) => `${listId}-${id}`;
  const move = (d: 1 | -1) => {
    if (!flat.length) return;
    const i = flat.findIndex((h) => h.id === activeId);
    const next = flat[(i + d + flat.length) % flat.length]!;
    onActiveChange(next.id);
    document
      .getElementById(optId(next.id))
      ?.scrollIntoView({ block: "nearest" });
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const hit = flat.find((h) => h.id === activeId);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      move(e.key === "ArrowDown" ? 1 : -1);
    } else if (e.key === "Enter" && hit) {
      e.preventDefault();
      onSelect(hit);
    }
  };
  return (
    <div className={cn("flex min-h-0 flex-col", className)}>
      <p aria-live="polite" className="sr-only">
        {query ? `${count} ${count === 1 ? "result" : "results"}` : ""}
      </p>
      {flat.length === 0 ? (
        <div className="px-4 py-10 text-center text-sm text-ink-4">
          {empty ?? `No results for “${query}”`}
        </div>
      ) : (
        <div
          role="listbox"
          tabIndex={0}
          aria-label="Search results"
          aria-activedescendant={activeId ? optId(activeId) : undefined}
          onKeyDown={onKeyDown}
          className="min-h-0 flex-1 overflow-y-auto py-1 outline-none focus-visible:ring-2 focus-visible:ring-brand-ring focus-visible:ring-inset"
        >
          {groups.map((g) =>
            g.hits.length ? (
              <Fragment key={g.label}>
                <div
                  role="presentation"
                  className="px-4 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-ink-4 uppercase"
                >
                  {g.label}
                </div>
                <div role="group" aria-label={g.label}>
                  {g.hits.map((h) => (
                    <SearchResultRow
                      key={h.id}
                      id={optId(h.id)}
                      hit={h}
                      query={query}
                      active={h.id === activeId}
                      onSelect={onSelect}
                      onHover={(x) => onActiveChange(x.id)}
                    />
                  ))}
                </div>
              </Fragment>
            ) : null,
          )}
        </div>
      )}
      {onShowAll && count > flat.length ? (
        <button
          type="button"
          onClick={onShowAll}
          className="flex min-h-11 items-center justify-between border-t border-line px-4 text-sm font-medium text-brand-ink hover:bg-subtle"
        >
          Show all {count} results
          <ArrowRightIcon aria-hidden className="size-4" />
        </button>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------- SearchPreview */

type PreviewAction = { label: string; onClick: () => void; primary?: boolean };
type Field = { label: string; value: ReactNode };

export type SearchPreviewData =
  | {
      kind: "supplier";
      name: string;
      subtitle: string;
      tin?: string;
      tinVerified?: boolean;
      paysTo?: string;
      openBills?: { count: number; amount: number };
      lastPaid?: string;
    }
  | {
      kind: "person";
      name: string;
      role: string;
      department?: string;
      email?: string;
      phone?: string;
    }
  | {
      kind: "request" | "bill";
      title: string;
      refCode: string;
      amount: number;
      status: { label: string; tone: StatusTone };
      party?: string;
      due?: string;
      owner?: string;
    }
  | {
      kind: "document";
      name: string;
      refCode?: string;
      size?: string;
      attachedTo?: string;
      status?: { label: string; tone: StatusTone };
    }
  | {
      kind: "event";
      name: string;
      refCode: string;
      date: string;
      ticketsSold?: number;
      venue?: string;
      status?: { label: string; tone: StatusTone };
    }
  | { kind: "page" | "action"; title: string; description: string };

function previewParts(d: SearchPreviewData): {
  head: ReactNode;
  title: string;
  sub?: ReactNode;
  fields: Field[];
} {
  switch (d.kind) {
    case "supplier":
      return {
        head: <InitialsSquare name={d.name} size="lg" />,
        title: d.name,
        sub: d.subtitle,
        fields: [
          ...(d.tin
            ? [
                {
                  label: "TIN",
                  value: (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="font-mono tabular-nums">{d.tin}</span>
                      {d.tinVerified ? (
                        <span className="inline-flex items-center gap-0.5 text-xs text-success">
                          <CheckIcon aria-hidden className="size-3" />
                          verified
                        </span>
                      ) : null}
                    </span>
                  ),
                },
              ]
            : []),
          ...(d.paysTo ? [{ label: "Pays to", value: d.paysTo }] : []),
          ...(d.openBills
            ? [
                {
                  label: "Open bills",
                  value: (
                    <span className="tabular-nums">
                      {d.openBills.count} ·{" "}
                      <Money amount={d.openBills.amount} />
                    </span>
                  ),
                },
              ]
            : []),
          ...(d.lastPaid ? [{ label: "Last paid", value: d.lastPaid }] : []),
        ],
      };
    case "person":
      return {
        head: <PersonAvatar name={d.name} size="lg" />,
        title: d.name,
        sub: [d.role, d.department].filter(Boolean).join(" · "),
        fields: [
          ...(d.email ? [{ label: "Email", value: d.email }] : []),
          ...(d.phone
            ? [
                {
                  label: "Phone",
                  value: <span className="tabular-nums">{d.phone}</span>,
                },
              ]
            : []),
        ],
      };
    case "request":
    case "bill":
      return {
        head: <Badge variant={d.status.tone}>{d.status.label}</Badge>,
        title: d.title,
        sub: <span className="font-mono tabular-nums">{d.refCode}</span>,
        fields: [
          { label: "Amount", value: <Money amount={d.amount} unit /> },
          ...(d.party
            ? [
                {
                  label: d.kind === "bill" ? "Supplier" : "For",
                  value: d.party,
                },
              ]
            : []),
          ...(d.owner ? [{ label: "Requested by", value: d.owner }] : []),
          ...(d.due ? [{ label: "Due", value: d.due }] : []),
        ],
      };
    case "document":
      return {
        head: d.status ? (
          <Badge variant={d.status.tone}>{d.status.label}</Badge>
        ) : null,
        title: d.name,
        sub: d.refCode ? (
          <span className="font-mono tabular-nums">{d.refCode}</span>
        ) : undefined,
        fields: [
          ...(d.attachedTo
            ? [
                {
                  label: "Attached to",
                  value: (
                    <span className="font-mono tabular-nums">
                      {d.attachedTo}
                    </span>
                  ),
                },
              ]
            : []),
          ...(d.size ? [{ label: "Size", value: d.size }] : []),
        ],
      };
    case "event":
      return {
        head: d.status ? (
          <Badge variant={d.status.tone}>{d.status.label}</Badge>
        ) : null,
        title: d.name,
        sub: <span className="font-mono tabular-nums">{d.refCode}</span>,
        fields: [
          { label: "Date", value: d.date },
          ...(d.venue ? [{ label: "Venue", value: d.venue }] : []),
          ...(d.ticketsSold !== undefined
            ? [
                {
                  label: "Tickets sold",
                  value: (
                    <span className="tabular-nums">
                      {d.ticketsSold.toLocaleString("en-GB")}
                    </span>
                  ),
                },
              ]
            : []),
        ],
      };
    case "page":
    case "action":
      return { head: null, title: d.title, sub: d.description, fields: [] };
  }
}

/** Right pane of the palette: one renderer per kind, then Open (primary) + contextual actions. */
export function SearchPreview({
  data,
  actions,
  className,
}: {
  data: SearchPreviewData;
  actions?: PreviewAction[];
  className?: string;
}) {
  const p = previewParts(data);
  return (
    <aside
      aria-label={`Preview: ${p.title}`}
      className={cn("@container flex flex-col gap-4 p-5", className)}
    >
      <div className="flex flex-col items-center gap-2 text-center">
        {p.head}
        <h3 className="text-base font-semibold text-ink">{p.title}</h3>
        {p.sub ? <p className="text-[13px] text-ink-4">{p.sub}</p> : null}
      </div>
      {p.fields.length ? (
        <dl className="flex flex-col gap-1.5 text-[13px]">
          {p.fields.map((f) => (
            <div key={f.label} className="grid grid-cols-[6.5rem_1fr] gap-2">
              <dt className="text-ink-4">{f.label}</dt>
              <dd className="min-w-0 text-ink">{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {actions?.length ? (
        <div className="flex flex-col gap-2">
          {actions.map((a) => (
            <Button
              key={a.label}
              variant={a.primary ? "default" : "outline"}
              onClick={a.onClick}
              className="h-11 md:h-9"
            >
              {a.label}
            </Button>
          ))}
        </div>
      ) : null}
    </aside>
  );
}
