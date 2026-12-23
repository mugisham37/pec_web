/** Pure profile rules shared by the demo and server implementations. No demo store. */
import type { AuditEvent, Session, User } from "../../domain/index.ts";
import { visibleAuditEvents } from "../../domain/audit.ts";
import { lowerLimit } from "../../domain/delegation.ts";
import { can } from "../../domain/permissions.ts";
import { approvalLimit } from "../../domain/rules.ts";
import { defaultPreferences, type UserPreferences } from "../../domain/settings.ts";
import { passwordChecks } from "../auth.ts";
import { nowIso, today } from "../clock.ts";
import type { DB } from "../schema.ts";
import type { MyDetails, DelegateChoice } from "../demo/profile.ts";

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

/** Backup codes left (unused). The seed has none stored: everyone starts with 8. */
export const backupCodesLeft = (p: UserPreferences) =>
  p.security?.backupCodes?.length ?? 8;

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

/* ------------------------------------------------------------------ out of office */

export const limitOf = (u: User) =>
  u.approvalLimit !== undefined ? u.approvalLimit : approvalLimit(u.role);

export const ROLE_NAMES: Partial<Record<User["role"], string>> = {
  ceo: "CEO",
  "finance-manager": "Finance manager",
  accountant: "Accountant",
  "department-manager": "Dept manager",
  "system-admin": "System admin",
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
