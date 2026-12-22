/**
 * S58 self-service: my details, password, backup codes, sessions, notification and display
 * preferences, out-of-office delegation, my activity. Only the signed-in user's own records.
 */
import type { AuditEvent, Session, User } from "../../domain/index.ts";
import { visibleAuditEvents } from "../../domain/audit.ts";
import { lowerLimit } from "../../domain/delegation.ts";
import { can } from "../../domain/permissions.ts";
import { approvalLimit } from "../../domain/rules.ts";
import {
  defaultPreferences,
  LOCKED_NOTIFICATION_EVENTS,
  type NotificationEvent,
  type UserPreferences,
} from "../../domain/settings.ts";
import { DEMO_OTP, DEMO_PASSWORD, passwordChecks } from "../auth.ts";
import { nowIso, today } from "../clock.ts";
import { getDb, mutate, type DB } from "../db.ts";
import { actor, ApiError, audit, newId, request } from "./client.ts";

/* ------------------------------------------------------------------ preferences */

export function preferencesOf(
  db: Pick<DB, "preferences">,
  user: Pick<User, "id" | "role">,
): UserPreferences {
  return (
    db.preferences.find((p) => p.userId === user.id) ??
    defaultPreferences(user, nowIso())
  );
}
function savePrefs(
  user: User,
  recipe: (p: UserPreferences) => UserPreferences,
) {
  const next = { ...recipe(preferencesOf(getDb(), user)), updatedAt: nowIso() };
  mutate((d) => ({
    preferences: d.preferences.some((p) => p.userId === user.id)
      ? d.preferences.map((p) => (p.userId === user.id ? next : p))
      : [...d.preferences, next],
  }));
  return next;
}
const me = () => actor();
const selfEntity = (u: User) => ({
  entity: { type: "user", id: u.id },
  entityRef: u.email,
  module: "users",
});

export const getMyPreferences = () =>
  request(() => preferencesOf(getDb(), me()));

/* ------------------------------------------------------------------ details */

export type MyDetails = { name: string; phone: string };
export function detailsErrors(
  v: MyDetails,
): Partial<Record<keyof MyDetails, string>> {
  const e: Partial<Record<keyof MyDetails, string>> = {};
  if (v.name.trim().split(/\s+/).length < 2)
    e.name = "Enter your first and last name";
  if (!/^\+250 ?7\d{2} ?\d{3} ?\d{3}$/.test(v.phone.trim()))
    e.phone = "Phone must be +250 7XX XXX XXX";
  return e;
}
export const updateMyDetails = (input: MyDetails) =>
  request(() => {
    const u = me();
    const first = Object.values(detailsErrors(input))[0];
    if (first) throw new ApiError(first, "invalid");
    const next = {
      name: input.name.trim().replace(/\s+/g, " "),
      phone: input.phone.trim(),
    };
    const changed = (["name", "phone"] as const).filter(
      (k) => u[k] !== next[k],
    );
    if (!changed.length) return u;
    mutate((d) => ({
      users: d.users.map((x) => (x.id === u.id ? { ...x, ...next } : x)),
    }));
    audit({
      action: "update",
      risk: "low",
      ...selfEntity(u),
      summary: "Updated my profile",
      diff: Object.fromEntries(changed.map((k) => [k, [u[k], next[k]]])),
    });
    return { ...u, ...next };
  });

/* ------------------------------------------------------------------ password + 2-step */

/** Why the new password can't be used, or undefined. */
export function newPasswordError(
  current: string,
  next: string,
  confirm: string,
  email: string,
): string | undefined {
  const failed = passwordChecks(next, email).find((r) => !r.ok);
  if (failed) return failed.label;
  if (next === current) return "Pick a password you haven't used here";
  if (next !== confirm) return "The two passwords don't match";
}

