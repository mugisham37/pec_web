"use client";

/**
 * Import kit (S60): ValidatedCell, ColumnMapRow, ColumnMapper, ImportCheckTable,
 * ImportSummaryTiles. Rows come in already checked; edits go back through `onEdit`.
 */

import { ArrowRightIcon, CheckIcon, PencilIcon } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { KpiCard } from "@/components/blocks/cards";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ConfidenceTag,
  IssueChip,
  type IssueKind,
} from "@/components/ui/indicators";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { sortByIssue } from "@/lib/records-kit";
import { cn } from "@/lib/utils";

/* -------------------------------------------------------- ValidatedCell */

export type CellIssue = {
  kind: IssueKind;
  message: string;
  /** "Did you mean B-07?" one-tap fix. */
  suggestion?: string;
};

/**
 * Value with an error/warning tint; click (or Enter) to edit inline; Enter saves, Esc cancels.
 * The suggestion is a real button, so the fix is reachable by keyboard.
 */
export function ValidatedCell({
  value,
  issue,
  label,
  onCommit,
  numeric,
  className,
}: {
  value: string;
  issue?: CellIssue;
  /** Accessible name: "Unit, row 14". */
  label: string;
  onCommit?: (value: string) => void;
  numeric?: boolean;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const msgId = useId();
  const input = useRef<HTMLInputElement>(null);
  const tint =
    issue?.kind === "error"
      ? "bg-danger-soft shadow-[inset_0_-2px_0_var(--danger)]"
      : issue?.kind === "warning"
        ? "bg-warning-soft shadow-[inset_0_-2px_0_var(--warning-fill)]"
        : issue?.kind === "fixed"
          ? "bg-success-tint/40"
          : "";
  const commit = () => {
    setEditing(false);
    if (draft !== value) onCommit?.(draft);
  };
  if (editing)
    return (
      <Input
        ref={input}
        autoFocus
        aria-label={label}
        aria-describedby={issue ? msgId : undefined}
        aria-invalid={issue?.kind === "error" || undefined}
        value={draft}
        inputMode={numeric ? "numeric" : undefined}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") commit();
          if (e.key === "Escape") {
            e.stopPropagation();
            setDraft(value);
            setEditing(false);
          }
        }}
        className={cn(
          "h-11 min-w-28 md:h-9",
          numeric && "text-right tabular-nums",
          className,
        )}
      />
    );
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-0.5 rounded-[6px] px-2 py-1",
        tint,
        className,
      )}
    >
      <button
        type="button"
        disabled={!onCommit}
        aria-label={`${label}: ${value || "empty"}${issue ? `, ${issue.message}` : ""}. Edit`}
        onClick={() => {
          setDraft(value);
          setEditing(true);
        }}
        className={cn(
          "group/vc flex min-h-8 items-center gap-1 text-left disabled:cursor-default",
          numeric && "justify-end tabular-nums",
          issue?.kind === "error" && "text-danger",
        )}
      >
        <span className="truncate">
          {value || <span className="text-ink-5">—</span>}
        </span>
        {onCommit ? (
          <PencilIcon
            aria-hidden
            className="size-3 shrink-0 text-ink-5 opacity-0 group-hover/vc:opacity-100 group-focus-visible/vc:opacity-100"
          />
        ) : null}
      </button>
      {issue?.suggestion && onCommit ? (
        <button
          type="button"
          onClick={() => onCommit(issue.suggestion!)}
          className="min-h-6 text-left text-[11px] text-ink-3 underline decoration-dotted underline-offset-2 hover:text-brand-ink"
        >
          Did you mean {issue.suggestion}?
        </button>
      ) : null}
      {issue ? (
        <span id={msgId} className="sr-only">
          {issue.message}
        </span>
      ) : null}
    </div>
  );
}

/* ----------------------------------------------- ColumnMapRow/ColumnMapper */

export type PecField = { value: string; label: string; required?: boolean };
export type ColumnMapping = {
  source: string;
  samples: string[];
  /** Mapped PEC field, or undefined = "Don't import". */
  field?: string;
  /** 0–1 when auto-matched. */
  confidence?: number;
};

const SKIP = "__skip";

