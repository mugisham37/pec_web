/** Errors and wire conversions shared by the demo and server data layers. No imports, so node:test can load it. */
export class ApiError extends Error {
  readonly code: "network" | "forbidden" | "not-found" | "invalid" | "conflict";
  constructor(message: string, code: ApiError["code"] = "network") {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }
}

const CODES: readonly ApiError["code"][] = ["network", "forbidden", "not-found", "invalid", "conflict"];
const OFFLINE = "The server didn't respond. Check your connection and try again.";

/** RFC 9457 problem+json (or anything else the wire returned) to ApiError. */
export function problemToError(body: unknown): ApiError {
  const p = body as { code?: ApiError["code"]; detail?: string; errors?: { message?: string }[] } | null | undefined;
  if (!p?.code || !CODES.includes(p.code)) return new ApiError(OFFLINE, "network");
  // The first field message says more than "Check the highlighted fields."
  return new ApiError(p.errors?.[0]?.message ?? p.detail ?? OFFLINE, p.code);
}

type Money<T> = T extends string ? number : T;
/**
 * Converts the named money fields of a server row from digit strings to numbers (null/undefined stay).
 * Call it at the API-function boundary: `rows.map((r) => toMoney(r, "amount", "vat"))`.
 */
export function toMoney<T extends object, K extends keyof T>(row: T, ...keys: K[]): { [P in keyof T]: P extends K ? Money<T[P]> : T[P] } {
  const out = { ...row } as Record<PropertyKey, unknown>;
  for (const k of keys) {
    const v = out[k];
    if (v === null || v === undefined) continue;
    const n = Number(v);
    if (v === "" || !Number.isSafeInteger(n)) throw new ApiError(`The server sent an invalid amount (${String(k)}).`, "invalid");
    out[k] = n;
  }
  return out as { [P in keyof T]: P extends K ? Money<T[P]> : T[P] };
}
