/** Types of `data/api/auth`: the shape `data/remote/auth` implements. Types only, no runtime code. */
import type { User } from "../../domain/index.ts";
export type SignInResult = {
    status: "ok";
    to: string;
} | {
    status: "verify";
} | {
    status: "invalid";
    triesLeft: number;
} | {
    status: "locked";
    until: number;
} | {
    status: "deactivated";
} | {
    status: "invited";
    token: string;
};
/** Email + password. Unknown emails fail exactly like wrong passwords (no account enumeration). */
export declare const signIn: (email: string, password: string, keep: boolean, next?: string) => Promise<SignInResult>;
export type VerifyResult = {
    status: "ok";
    to: string;
    backupLeft?: number;
} | {
    status: "invalid";
    triesLeft?: number;
} | {
    status: "locked";
} | {
    status: "expired";
};
/** 6-digit code (or a backup code) for the pending sign-in. Five wrong codes lock the account. */
export declare const verifyCode: (code: string, trust: boolean, backup?: boolean) => Promise<VerifyResult>;
/** Always "sent" (non-enumerating). Rate limited to 3 requests per 10 minutes. */
export declare const requestPasswordReset: (email: string) => Promise<{
    token: string;
}>;
export type TokenInfo = {
    status: "valid";
    email: string;
    user?: User;
} | {
    status: "expired";
};
export declare const checkResetToken: (token: string) => Promise<TokenInfo>;
export declare const resetPassword: (token: string, password: string) => Promise<void>;
export type InviteInfo = {
    status: "valid";
    user: User;
    inviter?: User;
} | {
    status: "expired";
};
export declare const checkInvite: (token: string) => Promise<InviteInfo>;
/** Activates the invited user, signs them in and returns where to go (welcome on My work). */
export declare const acceptInvite: (token: string, input: {
    name: string;
    phone: string;
    password: string;
}) => Promise<{
    to: string;
}>;
export declare function signOut(): void;
/** The pending 2-step sign-in, if any (for the verify page header). */
export declare const pendingSignIn: () => Promise<{
    email: string;
} | null>;
