import type { User } from "../../domain/index.ts";
import {
  afterFailure,
  DEMO_BACKUP_CODES,
  DEMO_OTP,
  DEMO_PASSWORD,
  getAttempts,
  getPreAuth,
  getResetEmail,
  inviteToken,
  isTrusted,
  lockedUntil,
  markUsed,
  maskEmail,
  PREAUTH_MS,
  RESET_TOKEN,
  resetRequests,
  safeNext,
  setAttempts,
  setPreAuth,
  setResetEmail,
  triesLeft,
  trustDevice,
  usedCodes,
} from "../auth.ts";
import { nowIso } from "../clock.ts";
import { getDb, insert, update } from "../db.ts";
import { startPageFor } from "../start-page.ts";
import { endSession, startSession } from "../session.ts";
import { ApiError, audit, newId, request } from "./client.ts";

const MFA_ON = false;

export type SignInResult =
  | { status: "ok"; to: string }
  | { status: "verify" }
  | { status: "invalid"; triesLeft: number }
  | { status: "locked"; until: number }
  | { status: "deactivated" }
  | { status: "invited"; token: string };

const findUser = (email: string) =>
  getDb().users.find(
    (u) => u.email.toLowerCase() === email.trim().toLowerCase(),
  );
const logLogin = (u: User, success: boolean) =>
  insert("loginEvents", {
    id: newId("log"),
    createdAt: nowIso(),
    userId: u.id,
    at: nowIso(),
    ip: "127.0.0.1",
    device: navigator.userAgent.includes("Mobile")
      ? "Phone browser"
      : "Desktop browser",
    success,
  });

function finish(
  u: User,
  keep: boolean,
  next?: string,
): { status: "ok"; to: string } {
  setAttempts(u.email, undefined);
  setPreAuth(null);
  startSession(u.id, keep);
  logLogin(u, true);
  update("users", u.id, { lastLoginAt: nowIso() });
  return { status: "ok", to: safeNext(next) ?? startPageFor(getDb(), u) };
}

/** Email + password. Unknown emails fail exactly like wrong passwords (no account enumeration). */
export const signIn = (
  email: string,
  password: string,
  keep: boolean,
  next?: string,
) =>
  request<SignInResult>(() => {
    const key = email.trim().toLowerCase();
    const until = lockedUntil(getAttempts(key), Date.now());
    if (until) return { status: "locked", until };
    const u = findUser(key);
    if (!u || password !== DEMO_PASSWORD) {
      const a = afterFailure(getAttempts(key), Date.now());
      setAttempts(key, a);
      if (u) logLogin(u, false);
      return a.lockedUntil
        ? { status: "locked", until: a.lockedUntil }
        : { status: "invalid", triesLeft: triesLeft(a) };
    }
    if (u.status === "suspended") return { status: "deactivated" };
    if (u.status === "invited")
      return { status: "invited", token: inviteToken(u) };
    // shortcut: 2-step sign-in switched off for local testing, set MFA_ON = true before release
    if (MFA_ON && u.mfa && !isTrusted(u.id, Date.now())) {
      setPreAuth({
        userId: u.id,
        email: u.email,
        next: safeNext(next),
        keep,
        expiresAt: Date.now() + PREAUTH_MS,
        fails: 0,
      });
      return { status: "verify" };
    }
    return finish(u, keep, next);
  });

export type VerifyResult =
  | { status: "ok"; to: string; backupLeft?: number }
  | { status: "invalid"; triesLeft?: number }
  | { status: "locked" }
  | { status: "expired" };

