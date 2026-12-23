import * as demo from "../demo/records.ts";
import * as remote from "../remote/records.ts";
import { pick } from "./source.ts";

export type * from "../demo/records.ts";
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
} = pick<typeof demo>(demo, remote);
