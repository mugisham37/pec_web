import type * as contract from "../contracts/auth.ts";
import * as remote from "../remote/auth.ts";

export type * from "../contracts/auth.ts";
const api: typeof contract = remote;
export const {
  signOut,
  signIn,
  requestPasswordReset,
  checkResetToken,
  resetPassword,
  checkInvite,
  acceptInvite,
} = api;
