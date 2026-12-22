import { DEMO_OTP } from "../auth.ts";
import { addDays, nowIso, today } from "../clock.ts";
import { getDb, insert, mutate, remove, update } from "../db.ts";
import type { AuditEvent, EntityLink, RoleSlug, User } from "../../domain/index.ts";
import type { OperatingDepartment } from "../../domain/common.ts";
import { ROLE_LABELS } from "../../domain/people.ts";
import { grantFor, matrixChangeError, userChangeError, type RoleGrants } from "../../domain/permissions.ts";
import { ApiError, actor, audit, authorize, newId, notFound, request } from "./client.ts";

/** Department-scoped viewers (users: view@dept) only see their own department's people. */
export const listUsers = () =>
  request(() => {
    const me = authorize("users", "view");
    const g = grantFor(me, "users");
    const scoped = (g.scope ?? (g.level === "department" ? "department" : undefined)) === "department";
    return scoped ? getDb().users.filter((u) => u.department === me.department) : getDb().users;
  });
export const listRoles = () => request(() => (authorize("users", "view"), getDb().roles));

export const listNotifications = () =>
  request(() => {
    const me = actor();
    return getDb().notifications.filter((n) => n.userId === me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  });

/** Marks the user's notifications read (all, or the given ids). Returns the ids changed for Undo. */
export const markNotificationsRead = (ids?: string[]) =>
  request(() => {
    const me = actor();
    const changed = getDb().notifications.filter((n) => n.userId === me.id && !n.readAt && (!ids || ids.includes(n.id))).map((n) => n.id);
    const set = new Set(changed);
    mutate((d) => ({ notifications: d.notifications.map((n) => (set.has(n.id) ? { ...n, readAt: nowIso() } : n)) }));
    return changed;
  });
export const markNotificationsUnread = (ids: string[]) =>
  request(() => {
    const set = new Set(ids);
    mutate((d) => ({ notifications: d.notifications.map((n) => (set.has(n.id) ? { ...n, readAt: undefined } : n)) }));
  });

/**
 * Adds a comment to any record. Stored as an audit event whose diff carries `comment`.
 * shortcut: no Comment entity yet, give comments their own table when pec_server exists.
 */
export const addComment = (entity: EntityLink, entityRef: string, text: string) =>
  request(() => {
    const body = text.trim();
    if (!body) throw new ApiError("Write something before posting.", "invalid");
    if (body.length > 2000) throw new ApiError("Keep comments under 2,000 characters.", "invalid");
    audit({ action: "update", entity, entityRef, summary: "Commented", diff: { comment: [null, body] } });
    return body;
  });

/** Comment text of an audit event, if it is a comment. */
export const commentOf = (e: AuditEvent): string | undefined => {
  const c = e.diff?.comment?.[1];
  return typeof c === "string" ? c : undefined;
};

/** Turns on 2-step verification for the signed-in user once they prove the app works (demo code). */
export const enableTwoStep = (code: string) =>
  request(() => {
    const me = actor();
    if (code !== DEMO_OTP) throw new ApiError("That code didn't work. Check your app and try the newest code.", "invalid");
    mutate((d) => ({ users: d.users.map((u) => (u.id === me.id ? { ...u, mfa: true } : u)) }));
    audit({ action: "update", entity: { type: "user", id: me.id }, entityRef: me.email, summary: "Turned on 2-step verification", diff: { mfa: [false, true] } });
  });

/* ------------------------------------------------------------------ S54 users, S55 roles */

export const INVITE_DAYS = 7;
const DEPT_ROLES: readonly RoleSlug[] = ["department-manager", "department-staff", "door-staff"];
export const needsDepartment = (role: RoleSlug) => DEPT_ROLES.includes(role);
/** "YYYY-MM-DD" the invite stops working. */
export const inviteExpiry = (u: Pick<User, "invitedAt" | "createdAt">) => addDays((u.invitedAt ?? u.createdAt).slice(0, 10), INVITE_DAYS);

export type InviteInput = {
  name: string;
  email: string;
  phone?: string;
  role: RoleSlug;
  department?: OperatingDepartment;
  managerId?: string;
  accessEndsAt?: string;
};
export type InviteErrors = Partial<Record<keyof InviteInput, string>>;

/** Field errors for the invite / edit form (S54 §6 wording). `selfId` skips the duplicate-email check for the user being edited. */
export function inviteErrors(input: InviteInput, users: readonly Pick<User, "id" | "name" | "email">[], selfId?: string): InviteErrors {
  const e: InviteErrors = {};
  if (input.name.trim().split(/\s+/).length < 2) e.name = "Enter a full name";
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@pec\.rw$/.test(email)) e.email = "Use a company email (@pec.rw)";
  else {
    const taken = users.find((u) => u.email.toLowerCase() === email && u.id !== selfId);
    if (taken) e.email = `This email already belongs to ${taken.name}`;
  }
  if (input.phone?.trim() && !/^(\+?250)?0?7\d{8}$/.test(input.phone.replace(/[\s-]/g, ""))) e.phone = "Phone must be a Rwandan number (07X XXX XXXX)";
  if (needsDepartment(input.role) && !input.department) e.department = "Choose a department for this role";
  if (input.role === "auditor" && !input.accessEndsAt) e.accessEndsAt = "Auditor access needs an end date";
  else if (input.role === "auditor" && input.accessEndsAt! <= today()) e.accessEndsAt = "Pick a date after today";
  return e;
}

