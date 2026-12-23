/** Types of `data/api/access`: the shape `data/remote/access` implements. Types only, no runtime code. */
import { type Module } from "../../domain/permissions.ts";
/** Who grants access to a module: the owner role's active holder (same department for operating modules). */
export declare function accessOwner(module: Module): {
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
} | undefined;
/** Last "Ask for access" by the signed-in user for this module (from the owner's inbox). */
export declare function lastAccessRequest(userSlug: string, module: Module): string | undefined;
/** S62 "Ask for access": notifies the module owner with the user's message. One per module per hour. */
export declare const requestAccess: (module: Module, message: string) => Promise<{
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
