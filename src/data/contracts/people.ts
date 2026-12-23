/** Types of `data/api/people`: the shape `data/remote/people` implements. Types only, no runtime code. */
import type { EntityLink, RoleSlug, User } from "../../domain/index.ts";
import type { OperatingDepartment } from "../../domain/common.ts";
import { type RoleGrants } from "../../domain/permissions.ts";
import { needsDepartment, inviteErrors, commentOf, INVITE_DAYS, inviteExpiry } from "../rules/people.ts";
export { commentOf, INVITE_DAYS, needsDepartment, inviteExpiry, inviteErrors };
/** Department-scoped viewers (users: view@dept) only see their own department's people. */
export declare const listUsers: (params?: { role?: string }) => Promise<{
    id: string;
    createdAt: string;
    slug: string;
    name: string;
    email: string;
    phone: string;
    role: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
    title: string;
    status: "active" | "invited" | "suspended";
    mfa: boolean;
    createdBy?: string | undefined;
    department?: "real-estate" | "events" | "ecommerce" | undefined;
    managerId?: string | undefined;
    approvalLimit?: number | undefined;
    accessEndsAt?: string | undefined;
    lastLoginAt?: string | undefined;
    invitedAt?: string | undefined;
}[]>;
export declare const listRoles: () => Promise<{
    id: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
    name: string;
    description: string;
    approvalLimit: number | null;
    system: boolean;
    grants?: Partial<Record<"real-estate" | "events" | "ecommerce" | "taxes" | "transactions" | "invoices" | "accounts" | "budgets" | "reconciliation" | "reports" | "requisitions" | "approvals" | "contracts" | "documents" | "notifications" | "audit-log" | "users" | "settings" | "settings.company" | "settings.taxes", import("../../domain/permissions.ts").Grant>> | undefined;
}[]>;
export declare const listNotifications: () => Promise<{
    id: string;
    createdAt: string;
    userId: string;
    type: "payment" | "system" | "approval" | "overdue" | "reminder" | "mention" | "deadline" | "stock";
    module: "real-estate" | "events" | "ecommerce" | "finance" | "admin" | "operations" | "compliance";
    title: string;
    body: string;
    href: string;
    createdBy?: string | undefined;
    readAt?: string | undefined;
    snoozedUntil?: string | undefined;
    doneAt?: string | undefined;
}[]>;
/** Marks the user's notifications read (all, or the given ids). Returns the ids changed for Undo. */
export declare const markNotificationsRead: (ids?: string[]) => Promise<string[]>;
export declare const markNotificationsUnread: (ids: string[]) => Promise<void>;
/**
 * Adds a comment to any record. Stored as an audit event whose diff carries `comment`.
 * shortcut: no Comment entity yet, give comments their own table when pec_server exists.
 */
export declare const addComment: (entity: EntityLink, entityRef: string, text: string) => Promise<string>;
/** Turns on 2-step verification for the signed-in user once they prove the app works (demo code). */
export declare const enableTwoStep: (code: string) => Promise<string[]>;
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
export declare const inviteUser: (input: InviteInput) => Promise<{
    id: string;
    createdAt: string;
    slug: string;
    name: string;
    email: string;
    phone: string;
    role: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
    title: string;
    status: "active" | "invited" | "suspended";
    mfa: boolean;
    createdBy?: string | undefined;
    department?: "real-estate" | "events" | "ecommerce" | undefined;
    managerId?: string | undefined;
    approvalLimit?: number | undefined;
    accessEndsAt?: string | undefined;
    lastLoginAt?: string | undefined;
    invitedAt?: string | undefined;
}>;
/** Role, department, manager and auditor end date. Guards against removing the last admin or yourself. */
export declare const updateUser: (id: string, patch: Pick<InviteInput, "role" | "department" | "managerId" | "accessEndsAt">) => Promise<{
    id: string;
    createdAt: string;
    slug: string;
    name: string;
    email: string;
    phone: string;
    role: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
    title: string;
    status: "active" | "invited" | "suspended";
    mfa: boolean;
    createdBy?: string | undefined;
    department?: "real-estate" | "events" | "ecommerce" | undefined;
    managerId?: string | undefined;
    approvalLimit?: number | undefined;
    accessEndsAt?: string | undefined;
    lastLoginAt?: string | undefined;
    invitedAt?: string | undefined;
}>;
/** Suspend (deactivate) or reactivate. Returns the previous status for Undo. */
export declare const setUserStatus: (id: string, status: "active" | "suspended") => Promise<"active" | "invited" | "suspended">;
export declare const resendInvite: (id: string) => Promise<{
    id: string;
    createdAt: string;
    slug: string;
    name: string;
    email: string;
    phone: string;
    role: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
    title: string;
    status: "active" | "invited" | "suspended";
    mfa: boolean;
    createdBy?: string | undefined;
    department?: "real-estate" | "events" | "ecommerce" | undefined;
    managerId?: string | undefined;
    approvalLimit?: number | undefined;
    accessEndsAt?: string | undefined;
    lastLoginAt?: string | undefined;
    invitedAt?: string | undefined;
}>;
/** Deletes a pending invite. Returns the record so Undo can put it back. */
export declare const revokeInvite: (id: string) => Promise<{
    id: string;
    createdAt: string;
    slug: string;
    name: string;
    email: string;
    phone: string;
    role: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
    title: string;
    status: "active" | "invited" | "suspended";
    mfa: boolean;
    createdBy?: string | undefined;
    department?: "real-estate" | "events" | "ecommerce" | undefined;
    managerId?: string | undefined;
    approvalLimit?: number | undefined;
    accessEndsAt?: string | undefined;
    lastLoginAt?: string | undefined;
    invitedAt?: string | undefined;
}>;
export declare const restoreUser: (user: User) => Promise<void>;
/** Saves S55 matrix edits (cells that differ from the default matrix). Blocks self-lockout. */
export declare const saveRoleGrants: (next: Partial<Record<RoleSlug, RoleGrants>>, summary: string) => Promise<void>;
