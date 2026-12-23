import type * as contract from "../contracts/receipts.ts";
import * as remote from "../remote/receipts.ts";

export type * from "../contracts/receipts.ts";
const api: typeof contract = remote;
export const {
  getReceipts,
  readReceipt,
  saveReceipt,
  removeReceipt,
  declareCashReturn,
  sendReceiptsToFinance,
  sendReceiptReminder,
} = api;
