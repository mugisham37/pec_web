import type * as contract from "../contracts/real-estate-ops.ts";
import * as remote from "../remote/real-estate-ops.ts";

export type * from "../contracts/real-estate-ops.ts";
const api: typeof contract = remote;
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
} = api;
