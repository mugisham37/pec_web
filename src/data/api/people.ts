import * as demo from "../demo/people.ts";
import * as remote from "../remote/people.ts";
import { pick } from "./source.ts";

export type * from "../demo/people.ts";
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
} = pick<typeof demo>(demo, remote);
