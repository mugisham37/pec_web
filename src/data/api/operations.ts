import type * as contract from "../contracts/operations.ts";
import * as remote from "../remote/operations.ts";

export type * from "../contracts/operations.ts";
const api: typeof contract = remote;
export const {
  ruleProblems,
  canSeeAllRequisitions,
  homeDepartment,
  listRequisitions,
  pageRequisitions,
  getRequisition,
  createDraftRequisition,
  saveRequisitionDraft,
  submitRequisition,
  discardRequisitionDraft,
  listMyApprovals,
  listInbox,
  decideApproval,
  quickApprove,
  batchApprove,
  undoDecision,
  cancelRequisition,
  returnRequisition,
  recordRequisitionPayment,
  sendReceiptReminder,
  addReceipts,
  setReconcileActual,
  acceptReceipt,
  requestNewReceipt,
  rejectReceipts,
  recordCashReturn,
  completeReconciliation,
  getApprovalFlow,
  publishApprovalRules,
} = api;
