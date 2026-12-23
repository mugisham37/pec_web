import type * as contract from "../contracts/audit.ts";
import * as remote from "../remote/audit.ts";

export type * from "../contracts/audit.ts";
const api: typeof contract = remote;
export const {
  listAuditPage,
  getEntityActivity,
  AUDIT_EXPORT_MAX,
  listAuditEvents,
  getAuditEvent,
  verifyAuditChain,
  exportAuditCsv,
} = api;
