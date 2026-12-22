import type { AuditEvent, User } from "../../domain/index.ts";
import {
  check,
  type Action,
  type CanContext,
  type Module,
} from "../../domain/permissions.ts";
import { nowIso } from "../clock.ts";
import { chainHead, sealAudit } from "../../domain/audit.ts";
import { getDb, insert } from "../db.ts";
import { getSessionUserId } from "../session.ts";

export const LATENCY_MS = 300;
/** localStorage flag: "1" fails every call, "0.2" fails 20%. Dev only; off by default. */
export const FAIL_FLAG = "pec:fail";

export class ApiError extends Error {
  readonly code: "network" | "forbidden" | "not-found" | "invalid" | "conflict";
  constructor(message: string, code: ApiError["code"] = "network") {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }
}

function failureRate(): number {
  if (process.env.NODE_ENV === "production" || typeof window === "undefined")
    return 0;
  const raw = localStorage.getItem(FAIL_FLAG);
  if (!raw) return 0;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 1;
}

/** Simulated round trip: ~300 ms latency and optional injected failure. */
export async function request<T>(fn: () => T): Promise<T> {
  // Tests skip the fake network wait (node --test sets NODE_TEST_CONTEXT); the app keeps it.
  const wait = process.env.NODE_TEST_CONTEXT
    ? 0
    : LATENCY_MS * (0.7 + Math.random() * 0.6);
  await new Promise((r) => setTimeout(r, wait));
  if (Math.random() < failureRate())
    throw new ApiError(
      "The server didn't respond. Check your connection and try again.",
    );
  return fn();
}

/** The signed-in user, or a forbidden error. */
export function actor(): User {
  const user = getDb().users.find((u) => u.id === getSessionUserId());
  if (!user)
    throw new ApiError("You're signed out. Sign in again.", "forbidden");
  return user;
}

const DENIAL_TEXT: Record<string, string> = {
  inactive: "Your account isn't active.",
  expired: "Your access has ended.",
  "no-access": "You don't have access to do this.",
  "read-only": "You can only view this.",
  "not-owner": "You can only change your own records.",
  "other-department": "This belongs to another department.",
  "over-limit": "This is above your approval limit.",
  "self-approval": "You can't approve your own request.",
};
/** Throws a forbidden ApiError unless the current user may act. */
export function authorize(
  module: Module,
  action: Action,
  ctx?: CanContext,
): User {
  const user = actor();
  const r = check(user, module, action, ctx);
  if (!r.ok)
    throw new ApiError(
      DENIAL_TEXT[r.reason] ?? DENIAL_TEXT["no-access"],
      "forbidden",
    );
  return user;
}

export function notFound(what: string): never {
  throw new ApiError(
    `${what} wasn't found. It may have been deleted.`,
    "not-found",
  );
}

let seq = 0;
/** Client-side id for new records. */
export const newId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}${(seq++).toString(36)}`;

type AuditExtra = Partial<
  Pick<
    AuditEvent,
    | "diff"
    | "module"
    | "risk"
    | "before"
    | "after"
    | "reason"
    | "affects"
    | "onBehalfOf"
  >
>;
/** Appends one event to the hash chain (append-only: no update/delete helper exists). */
export function audit(
  e: Pick<AuditEvent, "action" | "entity" | "entityRef" | "summary"> &
    AuditExtra,
) {
  const at = nowIso();
  const event: AuditEvent = {
    id: newId("aud"),
    createdAt: at,
    actorId: actor().id,
    at,
    ip: "127.0.0.1",
    device: "This browser",
    ...e,
  };
  insert("auditEvents", sealAudit(event, chainHead(getDb().auditEvents)));
}
