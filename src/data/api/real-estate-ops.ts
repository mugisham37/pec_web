import * as demo from "../demo/real-estate-ops.ts";
import * as remote from "../remote/real-estate-ops.ts";
import { pick } from "./source.ts";

export type * from "../demo/real-estate-ops.ts";
export const {
  issueErrors,
  listingErrors,
  canEditCommissionRules,
  listTenancies,
  pageTenancies,
  getTenantDetail,
  renewLease,
  endLease,
  listLandlordSummaries,
  getLandlordStatement,
  requestPayout,
  payPayout,
  getCommissions,
  markCommissionReceived,
  requestCommissionAdjustment,
  getCommissionRules,
  setCommissionRate,
  listTickets,
  getTicket,
  reportIssue,
  updateTicket,
  restoreTicket,
  moveTicket,
  closeTicket,
  requestTicketApproval,
  listSales,
  getDeal,
  moveDealStage,
  recordBuyerPayment,
  createListing,
} = pick<typeof demo>(demo, remote);
