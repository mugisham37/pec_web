/** Data source switch. "demo" (default) until every module is wired, then "api". Inlined at build time. */
export const IS_API = process.env.NEXT_PUBLIC_DATA_SOURCE === "api";
/** `remote` must export everything `demo` does, with the same signatures (the compiler checks it). */
export const pick = <T extends object>(demo: T, remote: T): T => (IS_API ? remote : demo);
