import * as demo from "../demo/auth.ts";
import * as remote from "../remote/auth.ts";
import { pick } from "./source.ts";

export type * from "../demo/auth.ts";
export const {
  signOut,
  pendingSignIn,
  signIn,
  verifyCode,
  requestPasswordReset,
  checkResetToken,
  resetPassword,
  checkInvite,
  acceptInvite,
} = pick<typeof demo>(demo, remote);
