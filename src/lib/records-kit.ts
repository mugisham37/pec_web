/** Pure helpers behind the Q0 records / tax / import kit (tested in records-kit.test.ts). */

const TZ = "Africa/Kigali";
const dayFmt = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: TZ,
});
const keyFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }); // 2026-12-21

/** Whole days between two calendar dates in Kigali time. */
const dayKey = (d: Date) => Date.parse(keyFmt.format(d)) / 86_400_000;

/** Day group header in Kigali time: "Today · Monday 21 Dec 2026", "Yesterday · …", else the date. */
export function dayGroupLabel(value: Date | string | number, now: Date): string {
  const d = new Date(value);
  const diff = dayKey(now) - dayKey(d);
  const date = dayFmt.format(d).replace(",", "");
  if (diff === 0) return `Today · ${date}`;
  if (diff === 1) return `Yesterday · ${date}`;
  return date;
}

/** Consecutive runs of rows with the same group label (input order kept). */
export function groupRuns<T>(
  rows: readonly T[],
  label: (row: T) => string,
): { label: string; rows: T[] }[] {
  const out: { label: string; rows: T[] }[] = [];
  for (const row of rows) {
    const l = label(row);
    const last = out.at(-1);
    if (last && last.label === l) last.rows.push(row);
    else out.push({ label: l, rows: [row] });
  }
  return out;
}

export type SummaryAmount = { amount: number; estimate?: boolean };

/** Total to pay: estimates (late penalty) are shown but never added (plan-2 §7 S61). */
export function payableTotal(lines: readonly SummaryAmount[]): number {
  return lines.reduce((s, l) => (l.estimate ? s : s + l.amount), 0);
}

export type IssueSeverity = "error" | "warning" | "fixed";
const rank: Record<IssueSeverity | "ok", number> = {
  error: 0,
  warning: 1,
  fixed: 2,
  ok: 3,
};

/** Errors first, then warnings, then fixed, then clean rows; stable inside each level. */
export function sortByIssue<T>(
  rows: readonly T[],
  severity: (row: T) => IssueSeverity | undefined,
): T[] {
  return rows
    .map((r, i) => ({ r, i, k: rank[severity(r) ?? "ok"] }))
    .sort((a, b) => a.k - b.k || a.i - b.i)
    .map((x) => x.r);
}

export type TaxBand = { lower: number; upper: number | null; rate: number };

/**
 * Problems in a PAYE band table: first band starts at 0, each band starts where the previous
 * ends, only the last band is open-ended, rates are 0–1. Returns messages keyed by row index.
 */
export function bandIssues(bands: readonly TaxBand[]): Record<number, string> {
  const issues: Record<number, string> = {};
  bands.forEach((b, i) => {
    const prev = bands[i - 1];
    if (b.rate < 0 || b.rate > 1) issues[i] = "Rate must be between 0% and 100%";
    else if (i === 0 && b.lower !== 0) issues[i] = "The first band starts at 0";
    else if (prev && prev.upper !== b.lower)
      issues[i] = `Starts at ${prev.upper ?? "?"} where the band above ends`;
    else if (b.upper === null && i !== bands.length - 1)
      issues[i] = "Only the last band can have no upper limit";
    else if (b.upper !== null && b.upper <= b.lower)
      issues[i] = "Upper limit must be above the lower limit";
  });
  return issues;
}

/** PAYE for a gross salary under progressive bands (rounded to whole RWF). */
export function bandTax(gross: number, bands: readonly TaxBand[]): number {
  let tax = 0;
  for (const b of bands) {
    if (gross <= b.lower) break;
    const top = b.upper === null ? gross : Math.min(gross, b.upper);
    tax += (top - b.lower) * b.rate;
  }
  return Math.round(tax);
}
