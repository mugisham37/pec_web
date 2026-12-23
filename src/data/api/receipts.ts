import * as demo from "../demo/receipts.ts";
import * as remote from "../remote/receipts.ts";
import { pick } from "./source.ts";

export type * from "../demo/receipts.ts";
export const {
  getReceipts,
  readReceipt,
  saveReceipt,
  removeReceipt,
  declareCashReturn,
  sendReceiptsToFinance,
  sendReceiptReminder,
} = pick<typeof demo>(demo, remote);
