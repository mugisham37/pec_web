import type { User } from "../domain/index.ts";
import { IS_API } from "./api/source.ts";

/**
 * Simulated sign-in rules (demo). Pure parts are unit-tested; the storage helpers keep
 * attempts, the 2-step "pre-auth" ticket, trusted devices and used links in the browser.
 * shortcut: all of this moves to pec_server (hashed passwords, TOTP, signed tokens) when it exists.
 */
export const DEMO_PASSWORD = "pec-demo-2026";
export const DEMO_OTP = "246810";
export const DEMO_BACKUP_CODES = ["7KQ2-M9XD", "P4RT-8ZNA"];
export const MAX_TRIES = 5;
export const LOCK_MS = 15 * 60_000;
export const PREAUTH_MS = 5 * 60_000;
export const TRUST_MS = 30 * 24 * 3_600_000;
export const RESET_TOKEN = "demo-reset-ok";
export const EXPIRED_TOKEN = "demo-reset-expired";
export const inviteToken = (u: Pick<User, "slug">) => `demo-invite-${u.slug}`;

export type Attempts = { count: number; lockedUntil?: number };

/** Lock end (ms) while locked, else undefined. */
export const lockedUntil = (a: Attempts | undefined, nowMs: number) =>
  a?.lockedUntil && a.lockedUntil > nowMs ? a.lockedUntil : undefined;

/** Counts one more failure; the fifth locks the account for 15 minutes. An expired lock starts over. */
export function afterFailure(a: Attempts | undefined, nowMs: number): Attempts {
  const prev = a?.lockedUntil && a.lockedUntil <= nowMs ? 0 : (a?.count ?? 0);
  const count = prev + 1;
  return count >= MAX_TRIES
    ? { count, lockedUntil: nowMs + LOCK_MS }
    : { count };
}
export const triesLeft = (a: Attempts | undefined) =>
  Math.max(0, MAX_TRIES - (a?.count ?? 0));

/** Only same-site paths survive `?next=` (no "//evil.com", no "https://…"). */
export function safeNext(next: string | null | undefined): string | undefined {
  if (
    !next ||
    !next.startsWith("/") ||
    next.startsWith("//") ||
    next.startsWith("/\\")
  )
    return undefined;
  if (
    next.startsWith("/sign-in") ||
    next.startsWith("/forgot-password") ||
    next.startsWith("/reset-password") ||
    next.startsWith("/invite")
  )
    return undefined;
  return next;
}

/** Where a role lands after sign-in: CEO and Finance get the company dashboard, everyone else My work. */
export const homeFor = (u: Pick<User, "role">) =>
  u.role === "ceo" || u.role === "finance-manager"
    ? "/dashboard"
    : u.role === "door-staff"
      ? "/events/check-in"
      : "/";

/** "al***@pec.rw": safer on shared screens. */
export function maskEmail(email: string): string {
  const [name = "", domain = ""] = email.split("@");
  return `${name.slice(0, 2)}***@${domain}`;
}

/** pec_server asks for 12 (see its password schema). */
const MIN_PASSWORD = IS_API ? 12 : 10;
export type PasswordRule = { id: string; label: string; ok: boolean };
/** S04 live rules: minimum length, upper and lower case, a number, not your email. */
export function passwordChecks(pw: string, email = ""): PasswordRule[] {
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  return [
    { id: "length", label: `At least ${MIN_PASSWORD} characters`, ok: pw.length >= MIN_PASSWORD },
    {
      id: "case",
      label: "Upper and lower case letters",
      ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw),
    },
    { id: "number", label: "At least one number", ok: /\d/.test(pw) },
    {
      id: "email",
      label: "Doesn't contain your email",
      ok: pw.length > 0 && (!local || !pw.toLowerCase().includes(local)),
    },
  ];
}

// ---- browser storage (no-ops on the server) ----

const ls = () => (typeof window === "undefined" ? null : window.localStorage);
const ss = () => (typeof window === "undefined" ? null : window.sessionStorage);
function readJson<T>(store: Storage | null, key: string, fallback: T): T {
  try {
    return (JSON.parse(store?.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}
const writeJson = (store: Storage | null, key: string, v: unknown) =>
  store?.setItem(key, JSON.stringify(v));

const ATTEMPTS = "pec:auth:attempts";
export const getAttempts = (email: string) =>
  readJson<Record<string, Attempts>>(ls(), ATTEMPTS, {})[email.toLowerCase()];
export function setAttempts(email: string, a: Attempts | undefined) {
  const all = readJson<Record<string, Attempts>>(ls(), ATTEMPTS, {});
  if (a) all[email.toLowerCase()] = a;
  else delete all[email.toLowerCase()];
  writeJson(ls(), ATTEMPTS, all);
}

export type PreAuth = {
  userId: string;
  email: string;
  next?: string;
  keep: boolean;
  expiresAt: number;
  fails: number;
};
const PREAUTH = "pec:auth:preauth";
export const getPreAuth = () => readJson<PreAuth | null>(ss(), PREAUTH, null);
export const setPreAuth = (p: PreAuth | null) =>
  p ? writeJson(ss(), PREAUTH, p) : ss()?.removeItem(PREAUTH);

const TRUSTED = "pec:auth:trusted";
export const isTrusted = (userId: string, nowMs: number) =>
  (readJson<Record<string, number>>(ls(), TRUSTED, {})[userId] ?? 0) > nowMs;
export function trustDevice(userId: string, nowMs: number) {
  writeJson(ls(), TRUSTED, {
    ...readJson<Record<string, number>>(ls(), TRUSTED, {}),
    [userId]: nowMs + TRUST_MS,
  });
}

const USED = "pec:auth:used";
export const usedCodes = () => readJson<string[]>(ls(), USED, []);
export const markUsed = (code: string) =>
  writeJson(ls(), USED, [...usedCodes(), code]);

const RESETS = "pec:auth:reset-requests";
/** Reset-link requests in the last 10 minutes (rate limit: 3). */
export function resetRequests(nowMs: number, add = false): number {
  const recent = readJson<number[]>(ss(), RESETS, []).filter(
    (t) => t > nowMs - 10 * 60_000,
  );
  if (add) recent.push(nowMs);
  writeJson(ss(), RESETS, recent);
  return recent.length;
}
const RESET_EMAIL = "pec:auth:reset-email";
export const getResetEmail = () => ls()?.getItem(RESET_EMAIL) ?? undefined;
export const setResetEmail = (email: string) =>
  ls()?.setItem(RESET_EMAIL, email);

export type Onboarding = {
  welcomeSeenAt?: string;
  profileDone?: boolean;
  checklistHidden?: boolean;
};
const onboardingKey = (userId: string) => `pec:onboarding:${userId}`;
export const getOnboarding = (userId: string) =>
  readJson<Onboarding>(ls(), onboardingKey(userId), {});
export const setOnboarding = (userId: string, patch: Onboarding) =>
  writeJson(ls(), onboardingKey(userId), {
    ...getOnboarding(userId),
    ...patch,
  });
