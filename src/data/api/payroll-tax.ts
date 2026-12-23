import * as demo from "../demo/payroll-tax.ts";
import * as remote from "../remote/payroll-tax.ts";
import { pick } from "./source.ts";

export type * from "../demo/payroll-tax.ts";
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
} = pick<typeof demo>(demo, remote);