/** 6-digit code (or a backup code) for the pending sign-in. Five wrong codes lock the account. */
export const verifyCode = (code: string, trust: boolean, backup = false) =>
  request<VerifyResult>(() => {
    const p = getPreAuth();
    if (!p || p.expiresAt < Date.now()) {
      setPreAuth(null);
      return { status: "expired" };
    }
    const u = getDb().users.find((x) => x.id === p.userId);
    if (!u) return { status: "expired" };
    const clean = code.trim().toUpperCase();
    const ok = backup
      ? DEMO_BACKUP_CODES.includes(clean) && !usedCodes().includes(clean)
      : clean === DEMO_OTP;
    if (!ok) {
      const fails = p.fails + 1;
      if (fails >= 5) {
        setPreAuth(null);
        setAttempts(u.email, {
          count: 5,
          lockedUntil: Date.now() + 15 * 60_000,
        });
        return { status: "locked" };
      }
      setPreAuth({ ...p, fails });
      return { status: "invalid", triesLeft: 5 - fails };
    }
    if (backup) markUsed(clean);
    if (trust) trustDevice(u.id, Date.now());
    const done = finish(u, p.keep, p.next);
    return backup
      ? {
          ...done,
          backupLeft: DEMO_BACKUP_CODES.filter((c) => !usedCodes().includes(c))
            .length,
        }
      : done;
  });

/** Always "sent" (non-enumerating). Rate limited to 3 requests per 10 minutes. */
export const requestPasswordReset = (email: string) =>
  request(() => {
    if (resetRequests(Date.now()) >= 3)
      throw new ApiError(
        "Too many requests. Try again in 10 minutes.",
        "conflict",
      );
    resetRequests(Date.now(), true);
    setResetEmail(email.trim().toLowerCase());
    return { token: RESET_TOKEN };
  });

export type TokenInfo =
  { status: "valid"; email: string; user?: User } | { status: "expired" };
export const checkResetToken = (token: string) =>
  request<TokenInfo>(() => {
    // EXPIRED_TOKEN (and anything unknown) is treated as expired.
    if (token !== RESET_TOKEN || usedCodes().includes(token))
      return { status: "expired" };
    const email = getResetEmail() ?? "aline.mukamana@pec.rw";
    return { status: "valid", email, user: findUser(email) };
  });

export const resetPassword = (token: string, password: string) =>
  request(() => {
    if (token !== RESET_TOKEN || usedCodes().includes(token))
      throw new ApiError(
        "This link has expired or was already used.",
        "conflict",
      );
    if (password.length < 10)
      throw new ApiError("Use at least 10 characters.", "invalid");
    markUsed(token);
    const u = findUser(getResetEmail() ?? "");
    if (u) setAttempts(u.email, undefined);
    // shortcut: the demo keeps the shared demo password; pec_server stores the new hash.
  });

export type InviteInfo =
  { status: "valid"; user: User; inviter?: User } | { status: "expired" };
export const checkInvite = (token: string) =>
  request<InviteInfo>(() => {
    const db = getDb();
    const user = db.users.find((u) => inviteToken(u) === token);
    if (!user || user.status !== "invited" || usedCodes().includes(token))
      return { status: "expired" };
    return {
      status: "valid",
      user,
      inviter: db.users.find((u) => u.id === user.managerId),
    };
  });

/** Activates the invited user, signs them in and returns where to go (welcome on My work). */
export const acceptInvite = (
  token: string,
  input: { name: string; phone: string; password: string },
) =>
  request(() => {
    const user = getDb().users.find((u) => inviteToken(u) === token);
    if (!user || user.status !== "invited")
      throw new ApiError(
        "This invite has expired or was already used.",
        "conflict",
      );
    if (input.name.trim().length < 2)
      throw new ApiError("Enter your full name.", "invalid");
    if (input.password.length < 10)
      throw new ApiError("Use at least 10 characters.", "invalid");
    markUsed(token);
    update("users", user.id, {
      name: input.name.trim(),
      phone: input.phone.trim(),
      status: "active",
      lastLoginAt: nowIso(),
    });
    startSession(user.id, false);
    audit({
      action: "update",
      entity: { type: "user", id: user.id },
      entityRef: user.email,
      summary: "Accepted the invite and set a password",
    });
    return { to: "/?welcome=1" };
  });

export function signOut() {
  setPreAuth(null);
  endSession();
}

/** The pending 2-step sign-in, if any (for the verify page header). */
export const pendingSignIn = () =>
  request(() => {
    const p = getPreAuth();
    return p && p.expiresAt > Date.now() ? { email: maskEmail(p.email) } : null;
  });
