"use client";

/**
 * Tax kit (S61 PAYE & RSSB return, tax settings, WHT): StackedMoneyCell, SummaryLine,
 * TaxDueSummary, PayrollTaxTable, TaxBandsEditor, RateVersionTable. Values come in computed;
 * these parts only add up what they show.
 */

import { now } from "@/data/clock";
import {
  AlertTriangleIcon,
  ChevronDownIcon,
  InfoIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { Fragment, useId, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { formatDate, formatRWF } from "@/lib/format";
import {
  bandIssues,
  bandTax,
  payableTotal,
  type TaxBand,
} from "@/lib/records-kit";
import { cn } from "@/lib/utils";

/* ----------------------------------------------------- StackedMoneyCell */

/** Employee share over employer share, labelled for screen readers and on narrow cards. */
export function StackedMoneyCell({
  employee,
  employer,
  showTags,
  className,
}: {
  employee: number;
  employer: number;
  /** Show "EE"/"ER" tags (phone cards, where the header isn't visible). */
  showTags?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex flex-col items-end leading-tight tabular-nums",
        className,
      )}
    >
      {(
        [
          ["EE", "Employee", employee],
          ["ER", "Employer", employer],
        ] as const
      ).map(([tag, word, n], i) => (
        <span key={tag} className={cn(i === 1 && "text-ink-4")}>
          <span className="sr-only">{word}: </span>
          {showTags ? (
            <span
              aria-hidden
              className="mr-1 text-[10px] font-medium text-ink-5"
            >
              {tag}
            </span>
          ) : null}
          <Money amount={n} />
        </span>
      ))}
    </span>
  );
}

/* ---------------------------------------------- SummaryLine/TaxDueSummary */

export type SummaryLineData = {
  id: string;
  label: ReactNode;
  sub?: ReactNode;
  amount: number;
  /** Shown, never added to the total (late penalty). */
  estimate?: boolean;
  /** Why / how it's worked out (tooltip). */
  hint?: string;
};

/** Label (+ sub-line) · amount. Estimates are amber, italic-free, marked "(estimate)". */
export function SummaryLine({
  label,
  sub,
  amount,
  estimate,
  hint,
  className,
}: Omit<SummaryLineData, "id"> & { className?: string }) {
  return (
    <div
      className={cn(
        "flex items-start justify-between gap-3 py-1.5 text-sm",
        className,
      )}
    >
      <div className="min-w-0">
        <div
          className={cn(
            "flex items-center gap-1 text-ink-2",
            estimate && "text-warning",
          )}
        >
          {label}
          {estimate ? <span className="text-xs">(estimate)</span> : null}
          {hint ? (
            <Tooltip>
              <TooltipTrigger
                aria-label={hint}
                className="grid size-6 place-items-center rounded text-ink-5 hover:text-ink-3"
              >
                <InfoIcon className="size-3.5" />
              </TooltipTrigger>
              <TooltipContent className="max-w-64">{hint}</TooltipContent>
            </Tooltip>
          ) : null}
        </div>
        {sub ? (
          <div className="text-xs text-ink-4 tabular-nums">{sub}</div>
        ) : null}
      </div>
      <Money
        amount={amount}
        unit
        className={cn(
          "shrink-0 font-medium whitespace-nowrap",
          estimate && "text-warning",
        )}
      />
    </div>
  );
}

/**
 * "What you'll pay": lines, a rule, the payable total, then slots (posted notice, Pay-from
 * select, last filing). The late penalty is listed as an estimate and kept out of the total:
 * the image added it, but RRA assesses it (plan-2 §7).
 */
export function TaxDueSummary({
  title = "What you'll pay",
  lines,
  totalLabel = "Total due",
  notice,
  children,
  footer,
  className,
}: {
  title?: ReactNode;
  lines: SummaryLineData[];
  totalLabel?: ReactNode;
  /** e.g. success Callout "Payroll expense posted for Nov". */
  notice?: ReactNode;
  /** Pay-from select and its helper. */
  children?: ReactNode;
  /** "Oct 2026 · filed 14 Nov · ref …" */
  footer?: ReactNode;
  className?: string;
}) {
  const total = payableTotal(lines);
  const estimates = lines.filter((l) => l.estimate);
  return (
    <section
      aria-label={typeof title === "string" ? title : "Amount due"}
      className={cn(
        "@container flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-xs md:p-5",
        className,
      )}
    >
      <h2 className="text-[17px] font-semibold text-ink">{title}</h2>
      <div className="flex flex-col">
        {lines.map(({ id, ...l }) => (
          <SummaryLine key={id} {...l} />
        ))}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-line pt-3">
        <span className="text-[17px] font-semibold">{totalLabel}</span>
        <Money
          amount={total}
          unit
          className="text-[clamp(1.25rem,7cqi,1.625rem)] font-semibold tracking-tight"
        />
      </div>
      {estimates.length ? (
        <p className="text-xs text-ink-4">
          The {estimates.length === 1 ? "estimate isn't" : "estimates aren't"}{" "}
          in the total: RRA confirms {estimates.length === 1 ? "it" : "them"}{" "}
          after filing.
        </p>
      ) : null}
      {notice}
      {children}
      {footer ? (
        <div className="border-t border-line pt-3 text-xs text-ink-4">
          {footer}
        </div>
      ) : null}
    </section>
  );
}

