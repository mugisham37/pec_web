/** Pure helpers behind `useDirtyForm`: which fields changed and how to say it. No imports. */
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Keys whose value differs from the saved copy, in the saved copy's key order. */
export function changedKeys<T extends Record<string, unknown>>(saved: T, draft: T): (keyof T & string)[] {
  const keys = new Set([...Object.keys(saved), ...Object.keys(draft)]);
  return [...keys].filter((k) => !same(saved[k], draft[k])) as (keyof T & string)[];
}

/** "1 unsaved change · Phone number" / "3 unsaved changes · Phone, Email and 1 more". Empty when nothing changed. */
export function changeSummary(labels: string[], max = 2) {
  const n = labels.length;
  if (!n) return "";
  const head = `${n} unsaved change${n === 1 ? "" : "s"}`;
  const shown = labels.slice(0, max);
  const rest = n - shown.length;
  const list = rest > 0 ? `${shown.join(", ")} and ${rest} more` : shown.length > 1 ? `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}` : shown[0];
  return `${head} · ${list}`;
}