/** Signs out every other session too (stated in the modal). Returns how many were signed out. */
export const changePassword = (
  current: string,
  next: string,
  confirm: string,
) =>
  request(() => {
    const u = me();
    if (current !== DEMO_PASSWORD)
      throw new ApiError("Current password is wrong", "invalid");
    const bad = newPasswordError(current, next, confirm, u.email);
    if (bad) throw new ApiError(bad, "invalid");
    // shortcut: the demo keeps the shared demo password so every account still signs in; pec_server stores the new hash.
    savePrefs(u, (p) => ({
      ...p,
      security: { ...p.security, passwordChangedAt: nowIso() },
    }));
    const others = mySessions(getDb(), u.id).filter((s) => !s.current);
    if (others.length)
      mutate((d) => ({
        sessions: d.sessions.filter((s) => !others.some((o) => o.id === s.id)),
      }));
    audit({
      action: "update",
      risk: "high",
      ...selfEntity(u),
      summary: "Changed password",
      reason: others.length
        ? `Signed out ${others.length} other session${others.length === 1 ? "" : "s"}`
        : undefined,
    });
    return others.length;
  });

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCodes(n = 8): string[] {
  const pick = () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return Array.from(
    { length: n },
    () =>
      `${Array.from({ length: 4 }, pick).join("")}-${Array.from({ length: 4 }, pick).join("")}`,
  );
}
/** Backup codes left (unused). The seed has none stored: everyone starts with 8. */
export const backupCodesLeft = (p: UserPreferences) =>
  p.security?.backupCodes?.length ?? 8;

/** Re-auth with the 6-digit code, then show (or regenerate) the codes. Regenerating stops the old ones. */
export const revealBackupCodes = (otp: string, regenerate = false) =>
  request(() => {
    const u = me();
    if (otp.trim() !== DEMO_OTP)
      throw new ApiError(
        "That code didn't work. Use the newest code from your app.",
        "invalid",
      );
    const p = preferencesOf(getDb(), u);
    const codes =
      !regenerate && p.security?.backupCodes?.length
        ? p.security.backupCodes
        : makeCodes();
    savePrefs(u, (x) => ({
      ...x,
      security: { ...x.security, backupCodes: codes },
    }));
    audit({
      action: regenerate ? "update" : "view",
      risk: regenerate ? "high" : "medium",
      ...selfEntity(u),
      summary: regenerate ? "Made new backup codes" : "Viewed backup codes",
    });
    return codes;
  });

/* ------------------------------------------------------------------ sessions */

/** My sessions; the one this browser uses is the flagged one, else the newest. */
export function mySessions(
  db: Pick<DB, "sessions">,
  userId: string,
): Session[] {
  const rows = db.sessions
    .filter((s) => s.userId === userId)
    .sort((a, b) => b.lastSeenAt.localeCompare(a.lastSeenAt));
  const current = rows.find((s) => s.current) ?? rows[0];
  return rows.map((s) => ({ ...s, current: s.id === current?.id }));
}
export const listMySessions = () => request(() => mySessions(getDb(), me().id));

export const signOutSession = (id: string) =>
  request(() => {
    const u = me();
    const s = mySessions(getDb(), u.id).find((x) => x.id === id);
    if (!s) throw new ApiError("That session has already ended.", "not-found");
    if (s.current)
      throw new ApiError(
        "Use Sign out in the menu to end this session.",
        "invalid",
      );
    mutate((d) => ({ sessions: d.sessions.filter((x) => x.id !== id) }));
    audit({
      action: "update",
      risk: "medium",
      module: "users",
      entity: { type: "session", id },
      entityRef: s.device,
      summary: `Signed out ${s.device}`,
    });
    return s;
  });

export const signOutOtherSessions = () =>
  request(() => {
    const u = me();
    const others = mySessions(getDb(), u.id).filter((s) => !s.current);
    mutate((d) => ({
      sessions: d.sessions.filter((s) => !others.some((o) => o.id === s.id)),
    }));
    if (others.length)
      audit({
        action: "update",
        risk: "medium",
        ...selfEntity(u),
        summary: `Signed out of ${others.length} other session${others.length === 1 ? "" : "s"}`,
      });
    return others.length;
  });

/** Trusted devices: stop trusting one (it'll need the 2-step code next time). */
export const untrustSession = (id: string) =>
  request(() => {
    const u = me();
    const s = mySessions(getDb(), u.id).find((x) => x.id === id);
    if (!s)
      throw new ApiError(
        "That device isn't in your list any more.",
        "not-found",
      );
    mutate((d) => ({
      sessions: d.sessions.map((x) =>
        x.id === id ? { ...x, trusted: false } : x,
      ),
    }));
    audit({
      action: "update",
      risk: "medium",
      module: "users",
      entity: { type: "session", id },
      entityRef: s.device,
      summary: `Stopped trusting ${s.device}`,
    });
  });

