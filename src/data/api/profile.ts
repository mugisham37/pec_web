import * as demo from "../demo/profile.ts";
import * as remote from "../remote/profile.ts";
import { pick } from "./source.ts";

export type * from "../demo/profile.ts";
export const {
  preferencesOf,
  detailsErrors,
  newPasswordError,
  mySessions,
  startPages,
  delegateChoices,
  myActivity,
  backupCodesLeft,
  getMyPreferences,
  updateMyDetails,
  changePassword,
  revealBackupCodes,
  listMySessions,
  signOutSession,
  signOutOtherSessions,
  untrustSession,
  saveDisplay,
  saveOutOfOffice,
  saveNotificationPrefs,
} = pick<typeof demo>(demo, remote);
