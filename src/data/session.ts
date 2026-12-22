/**
 * Who is signed in (demo). Set by the sign-in flow (or the dev "View as" menu), cleared by Sign out.
 * shortcut: localStorage session, checked client-side; pec_server replaces it with an httpOnly cookie + proxy.ts guard.
 */
const KEY = "pec:session";
const HOUR = 3_600_000;
/** Without "Keep me signed in" a session lasts a working day. */
export const SHORT_SESSION_MS = 12 * HOUR;
export const LONG_SESSION_MS = 7 * 24 * HOUR;
const listeners = new Set<() => void>();

type Stored = { userId: string; expiresAt: number };
function read(): Stored | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as Stored | null;
    return s && typeof s.userId === "string" && s.expiresAt > Date.now()
      ? s
      : null;
  } catch {
    return null;
  }
}

/** Signed-in user id, or null when signed out / expired. */
export function getSessionUserId(): string | null {
  if (typeof window === "undefined") return null;
  return read()?.userId ?? null;
}
/** During SSR and hydration the session is unknown (undefined), so pages render a neutral frame. */
export const getServerSessionUserId = (): string | null | undefined =>
  undefined;

export function subscribeSession(fn: () => void) {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => e.key === KEY && fn();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}
const emit = () => {
  for (const fn of listeners) fn();
};

export function startSession(userId: string, keep = false) {
  sessionStorage.removeItem("pec:signed-out");
  localStorage.setItem(
    KEY,
    JSON.stringify({
      userId,
      expiresAt: Date.now() + (keep ? LONG_SESSION_MS : SHORT_SESSION_MS),
    } satisfies Stored),
  );
  emit();
}
export function endSession() {
  localStorage.removeItem(KEY);
  emit();
}
/** Dev only: act as another user, keeping the current session length. */
export function setViewAs(userId: string) {
  const cur = read();
  localStorage.setItem(
    KEY,
    JSON.stringify({
      userId,
      expiresAt: cur?.expiresAt ?? Date.now() + SHORT_SESSION_MS,
    } satisfies Stored),
  );
  emit();
}
