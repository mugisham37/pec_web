import type * as contract from "../contracts/records.ts";
import * as remote from "../remote/records.ts";

export type * from "../contracts/records.ts";
const api: typeof contract = remote;
export const {
  getDocumentsView,
  listDocumentsPage,
  listDocuments,
  uploadDocument,
  replaceDocument,
  moveDocuments,
  restoreFolders,
  deleteDocuments,
  restoreDocuments,
  shareLink,
  snoozeNotifications,
  setNotificationsDone,
} = api;