/* ------------------------------------------------------------------ notifications + display */

export type DisplayPrefs = UserPreferences["display"];
/** Start pages anyone may pick, filtered by what the role can open. */
export function startPages(user: User): { value: string; label: string }[] {
  const all = [
    { value: "/", label: "My work" },
    {
      value: "/dashboard",
      label: "Company dashboard",
      ok:
        can(user, "reports", "view") &&
        ["ceo", "finance-manager", "auditor"].includes(user.role),
    },
    {
      value: "/approvals",
      label: "Approvals",
      ok: can(user, "approvals", "view"),
    },
    {
      value: "/requisitions",
      label: "Requests",
      ok: can(user, "requisitions", "view"),
    },
    {
      value: "/finance",
      label: "Finance overview",
      ok: can(user, "transactions", "view"),
    },
    {
      value: "/real-estate",
      label: "Real estate",
      ok: can(user, "real-estate", "view"),
    },
    { value: "/events", label: "Events", ok: can(user, "events", "view") },
    {
      value: "/ecommerce",
      label: "E-commerce",
      ok: can(user, "ecommerce", "view"),
    },
  ];
  return all
    .filter((p) => p.ok !== false)
    .map(({ value, label }) => ({ value, label }));
}
export const saveDisplay = (input: DisplayPrefs) =>
  request(() => {
    const u = me();
    if (!startPages(u).some((p) => p.value === input.startPage))
      throw new ApiError("Pick a start page you can open", "invalid");
    const before = preferencesOf(getDb(), u).display;
    const changed = (Object.keys(input) as (keyof DisplayPrefs)[]).filter(
      (k) => before[k] !== input[k],
    );
    const p = savePrefs(u, (x) => ({ ...x, display: input }));
    if (changed.length)
      audit({
        action: "update",
        risk: "low",
        ...selfEntity(u),
        summary: "Changed display settings",
        diff: Object.fromEntries(
          changed.map((k) => [k, [before[k], input[k]]]),
        ),
      });
    return p;
  });

/* ------------------------------------------------------------------ out of office */

const limitOf = (u: User) =>
  u.approvalLimit !== undefined ? u.approvalLimit : approvalLimit(u.role);
const ROLE_NAMES: Partial<Record<User["role"], string>> = {
  ceo: "CEO",
  "finance-manager": "Finance manager",
  accountant: "Accountant",
  "department-manager": "Dept manager",
  "system-admin": "System admin",
};

export type DelegateChoice = {
  id: string;
  name: string;
  role: string;
  /** The lower of the two limits: null = no limit, undefined/0 = can't approve. */
  limit: number | null | undefined;
  /** Delegate's own limit is lower than mine (or none): warn, still allowed. */
  lower: boolean;
  disabledReason?: string;
};

/** Who can stand in for `from`: active colleagues, not door staff, not themselves away. */
export function delegateChoices(
  db: Pick<DB, "users" | "preferences">,
  from: User,
  on: string = today(),
): DelegateChoice[] {
  const mine = limitOf(from);
  return db.users
    .filter(
      (u) =>
        u.id !== from.id &&
        u.status === "active" &&
        !["door-staff", "department-staff", "auditor"].includes(u.role),
    )
    .filter(
      (u) =>
        from.role !== "department-manager" ||
        u.department === from.department ||
        ["ceo", "finance-manager"].includes(u.role),
    )
    .map((u) => {
      const theirs = limitOf(u);
      const limit = lowerLimit(mine, theirs ?? 0);
      const away = db.preferences.find((p) => p.userId === u.id)?.outOfOffice;
      return {
        id: u.id,
        name: u.name,
        role: ROLE_NAMES[u.role] ?? u.title,
        limit,
        lower:
          theirs === undefined ||
          theirs === 0 ||
          (mine !== undefined &&
            (mine === null
              ? theirs !== null
              : theirs !== null && theirs < mine)),
        disabledReason:
          away && away.to >= on ? `away until ${away.to}` : undefined,
      };
    })
    .sort(
      (a, b) =>
        Number(a.lower) - Number(b.lower) || a.name.localeCompare(b.name),
    );
}

