import * as demo from "../demo/operations.ts";
import * as remote from "../remote/operations.ts";
import { pick } from "./source.ts";

export type * from "../demo/operations.ts";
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
} = pick<typeof demo>(demo, remote);
