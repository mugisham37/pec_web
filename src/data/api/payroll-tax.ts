import type * as contract from "../contracts/payroll-tax.ts";
import * as remote from "../remote/payroll-tax.ts";

export type * from "../contracts/payroll-tax.ts";
const api: typeof contract = remote;
export const {
  payeFileErrors,
  canPayDirect,
  getPayeReturn,
  postPayroll,
  sendPayeForApproval,
  markPayeFiled,
  payPayeReturn,
  updateEmployeeRssb,
  getWhtReturn,
  issueWhtCertificate,
} = api;