export type OutOfOfficeInput = {
  from: string;
  to: string;
  delegateId: string;
  notifyRequesters: boolean;
} | null;
/** Saves (or clears with null) my out-of-office window and keeps db.delegations in step. */
export const saveOutOfOffice = (input: OutOfOfficeInput) =>
  request(() => {
    const u = me();
    if (!can(u, "approvals", "approve") && input)
      throw new ApiError(
        "You don't approve anything, so there's nothing to hand over.",
        "invalid",
      );
    if (input) {
      if (input.from < today())
        throw new ApiError("Pick a date from today", "invalid");
      if (input.to < input.from)
        throw new ApiError("End date must be after start", "invalid");
      if (input.delegateId === u.id)
        throw new ApiError("You can't delegate to yourself", "invalid");
      const pick = delegateChoices(getDb(), u, input.from).find(
        (d) => d.id === input.delegateId,
      );
      if (!pick)
        throw new ApiError("Choose someone who can approve", "invalid");
      if (pick.disabledReason)
        throw new ApiError(
          `${pick.name} is ${pick.disabledReason}`,
          "conflict",
        );
    }
    const before = preferencesOf(getDb(), u).outOfOffice;
    savePrefs(u, (p) => ({
      ...p,
      outOfOffice: input
        ? { ...input, message: p.outOfOffice?.message }
        : undefined,
    }));
    mutate((d) => ({
      delegations: [
        ...d.delegations.filter((x) => x.fromId !== u.id || x.end < today()),
        ...(input
          ? [
              {
                id: newId("dlg"),
                createdAt: nowIso(),
                createdBy: u.id,
                fromId: u.id,
                toId: input.delegateId,
                start: input.from,
                end: input.to,
              },
            ]
          : []),
      ],
    }));
    const to = input && getDb().users.find((x) => x.id === input.delegateId);
    audit({
      action: "update",
      risk: "medium",
      module: "approvals",
      entity: { type: "user", id: u.id },
      entityRef: u.email,
      summary: input
        ? `Out of office ${input.from} to ${input.to}, approvals to ${to?.name}`
        : "Turned off out of office",
      diff: {
        outOfOffice: [
          before ? `${before.from}–${before.to}` : "off",
          input ? `${input.from}–${input.to}` : "off",
        ],
      },
    });
  });

/* ------------------------------------------------------------------ my activity */

/** Audit events I did (or that were done on my behalf), within what my role may see. Newest first. */
export function myActivity(
  db: Pick<DB, "auditEvents">,
  user: User,
): AuditEvent[] {
  return visibleAuditEvents(db.auditEvents, user)
    .filter((e) => e.actorId === user.id || e.onBehalfOf === user.id)
    .sort((a, b) => b.at.localeCompare(a.at));
}

export type NotificationPrefs = Pick<UserPreferences, "notifications" | "digest" | "quietHours">;
/** One save for the whole notifications page. Security in-app and email stay on whatever is sent. */
export const saveNotificationPrefs = (input: NotificationPrefs) =>
  request(() => {
    const u = me();
    const q = input.quietHours;
    if (q && (!/^\d\d:\d\d$/.test(q.from) || !/^\d\d:\d\d$/.test(q.to) || q.from === q.to)) throw new ApiError("Quiet hours need different start and end times", "invalid");
    const notifications = { ...input.notifications };
    for (const e of LOCKED_NOTIFICATION_EVENTS) notifications[e] = { ...notifications[e], inApp: true, email: true };
    const before = preferencesOf(getDb(), u);
    const changed = (Object.keys(notifications) as NotificationEvent[]).filter((k) => JSON.stringify(before.notifications[k]) !== JSON.stringify(notifications[k]));
    const p = savePrefs(u, (x) => ({ ...x, notifications, digest: input.digest, quietHours: q }));
    audit({ action: "update", risk: "low", ...selfEntity(u), summary: "Changed notification settings", diff: { ...Object.fromEntries(changed.map((k) => [k, [before.notifications[k], notifications[k]]])), ...(before.digest !== input.digest && { digest: [before.digest, input.digest] }) } });
    return p;
  });
