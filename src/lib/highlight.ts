/** One piece of text, marked when it matched a query word. */
export type HighlightPart = { text: string; match: boolean };

/**
 * Splits `text` into matched / unmatched parts for every word in `query` (case-insensitive,
 * overlapping matches merged). Pure, so the Highlight atom never needs innerHTML.
 */
export function highlightParts(text: string, query: string): HighlightPart[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!text) return [];
  if (words.length === 0) return [{ text, match: false }];
  const lower = text.toLowerCase();
  const ranges: [number, number][] = [];
  for (const w of words) {
    for (let i = lower.indexOf(w); i !== -1; i = lower.indexOf(w, i + 1)) {
      ranges.push([i, i + w.length]);
    }
  }
  if (ranges.length === 0) return [{ text, match: false }];
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const r of ranges) {
    const last = merged.at(-1);
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  const parts: HighlightPart[] = [];
  let at = 0;
  for (const [s, e] of merged) {
    if (s > at) parts.push({ text: text.slice(at, s), match: false });
    parts.push({ text: text.slice(s, e), match: true });
    at = e;
  }
  if (at < text.length) parts.push({ text: text.slice(at), match: false });
  return parts;
}