/** Source header + sample values → PEC field select. */
export function ColumnMapRow({
  mapping,
  fields,
  takenBy,
  onChange,
}: {
  mapping: ColumnMapping;
  fields: PecField[];
  /** field value → source header already using it (shown as "used by …"). */
  takenBy: Record<string, string>;
  onChange: (field: string | undefined) => void;
}) {
  const selectId = useId();
  return (
    <li className="grid gap-2 px-4 py-3 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center md:gap-4">
      <div className="min-w-0">
        <label
          htmlFor={selectId}
          className="block truncate font-medium text-ink"
        >
          {mapping.source}
        </label>
        <span className="block truncate text-xs text-ink-4">
          {mapping.samples.slice(0, 3).join(" · ") || "No values"}
        </span>
      </div>
      <ArrowRightIcon aria-hidden className="size-4 text-ink-5 max-md:hidden" />
      <div className="flex items-center gap-2">
        <Select
          value={mapping.field ?? SKIP}
          onValueChange={(v) => onChange(v === SKIP ? undefined : v)}
        >
          <SelectTrigger id={selectId} className="h-11 flex-1 md:h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={SKIP}>Don&apos;t import</SelectItem>
            {fields.map((f) => {
              const other = takenBy[f.value];
              return (
                <SelectItem
                  key={f.value}
                  value={f.value}
                  disabled={Boolean(other && other !== mapping.source)}
                >
                  {f.label}
                  {f.required ? " *" : ""}
                  {other && other !== mapping.source
                    ? ` (used by ${other})`
                    : ""}
                </SelectItem>
              );
            })}
          </SelectContent>
        </Select>
        {mapping.field && mapping.confidence !== undefined ? (
          <ConfidenceTag value={mapping.confidence} />
        ) : null}
      </div>
    </li>
  );
}

/**
 * All columns of the file with their PEC field. Lists missing required fields on top; a field
 * can be mapped once. Unmapped columns are skipped, never guessed.
 */
export function ColumnMapper({
  mappings,
  fields,
  onChange,
  className,
}: {
  mappings: ColumnMapping[];
  fields: PecField[];
  onChange: (source: string, field: string | undefined) => void;
  className?: string;
}) {
  const takenBy: Record<string, string> = {};
  for (const m of mappings) if (m.field) takenBy[m.field] = m.source;
  const missing = fields.filter((f) => f.required && !takenBy[f.value]);
  const mapped = mappings.filter((m) => m.field).length;
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div
        aria-live="polite"
        className="flex flex-wrap items-center gap-2 text-sm"
      >
        <span className="text-ink-3 tabular-nums">
          {mapped} of {mappings.length} columns matched
        </span>
        {missing.length ? (
          <IssueChip kind="error">
            Still needed: {missing.map((f) => f.label).join(", ")}
          </IssueChip>
        ) : (
          <IssueChip kind="fixed">All required fields matched</IssueChip>
        )}
      </div>
      <ul className="divide-y divide-divider rounded-card border border-line bg-surface shadow-xs">
        <li
          aria-hidden
          className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-4 bg-sunken px-4 py-2 text-[12px] font-medium text-ink-4 max-md:hidden"
        >
          <span>Column in your file</span>
          <span className="w-4" />
          <span>PEC field</span>
        </li>
        {mappings.map((m) => (
          <ColumnMapRow
            key={m.source}
            mapping={m}
            fields={fields}
            takenBy={takenBy}
            onChange={(f) => onChange(m.source, f)}
          />
        ))}
      </ul>
    </div>
  );
}

/* ----------------------------------------------------- ImportCheckTable */

export type ImportColumn = { key: string; label: string; numeric?: boolean };
export type ImportRow = {
  id: string;
  rowNumber: number;
  values: Record<string, string>;
  /** Per-cell issues by column key. */
  issues?: Record<string, CellIssue>;
  /** Row status shown in the Status column (worst issue). */
  status?: { kind: IssueKind; message: string };
  /** "Fix all like this (3)": the scope is shown in the label before applying. */
  fixAll?: { count: number; onApply: () => void };
};

/**
 * Rows to check before import, errors first, then warnings. Cells edit inline; phone shows a
 * card per row with only the cells that have issues expanded.
 */
