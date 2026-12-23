import * as demo from "../demo/audit.ts";
import * as remote from "../remote/audit.ts";
import { pick } from "./source.ts";

export type * from "../demo/audit.ts";
export const {
  listAuditPage,
  getEntityActivity,
  AUDIT_EXPORT_MAX,
  listAuditEvents,
  getAuditEvent,
  verifyAuditChain,
  exportAuditCsv,
} = pick<typeof demo>(demo, remote);
