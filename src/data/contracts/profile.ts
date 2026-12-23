/** Types of `data/api/profile`: the shape `data/remote/profile` implements. Types only, no runtime code. */
import { type UserPreferences } from "../../domain/settings.ts";
import { preferencesOf, detailsErrors, newPasswordError, mySessions, startPages, delegateChoices, backupCodesLeft, myActivity } from "../rules/profile.ts";
export { preferencesOf, detailsErrors, newPasswordError, backupCodesLeft, mySessions, startPages, delegateChoices, myActivity };
export declare const getMyPreferences: () => Promise<{
    id: string;
    userId: string;
    notifications: Record<"payment" | "security" | "approval" | "overdue" | "reminder" | "mention" | "deadline" | "stock", {
        inApp: boolean;
        email: boolean;
        sms: boolean;
    }>;
    digest: "off" | "daily" | "weekly";
    display: {
        language: "en" | "fr" | "rw";
        startPage: string;
        density: "comfortable" | "compact";
        reduceMotion: boolean;
    };
    updatedAt: string;
    quietHours?: {
        from: string;
        to: string;
    } | undefined;
    outOfOffice?: {
        from: string;
        to: string;
        delegateId: string;
        notifyRequesters: boolean;
        message?: string | undefined;
    } | undefined;
    security?: {
        passwordChangedAt?: string | undefined;
        backupCodes?: string[] | undefined;
    } | undefined;
}>;
export type MyDetails = {
    name: string;
    phone: string;
};
export declare const updateMyDetails: (input: MyDetails) => Promise<{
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
/** Signs out every other session too (stated in the modal). Returns how many were signed out. */
export declare const changePassword: (current: string, next: string, confirm: string) => Promise<number>;
/** Re-auth with the 6-digit code, then show (or regenerate) the codes. Regenerating stops the old ones. */
export declare const revealBackupCodes: (otp: string, regenerate?: boolean) => Promise<string[]>;
export declare const listMySessions: () => Promise<{
    id: string;
    userId: string;
    device: string;
    browser: string;
    os: string;
    place: string;
    ip: string;
    startedAt: string;
    lastSeenAt: string;
    trusted: boolean;
    current?: boolean | undefined;
}[]>;
export declare const signOutSession: (id: string) => Promise<{
    id: string;
    userId: string;
    device: string;
    browser: string;
    os: string;
    place: string;
    ip: string;
    startedAt: string;
    lastSeenAt: string;
    trusted: boolean;
    current?: boolean | undefined;
}>;
export declare const signOutOtherSessions: () => Promise<number>;
/** Trusted devices: stop trusting one (it'll need the 2-step code next time). */
export declare const untrustSession: (id: string) => Promise<void>;
export type DisplayPrefs = UserPreferences["display"];
export declare const saveDisplay: (input: DisplayPrefs) => Promise<{
    updatedAt: string;
    id: string;
    userId: string;
    notifications: Record<"payment" | "security" | "approval" | "overdue" | "reminder" | "mention" | "deadline" | "stock", {
        inApp: boolean;
        email: boolean;
        sms: boolean;
    }>;
    digest: "off" | "daily" | "weekly";
    display: {
        language: "en" | "fr" | "rw";
        startPage: string;
        density: "comfortable" | "compact";
        reduceMotion: boolean;
    };
    quietHours?: {
        from: string;
        to: string;
    } | undefined;
    outOfOffice?: {
        from: string;
        to: string;
        delegateId: string;
        notifyRequesters: boolean;
        message?: string | undefined;
    } | undefined;
    security?: {
        passwordChangedAt?: string | undefined;
        backupCodes?: string[] | undefined;
    } | undefined;
}>;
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
export type OutOfOfficeInput = {
    from: string;
    to: string;
    delegateId: string;
    notifyRequesters: boolean;
} | null;
/** Saves (or clears with null) my out-of-office window and keeps db.delegations in step. */
export declare const saveOutOfOffice: (input: OutOfOfficeInput) => Promise<void>;
export type NotificationPrefs = Pick<UserPreferences, "notifications" | "digest" | "quietHours">;
/** One save for the whole notifications page. Security in-app and email stay on whatever is sent. */
export declare const saveNotificationPrefs: (input: NotificationPrefs) => Promise<{
    updatedAt: string;
    id: string;
    userId: string;
    notifications: Record<"payment" | "security" | "approval" | "overdue" | "reminder" | "mention" | "deadline" | "stock", {
        inApp: boolean;
        email: boolean;
        sms: boolean;
    }>;
    digest: "off" | "daily" | "weekly";
    display: {
        language: "en" | "fr" | "rw";
        startPage: string;
        density: "comfortable" | "compact";
        reduceMotion: boolean;
    };
    quietHours?: {
        from: string;
        to: string;
    } | undefined;
    outOfOffice?: {
        from: string;
        to: string;
        delegateId: string;
        notifyRequesters: boolean;
        message?: string | undefined;
    } | undefined;
    security?: {
        passwordChangedAt?: string | undefined;
        backupCodes?: string[] | undefined;
    } | undefined;
}>;