/* ------------------------------------------------------ PayrollTaxTable */

export type PayrollTaxRow = {
  id: string;
  name: string;
  gross: number;
  paye: number;
  pensionEE: number;
  pensionER: number;
  maternityEE: number;
  maternityER: number;
  cbhi: number;
  net: number;
  /** Row sub-line, e.g. "No RSSB number". */
  warning?: string;
};

export type PayrollTaxGroup = {
  label: string;
  rows: PayrollTaxRow[];
  /** Show this many rows, then "+ N more employees". */
  collapseAfter?: number;
};

const sumOf = (
  rows: PayrollTaxRow[],
  k: keyof Omit<PayrollTaxRow, "id" | "name" | "warning">,
) => rows.reduce((s, r) => s + r[k], 0);

/**
 * Employees by department with PAYE, stacked RSSB shares, CBHI and net, plus a total row.
 * Phone: one card per employee (name, gross, PAYE, net; RSSB behind "Details").
 */
export function PayrollTaxTable({
  groups,
  onRowClick,
  className,
}: {
  groups: PayrollTaxGroup[];
  onRowClick?: (row: PayrollTaxRow) => void;
  className?: string;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const all = groups.flatMap((g) => g.rows);
  const visible = (g: PayrollTaxGroup) =>
    g.collapseAfter !== undefined && !open[g.label]
      ? g.rows.slice(0, g.collapseAfter)
      : g.rows;
  const more = (g: PayrollTaxGroup) => g.rows.length - visible(g).length;
  const firstNames = (rows: PayrollTaxRow[]) =>
    rows
      .slice(0, 4)
      .map((r) => {
        const [f, l] = r.name.split(" ");
        return l ? `${f} ${l[0]}.` : f;
      })
      .join(", ") + (rows.length > 4 ? ", etc." : "");
  const moreButton = (g: PayrollTaxGroup, n: number) => (
    <button
      type="button"
      aria-expanded={false}
      onClick={() => setOpen((o) => ({ ...o, [g.label]: true }))}
      className="flex min-h-12 w-full items-center gap-3 px-4 py-2 text-left hover:bg-subtle"
    >
      <span className="flex-1">
        <span className="block text-sm text-ink">+ {n} more employees</span>
        <span className="block text-xs text-ink-4">
          {firstNames(g.rows.slice(g.rows.length - n))}
        </span>
      </span>
      <ChevronDownIcon aria-hidden className="size-4 text-ink-4" />
    </button>
  );
  const nameCell = (r: PayrollTaxRow) => (
    <>
      <span className="block font-medium text-ink">{r.name}</span>
      {r.warning ? (
        <span className="flex items-center gap-1 text-xs text-warning">
          <AlertTriangleIcon aria-hidden className="size-3" />
          {r.warning}
        </span>
      ) : null}
    </>
  );
  const num = "px-3 text-right tabular-nums whitespace-nowrap";
  return (
    <div
      className={cn(
        "overflow-hidden rounded-card border border-line bg-surface shadow-xs",
        className,
      )}
    >
      {/* Phone: cards */}
      <ul className="divide-y divide-divider md:hidden" aria-label="Employees">
        {groups.map((g) => (
          <Fragment key={g.label}>
            <li
              role="presentation"
              className="bg-sunken px-4 py-2 text-[11px] font-semibold tracking-wide text-ink-3 uppercase"
            >
              {g.label}
            </li>
            {visible(g).map((r) => (
              <li key={r.id} className="p-4">
                <div
                  role={onRowClick ? "button" : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  onKeyDown={
                    onRowClick
                      ? (e) =>
                          (e.key === "Enter" || e.key === " ") &&
                          (e.preventDefault(), onRowClick(r))
                      : undefined
                  }
                  className="flex flex-col gap-2"
                >
                  <div>{nameCell(r)}</div>
                  <dl className="grid grid-cols-3 gap-2 text-sm">
                    {(
                      [
                        ["Gross", r.gross],
                        ["PAYE", r.paye],
                        ["Net pay", r.net],
                      ] as const
                    ).map(([l, v]) => (
                      <div key={l}>
                        <dt className="text-xs text-ink-4">{l}</dt>
                        <dd className="font-medium">
                          <Money amount={v} />
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
                <details className="group mt-2 text-sm">
                  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1 text-[13px] font-medium text-brand-ink">
                    RSSB details
                    <ChevronDownIcon
                      aria-hidden
                      className="size-4 transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <dl className="grid grid-cols-3 gap-2">
                    <div>
                      <dt className="text-xs text-ink-4">Pension</dt>
                      <dd>
                        <StackedMoneyCell
                          showTags
                          employee={r.pensionEE}
                          employer={r.pensionER}
                          className="items-start"
                        />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-4">Maternity</dt>
                      <dd>
                        <StackedMoneyCell
                          showTags
                          employee={r.maternityEE}
                          employer={r.maternityER}
                          className="items-start"
                        />
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-ink-4">CBHI</dt>
                      <dd>
                        <Money amount={r.cbhi} />
                      </dd>
                    </div>
                  </dl>
                </details>
              </li>
            ))}
            {more(g) > 0 ? <li>{moreButton(g, more(g))}</li> : null}
          </Fragment>
        ))}
        <li className="flex items-center justify-between bg-subtle px-4 py-3 text-sm font-semibold">
          <span>Total ({all.length} employees)</span>
          <span className="text-right">
            <span className="block text-xs font-normal text-ink-4">
              Net pay
            </span>
            <Money amount={sumOf(all, "net")} />
          </span>
        </li>
      </ul>
      {/* Tablet and up: table */}
      <div className="overflow-x-auto max-md:hidden">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">PAYE and RSSB by employee</caption>
          <thead className="bg-sunken text-[12px] text-ink-4">
            <tr className="border-b border-line">
              <th
                scope="col"
                className="sticky left-0 z-[1] h-12 bg-sunken px-4 text-left font-medium"
              >
                Employee
              </th>
              <th scope="col" className={cn(num, "font-medium")}>
                Gross salary
              </th>
              <th scope="col" className={cn(num, "font-medium")}>
                PAYE
              </th>
              <th scope="col" className={cn(num, "font-medium")}>
                Pension
                <br />
                <span className="font-normal">(EE/ER)</span>
              </th>
              <th scope="col" className={cn(num, "font-medium")}>
                Maternity
                <br />
                <span className="font-normal">(EE/ER)</span>
              </th>
              <th scope="col" className={cn(num, "font-medium max-lg:hidden")}>
                CBHI
              </th>
              <th scope="col" className={cn(num, "pr-4 font-medium")}>
                Net pay
              </th>
            </tr>
          </thead>
          {groups.map((g) => (
            <tbody key={g.label} className="border-b border-line">
              <tr className="bg-subtle">
                <th
                  colSpan={7}
                  scope="rowgroup"
                  className="px-4 py-2 text-left text-[11px] font-semibold tracking-wide text-ink-3 uppercase"
                >
                  {g.label}
                </th>
              </tr>
              {visible(g).map((r) => (
                <tr
                  key={r.id}
                  onClick={onRowClick ? () => onRowClick(r) : undefined}
                  className={cn(
                    "border-t border-divider",
                    onRowClick && "cursor-pointer hover:bg-subtle",
                  )}
                >
                  <th
                    scope="row"
                    className="sticky left-0 z-[1] h-14 bg-surface px-4 text-left font-normal"
                  >
                    {onRowClick ? (
                      <button
                        type="button"
                        onClick={(e) => (e.stopPropagation(), onRowClick(r))}
                        className="text-left hover:underline"
                      >
                        {nameCell(r)}
                      </button>
                    ) : (
                      nameCell(r)
                    )}
                  </th>
                  <td className={num}>
                    <Money amount={r.gross} />
                  </td>
                  <td className={num}>
                    <Money amount={r.paye} />
                  </td>
                  <td className={num}>
                    <StackedMoneyCell
                      employee={r.pensionEE}
                      employer={r.pensionER}
                    />
                  </td>
                  <td className={num}>
                    <StackedMoneyCell
                      employee={r.maternityEE}
                      employer={r.maternityER}
                    />
                  </td>
                  <td className={cn(num, "max-lg:hidden")}>
                    <Money amount={r.cbhi} />
                  </td>
                  <td className={cn(num, "pr-4 font-medium")}>
                    <Money amount={r.net} />
                  </td>
                </tr>
              ))}
              {more(g) > 0 ? (
                <tr className="border-t border-divider">
                  <td colSpan={7} className="p-0">
                    {moreButton(g, more(g))}
                  </td>
                </tr>
              ) : null}
            </tbody>
          ))}
          <tfoot>
            <tr className="bg-subtle font-semibold">
              <th
                scope="row"
                className="sticky left-0 h-14 bg-subtle px-4 text-left"
              >
                TOTAL ({all.length} employees)
              </th>
              <td className={num}>
                <Money amount={sumOf(all, "gross")} />
              </td>
              <td className={num}>
                <Money amount={sumOf(all, "paye")} />
              </td>
              <td className={num}>
                <StackedMoneyCell
                  employee={sumOf(all, "pensionEE")}
                  employer={sumOf(all, "pensionER")}
                />
              </td>
              <td className={num}>
                <StackedMoneyCell
                  employee={sumOf(all, "maternityEE")}
                  employer={sumOf(all, "maternityER")}
                />
              </td>
              <td className={cn(num, "max-lg:hidden")}>
                <Money amount={sumOf(all, "cbhi")} />
              </td>
              <td className={cn(num, "pr-4")}>
                <Money amount={sumOf(all, "net")} />
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

/* ------------------------------------------------------ TaxBandsEditor */

const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;

/**
 * PAYE bands for a new version: lower (locked, follows the band above) · upper · rate. Past
 * versions are never edited; saving makes a new version from `effectiveFrom`. Shows a live
 * check: "PAYE on 1,200,000 = 324,000".
 */
export function TaxBandsEditor({
  bands,
  onChange,
  effectiveFrom,
  onEffectiveFromChange,
  readOnly,
  sampleGross = 1_200_000,
  className,
}: {
  bands: TaxBand[];
  onChange?: (bands: TaxBand[]) => void;
  effectiveFrom?: Date;
  onEffectiveFromChange?: (d: Date | undefined) => void;
  readOnly?: boolean;
  sampleGross?: number;
  className?: string;
}) {
  const id = useId();
  const issues = bandIssues(bands);
  const set = (i: number, patch: Partial<TaxBand>) => {
    const next = bands.map((b, j) => (j === i ? { ...b, ...patch } : b));
    // Keep bands contiguous: the next band starts where this one ends.
    if (patch.upper !== undefined && next[i + 1] && patch.upper !== null)
      next[i + 1] = { ...next[i + 1]!, lower: patch.upper };
    onChange?.(next);
  };
  const add = () => {
    const last = bands.at(-1);
    const start = last ? (last.upper ?? last.lower + 100_000) : 0;
    const closed =
      last && last.upper === null
        ? [...bands.slice(0, -1), { ...last, upper: start }]
        : bands;
    onChange?.([
      ...closed,
      { lower: start, upper: null, rate: last?.rate ?? 0 },
    ]);
  };
  const remove = (i: number) => {
    const next = bands.filter((_, j) => j !== i);
    if (next.length) next[next.length - 1] = { ...next.at(-1)!, upper: null };
    onChange?.(
      next.map((b, j) =>
        j > 0
          ? { ...b, lower: next[j - 1]!.upper ?? b.lower }
          : { ...b, lower: 0 },
      ),
    );
  };
  const ok = Object.keys(issues).length === 0;
  return (
    <div className={cn("@container flex flex-col gap-3", className)}>
      {!readOnly && onEffectiveFromChange ? (
        <div className="flex flex-col gap-1.5 text-sm @md:flex-row @md:items-center @md:gap-3">
          <span id={`${id}-from`} className="font-medium">
            Applies from
          </span>
          <DatePicker
            value={effectiveFrom}
            onChange={onEffectiveFromChange}
            min={now()}
          />
          <span className="text-xs text-ink-4">
            Earlier months keep the bands they were filed with.
          </span>
        </div>
      ) : null}
      <div
        role="table"
        aria-label="PAYE bands"
        className="flex flex-col divide-y divide-divider rounded-[12px] border border-line"
      >
        <div
          role="row"
          className="grid grid-cols-[1fr_1fr_5.5rem_2.75rem] gap-2 bg-sunken px-3 py-2 text-[12px] font-medium text-ink-4 max-@md:hidden"
        >
          <span role="columnheader">From (RWF)</span>
          <span role="columnheader">Up to (RWF)</span>
          <span role="columnheader">Rate</span>
          <span role="columnheader">
            <span className="sr-only">Actions</span>
          </span>
        </div>
        {bands.map((b, i) => (
          <div key={i} role="row" className="flex flex-col gap-1 px-3 py-2">
            <div className="grid grid-cols-2 items-center gap-2 @md:grid-cols-[1fr_1fr_5.5rem_2.75rem]">
              <span role="cell" className="text-sm text-ink-3 tabular-nums">
                <span className="text-xs text-ink-4 @md:hidden">From </span>
                {formatRWF(b.lower)}
              </span>
              <span role="cell">
                {readOnly || b.upper === null ? (
                  <span className="text-sm tabular-nums">
                    {b.upper === null ? "and above" : formatRWF(b.upper)}
                  </span>
                ) : (
                  <Input
                    inputMode="numeric"
                    aria-label={`Band ${i + 1} up to`}
                    aria-invalid={Boolean(issues[i]) || undefined}
                    value={b.upper}
                    onChange={(e) => {
                      const n = Number(e.target.value.replace(/\D/g, ""));
                      set(i, { upper: Number.isFinite(n) ? n : 0 });
                    }}
                    className="h-11 tabular-nums md:h-9"
                  />
                )}
              </span>
              <span role="cell">
                {readOnly ? (
                  <span className="text-sm tabular-nums">{pct(b.rate)}</span>
                ) : (
                  <span className="relative block">
                    <Input
                      inputMode="decimal"
                      aria-label={`Band ${i + 1} rate in percent`}
                      value={Math.round(b.rate * 1000) / 10}
                      onChange={(e) =>
                        set(i, {
                          rate:
                            Number(e.target.value.replace(/[^\d.]/g, "")) / 100,
                        })
                      }
                      className="h-11 pr-6 tabular-nums md:h-9"
                    />
                    <span
                      aria-hidden
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-xs text-ink-4"
                    >
                      %
                    </span>
                  </span>
                )}
              </span>
              <span role="cell" className="flex justify-end">
                {!readOnly && bands.length > 1 ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove band ${i + 1}`}
                    onClick={() => remove(i)}
                    className="max-md:size-11"
                  >
                    <Trash2Icon />
                  </Button>
                ) : null}
              </span>
            </div>
            {issues[i] ? (
              <span
                role="alert"
                className="flex items-center gap-1 text-xs text-danger"
              >
                <AlertTriangleIcon aria-hidden className="size-3" />
                {issues[i]}
              </span>
            ) : null}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!readOnly ? (
          <Button variant="outline" onClick={add} className="max-md:h-11">
            <PlusIcon />
            Add band
          </Button>
        ) : (
          <span />
        )}
        <p aria-live="polite" className="text-[13px] text-ink-3 tabular-nums">
          {ok ? (
            <>
              PAYE on {formatRWF(sampleGross)} gross ={" "}
              <span className="font-semibold text-ink">
                {formatRWF(bandTax(sampleGross, bands))}
              </span>
            </>
          ) : (
            "Fix the bands to see a sample"
          )}
        </p>
      </div>
    </div>
  );
}

/* ----------------------------------------------------- RateVersionTable */

export type RateVersion = {
  id: string;
  effectiveFrom: Date | string;
  effectiveTo?: Date | string;
  summary: ReactNode;
  changedBy?: string;
  status: "current" | "scheduled" | "past";
};

const versionBadge = {
  current: { variant: "success", label: "In use" },
  scheduled: { variant: "info", label: "Scheduled" },
  past: { variant: "neutral", label: "Past" },
} as const;

/** Versions of a rate (PAYE bands, RSSB, WHT): read-only history, newest first. */
export function RateVersionTable({
  versions,
  onView,
  className,
}: {
  versions: RateVersion[];
  onView?: (id: string) => void;
  className?: string;
}) {
  const period = (v: RateVersion) =>
    `${formatDate(v.effectiveFrom, "medium")} – ${v.effectiveTo ? formatDate(v.effectiveTo, "medium") : "now"}`;
  return (
    <ul
      className={cn(
        "divide-y divide-divider rounded-card border border-line bg-surface shadow-xs",
        className,
      )}
      aria-label="Rate versions"
    >
      {versions.map((v) => {
        const b = versionBadge[v.status];
        return (
          <li
            key={v.id}
            className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex flex-wrap items-center gap-2 text-sm font-medium tabular-nums">
                {period(v)}
                <Badge variant={b.variant}>{b.label}</Badge>
              </span>
              <span className="text-[13px] text-ink-3">{v.summary}</span>
              {v.changedBy ? (
                <span className="text-xs text-ink-4">Set by {v.changedBy}</span>
              ) : null}
            </div>
            {onView ? (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onView(v.id)}
                className="self-start max-md:h-11 sm:self-center"
              >
                View
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
