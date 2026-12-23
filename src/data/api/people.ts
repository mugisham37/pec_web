import type * as contract from "../contracts/people.ts";
import * as remote from "../remote/people.ts";

export type * from "../contracts/people.ts";
const api: typeof contract = remote;
export const {
  inviteErrors,
  commentOf,
  INVITE_DAYS,
  needsDepartment,
  inviteExpiry,
  listUsers,
  listRoles,
  listNotifications,
  markNotificationsRead,
  markNotificationsUnread,
  addComment,
  enableTwoStep,
  inviteUser,
  updateUser,
  setUserStatus,
  resendInvite,
  revokeInvite,
  restoreUser,
  saveRoleGrants,
} = api;
export { pageUsers } from "../remote/people.ts";
