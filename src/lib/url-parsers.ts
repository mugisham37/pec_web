/** Pure parse/serialize pairs for URL query state. `null` from parse means "use the default". */
export type Parser<T> = { parse: (raw: string) => T | null; serialize: (value: T) => string };

export const parseAsString: Parser<string> = { parse: (s) => s, serialize: (s) => s };
export const parseAsInteger: Parser<number> = {
  parse: (s) => (/^-?\d+$/.test(s) ? Number(s) : null),
  serialize: (n) => String(Math.trunc(n)),
};
export const parseAsBoolean: Parser<boolean> = {
  parse: (s) => (s === "1" || s === "true" ? true : s === "0" || s === "false" ? false : null),
  serialize: (b) => (b ? "1" : "0"),
};
export function parseAsEnum<const T extends string>(values: readonly T[]): Parser<T> {
  return { parse: (s) => ((values as readonly string[]).includes(s) ? (s as T) : null), serialize: (v) => v };
}
/** Comma-separated list; items are URL-encoded by URLSearchParams. */
export function parseAsArrayOf<T>(item: Parser<T>): Parser<T[]> {
  return {
    parse: (s) => (s === "" ? [] : s.split(",").map(item.parse).filter((x): x is T => x !== null)),
    serialize: (xs) => xs.map(item.serialize).join(","),
  };
}
/** "2026-12" style month period. */
export const parseAsPeriod: Parser<string> = { parse: (s) => (/^\d{4}-(0[1-9]|1[0-2])$/.test(s) ? s : null), serialize: (s) => s };

/** Returns the next query string with `key` set, or removed when it equals the default. */
export function withParam(search: string, key: string, value: string | null): string {
  const params = new URLSearchParams(search);
  if (value === null) params.delete(key);
  else params.set(key, value);
  const s = params.toString();
  return s ? `?${s}` : "";
}
