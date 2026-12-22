/** Document number patterns (S57-b numbering): prefix · separator · year · padded sequence. Pure, no imports. */
export type YearToken = "YYYY" | "YY" | "none";
export type NumberPattern = { prefix: string; sep: "-" | "/" | ""; year: YearToken; pad: number };
export type PatternToken = { kind: "prefix" | "sep" | "year" | "seq"; text: string; example: string };

const yearText = (t: YearToken, year: number) => (t === "YYYY" ? String(year) : t === "YY" ? String(year % 100).padStart(2, "0") : "");

/** Pattern as tokens with their live example, e.g. [INV] [-] [YYYY→2026] [-] [0001→0119]. */
export function patternTokens(p: NumberPattern, next: number, year: number): PatternToken[] {
  const pad = Math.max(1, Math.min(8, Math.floor(p.pad)));
  const out: PatternToken[] = [];
  const prefix = p.prefix.trim().toUpperCase();
  if (prefix) out.push({ kind: "prefix", text: prefix, example: prefix });
  if (p.year !== "none") {
    if (out.length && p.sep) out.push({ kind: "sep", text: p.sep, example: p.sep });
    out.push({ kind: "year", text: p.year, example: yearText(p.year, year) });
  }
  if (out.length && p.sep) out.push({ kind: "sep", text: p.sep, example: p.sep });
  // Overflow never truncates: 9999 with pad 4 → 10000.
  out.push({ kind: "seq", text: "0".repeat(pad), example: String(Math.max(0, Math.floor(next))).padStart(pad, "0") });
  return out;
}

/** "INV-2026-0119". */
export function formatDocNumber(p: NumberPattern, next: number, year: number) {
  return patternTokens(p, next, year)
    .map((t) => t.example)
    .join("");
}
