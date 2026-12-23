import type { User } from "../domain/index.ts";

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
const MIN_PASSWORD = 12;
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

// ---- browser storage (no-op on the server) ----

const ls = () => (typeof window === "undefined" ? null : window.localStorage);
function readJson<T>(store: Storage | null, key: string, fallback: T): T {
  try {
    return (JSON.parse(store?.getItem(key) ?? "null") as T) ?? fallback;
  } catch {
    return fallback;
  }
}
const writeJson = (store: Storage | null, key: string, v: unknown) =>
  store?.setItem(key, JSON.stringify(v));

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
