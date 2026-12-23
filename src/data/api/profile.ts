import type * as contract from "../contracts/profile.ts";
import * as remote from "../remote/profile.ts";

export type * from "../contracts/profile.ts";
const api: typeof contract = remote;
export const {
  preferencesOf,
  detailsErrors,
  newPasswordError,
  mySessions,
  startPages,
  delegateChoices,
  myActivity,
  getMyPreferences,
  updateMyDetails,
  changePassword,
  listMySessions,
  signOutSession,
  signOutOtherSessions,
  saveDisplay,
  saveOutOfOffice,
  saveNotificationPrefs,
} = api;