export function ImportCheckTable({
  columns,
  rows,
  onEdit,
  caption = "Rows to check",
  footer,
  empty = "No rows match.",
  className,
}: {
  columns: ImportColumn[];
  rows: ImportRow[];
  onEdit?: (rowId: string, key: string, value: string) => void;
  caption?: string;
  footer?: ReactNode;
  empty?: ReactNode;
  className?: string;
}) {
  const sorted = sortByIssue(rows, (r) => r.status?.kind);
  const cell = (r: ImportRow, c: ImportColumn) => (
    <ValidatedCell
      value={r.values[c.key] ?? ""}
      issue={r.issues?.[c.key]}
      numeric={c.numeric}
      label={`${c.label}, row ${r.rowNumber}`}
      onCommit={onEdit ? (v) => onEdit(r.id, c.key, v) : undefined}
    />
  );
  const status = (r: ImportRow) =>
    r.status ? (
      <div className="flex flex-col items-start gap-1">
        <IssueChip kind={r.status.kind}>{r.status.message}</IssueChip>
        {r.fixAll ? (
          <Button
            variant="link"
            size="xs"
            className="h-auto min-h-6 px-0 text-[12px]"
            onClick={r.fixAll.onApply}
          >
            Fix all like this ({r.fixAll.count})
          </Button>
        ) : null}
      </div>
    ) : (
      <Badge variant="success">
        <CheckIcon aria-hidden />
        Ready
      </Badge>
    );
  return (
    <div
      className={cn(
        "overflow-hidden rounded-card border border-line bg-surface shadow-xs",
        className,
      )}
    >
      <ul aria-label={caption} className="divide-y divide-divider md:hidden">
        {sorted.length === 0 ? (
          <li className="px-4 py-10 text-center text-sm text-ink-4">{empty}</li>
        ) : null}
        {sorted.map((r) => (
          <li key={r.id} className="flex flex-col gap-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0 font-medium">
                {r.values[columns[0]!.key] || "—"}
                <span className="block font-mono text-xs text-ink-4 tabular-nums">
                  Row {r.rowNumber}
                </span>
              </span>
              {status(r)}
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
              {columns.slice(1).map((c) =>
                r.issues?.[c.key] ? (
                  <div key={c.key} className="col-span-2">
                    <dt className="text-xs text-ink-4">{c.label}</dt>
                    <dd>{cell(r, c)}</dd>
                  </div>
                ) : (
                  <div key={c.key} className="min-w-0">
                    <dt className="text-xs text-ink-4">{c.label}</dt>
                    <dd className="truncate">{r.values[c.key] || "—"}</dd>
                  </div>
                ),
              )}
            </dl>
          </li>
        ))}
      </ul>
      <div className="overflow-x-auto max-md:hidden">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-sunken">
            <tr className="border-b border-line text-[12px] text-ink-4">
              <th scope="col" className="h-11 w-14 px-4 text-left font-medium">
                Row
              </th>
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    "px-2 font-medium whitespace-nowrap",
                    c.numeric ? "text-right" : "text-left",
                  )}
                >
                  {c.label}
                </th>
              ))}
              <th scope="col" className="px-4 text-left font-medium">
                Status
              </th>
            </tr>
          </thead>
          <tbody>
            {sorted.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length + 2}
                  className="px-4 py-10 text-center text-ink-4"
                >
                  {empty}
                </td>
              </tr>
            ) : null}
            {sorted.map((r) => (
              <tr key={r.id} className="border-b border-divider align-middle">
                <td className="px-4 py-2 font-mono text-xs text-ink-4 tabular-nums">
                  {r.rowNumber}
                </td>
                {columns.map((c) => (
                  <td key={c.key} className="px-1 py-1.5">
                    {cell(r, c)}
                  </td>
                ))}
                <td className="px-4 py-2">{status(r)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {footer ? (
        <div className="border-t border-line px-4 py-2.5 text-[13px] text-ink-4">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

/* --------------------------------------------------- ImportSummaryTiles */

export type ImportFilter = "ready" | "warnings" | "errors" | "duplicates";
export type ImportCounts = Record<ImportFilter, number>;

const tiles: {
  key: ImportFilter;
  label: string;
  sub: string;
  tone: "success" | "warning" | "danger" | "neutral";
}[] = [
  {
    key: "ready",
    label: "Ready",
    sub: "will import without issues",
    tone: "success",
  },
  {
    key: "warnings",
    label: "Warnings",
    sub: "will import, check details",
    tone: "warning",
  },
  {
    key: "errors",
    label: "Errors",
    sub: "won't import until fixed",
    tone: "danger",
  },
  {
    key: "duplicates",
    label: "Duplicates",
    sub: "matched by phone + national ID",
    tone: "neutral",
  },
];

/** Four clickable count tiles; clicking filters the table (click again to clear). Zero counts go neutral. */
export function ImportSummaryTiles({
  counts,
  selected,
  onSelect,
  duplicateHint,
  className,
}: {
  counts: ImportCounts;
  selected?: ImportFilter;
  onSelect?: (f: ImportFilter | undefined) => void;
  /** Override the duplicates sub-line ("matched by TIN"). */
  duplicateHint?: string;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label="Import summary"
      className={cn("grid grid-cols-2 gap-3 xl:grid-cols-4", className)}
    >
      {tiles.map((t) => (
        <KpiCard
          key={t.key}
          label={
            <span className="flex flex-col">
              <span className="font-medium text-ink">{t.label}</span>
              <span className="text-xs text-ink-4">
                {t.key === "duplicates" && duplicateHint
                  ? duplicateHint
                  : t.sub}
              </span>
            </span>
          }
          value={counts[t.key].toLocaleString("en-GB")}
          tone={
            counts[t.key] === 0 || t.tone === "neutral" ? "neutral" : t.tone
          }
          selected={selected === t.key}
          onSelect={
            onSelect
              ? () => onSelect(selected === t.key ? undefined : t.key)
              : undefined
          }
        />
      ))}
    </div>
  );
}