/** "0783003307" → "+250 783 003 307". */
function normalisePhone(raw?: string): string {
  const d = (raw ?? "").replace(/\D/g, "").replace(/^250/, "").replace(/^0/, "");
  return d.length === 9 ? `+250 ${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : "";
}
const fail = (errors: InviteErrors) => {
  const first = Object.values(errors)[0];
  if (first) throw new ApiError(first, "invalid");
};

export const inviteUser = (input: InviteInput) =>
  request(() => {
    authorize("users", "edit");
    const users = getDb().users;
    fail(inviteErrors(input, users));
    const name = input.name.trim().replace(/\s+/g, " ");
    let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (users.some((u) => u.slug === slug)) slug = `${slug}-${users.length}`;
    const at = nowIso();
    const user: User = {
      id: newId("usr"),
      slug,
      createdAt: at,
      invitedAt: at,
      name,
      email: input.email.trim().toLowerCase(),
      phone: normalisePhone(input.phone),
      role: input.role,
      ...(needsDepartment(input.role) && input.department && { department: input.department }),
      title: ROLE_LABELS[input.role],
      status: "invited",
      mfa: false,
      ...(input.managerId && { managerId: input.managerId }),
      ...(input.role === "auditor" && { accessEndsAt: input.accessEndsAt }),
    };
    insert("users", user);
    audit({ action: "create", entity: { type: "user", id: user.id }, entityRef: user.email, summary: `Invited ${name} as ${ROLE_LABELS[user.role]}` });
    return user;
  });

/** Role, department, manager and auditor end date. Guards against removing the last admin or yourself. */
export const updateUser = (id: string, patch: Pick<InviteInput, "role" | "department" | "managerId" | "accessEndsAt">) =>
  request(() => {
    const me = authorize("users", "edit");
    const db = getDb();
    const target = db.users.find((u) => u.id === id) ?? notFound("User");
    fail(inviteErrors({ ...patch, name: target.name, email: target.email }, db.users, id));
    const guard = userChangeError(db.users, me.id, id, { role: patch.role });
    if (guard) throw new ApiError(guard, "forbidden");
    const next: User = {
      ...target,
      role: patch.role,
      department: needsDepartment(patch.role) ? patch.department : undefined,
      managerId: patch.managerId || undefined,
      accessEndsAt: patch.role === "auditor" ? patch.accessEndsAt : undefined,
    };
    update("users", id, next);
    audit({ action: "update", entity: { type: "user", id }, entityRef: target.email, summary: `Changed ${target.name} to ${ROLE_LABELS[patch.role]}`, diff: { role: [target.role, patch.role], department: [target.department ?? null, next.department ?? null] } });
    return target;
  });

/** Suspend (deactivate) or reactivate. Returns the previous status for Undo. */
export const setUserStatus = (id: string, status: "active" | "suspended") =>
  request(() => {
    const me = authorize("users", "edit");
    const db = getDb();
    const target = db.users.find((u) => u.id === id) ?? notFound("User");
    const guard = userChangeError(db.users, me.id, id, { status });
    if (guard) throw new ApiError(guard, "forbidden");
    update("users", id, { status });
    audit({ action: "update", entity: { type: "user", id }, entityRef: target.email, summary: `${status === "active" ? "Reactivated" : "Deactivated"} ${target.name}`, diff: { status: [target.status, status] } });
    return target.status;
  });

export const resendInvite = (id: string) =>
  request(() => {
    authorize("users", "edit");
    const target = getDb().users.find((u) => u.id === id) ?? notFound("User");
    if (target.status !== "invited") throw new ApiError(`${target.name} has already joined.`, "conflict");
    update("users", id, { invitedAt: nowIso() });
    audit({ action: "update", entity: { type: "user", id }, entityRef: target.email, summary: `Resent invite to ${target.name}` });
    return target;
  });

/** Deletes a pending invite. Returns the record so Undo can put it back. */
export const revokeInvite = (id: string) =>
  request(() => {
    authorize("users", "edit");
    const target = getDb().users.find((u) => u.id === id) ?? notFound("User");
    if (target.status !== "invited") throw new ApiError(`${target.name} has already joined. Deactivate them instead.`, "conflict");
    remove("users", id);
    audit({ action: "delete", entity: { type: "user", id }, entityRef: target.email, summary: `Revoked invite for ${target.name}` });
    return target;
  });
export const restoreUser = (user: User) =>
  request(() => {
    authorize("users", "edit");
    insert("users", user);
  });

/** Saves S55 matrix edits (cells that differ from the default matrix). Blocks self-lockout. */
export const saveRoleGrants = (next: Partial<Record<RoleSlug, RoleGrants>>, summary: string) =>
  request(() => {
    const me = authorize("users", "edit");
    const guard = matrixChangeError(next, me);
    if (guard) throw new ApiError(guard, "forbidden");
    const before = getDb().roles;
    mutate((d) => ({ roles: d.roles.map((r) => ({ ...r, grants: next[r.id] && Object.keys(next[r.id]!).length ? next[r.id] : undefined })) }));
    audit({ action: "update", entity: { type: "user", id: "roles" }, entityRef: "Roles & permissions", summary, diff: { grants: [before.map((r) => r.grants ?? null), next] } });
  });
