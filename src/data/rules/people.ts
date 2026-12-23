/** Pure people rules shared by the demo and server implementations. No demo store. */
import { IS_API } from "../api/source.ts";
import { addDays, today } from "../clock.ts";
import type { AuditEvent, RoleSlug, User } from "../../domain/index.ts";
import type { InviteInput, InviteErrors } from "../demo/people.ts";

/** Comment text of an audit event, if it is a comment. */
export const commentOf = (e: AuditEvent): string | undefined => {
  const c = e.diff?.comment?.[1];
  return typeof c === "string" ? c : undefined;
};

/* ------------------------------------------------------------------ S54 users, S55 roles */

export const INVITE_DAYS = 7;

export const DEPT_ROLES: readonly RoleSlug[] = ["department-manager", "department-staff", "door-staff"];

export const needsDepartment = (role: RoleSlug) => DEPT_ROLES.includes(role);

/** "YYYY-MM-DD" the invite stops working. */
export const inviteExpiry = (u: Pick<User, "invitedAt" | "createdAt">) => addDays((u.invitedAt ?? u.createdAt).slice(0, 10), INVITE_DAYS);

/** Field errors for the invite / edit form (S54 §6 wording). `selfId` skips the duplicate-email check for the user being edited. */
export function inviteErrors(input: InviteInput, users: readonly Pick<User, "id" | "name" | "email">[], selfId?: string): InviteErrors {
  const e: InviteErrors = {};
  if (input.name.trim().split(/\s+/).length < 2) e.name = "Enter a full name";
  const email = input.email.trim().toLowerCase();
  // The server accepts any address; only the demo company is tied to one domain.
  if (IS_API && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) e.email = "Enter a valid email address";
  else if (!IS_API && !/^[^\s@]+@pec\.rw$/.test(email)) e.email = "Use a company email (@pec.rw)";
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
