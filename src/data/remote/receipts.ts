/** Server implementation of `data/contracts/receipts.ts`. See docs/integration-B0.md. */
import type { Receipt } from "../../domain/index.ts";
import type * as contract from "../contracts/receipts.ts";
import { http, newKey } from "../http/client.ts";
import { receiptsView } from "../selectors/receipts.ts";
import { toReceipt, toRequisition } from "./ops-context.ts";
import { uploadFile } from "./upload.ts";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = any;
const req = (ref: string) => `/requisitions/${encodeURIComponent(ref)}`;
const upload = (ref: string, photo: Blob, name = "receipt.jpg") =>
  uploadFile(new File([photo], name, { type: photo.type || "image/jpeg" }), `${req(ref)}/receipts/uploads`);

export const getReceipts: typeof contract.getReceipts = async (ref) => {
  const { data } = await http.get<Raw>(`${req(ref)}/receipts`);
  const requisition = toRequisition(data.requisition);
  const receipts: Receipt[] = data.lines.flatMap((l: Raw) => l.receipts.map(toReceipt));
  return { requisition, ...receiptsView(receipts, requisition), receipts };
};

export const readReceipt: typeof contract.readReceipt = async (ref, photo) => {
  const uploadKey = await upload(ref, photo);
  const { data } = await http.post<Raw>(`${req(ref)}/receipts/scan`, { uploadKey });
  const f = data.fields;
  return {
    vendor: f.vendor,
    tin: f.tin,
    ebm: f.ebm,
    date: f.date,
    total: f.amount === undefined || f.amount === null ? undefined : Number(f.amount),
    vat: f.vat === undefined || f.vat === null ? undefined : Number(f.vat),
    confidence: f.readConfidence ?? 0,
    uploadKey,
  };
};

export const saveReceipt: typeof contract.saveReceipt = async (ref, f, photo) => {
  // Written onto `f` so a queued item keeps it: a retry then sends the same body under the same key.
  if (!f.uploadKey && photo) f.uploadKey = await upload(ref, photo, f.fileName);
  const { idempotencyKey = newKey(), amount, vat, ...fields } = f;
  const { data } = await http.post<Raw>(
    `${req(ref)}/receipts`,
    { ...fields, amount: String(amount), ...(vat !== undefined && { vat: String(vat) }) },
    { idempotencyKey },
  );
  return toReceipt(data.receipt);
};

export const removeReceipt: typeof contract.removeReceipt = async (ref, receiptId) => {
  await http.delete(`${req(ref)}/receipts/${receiptId}`);
  return { id: receiptId } as Receipt;
};

export const declareCashReturn: typeof contract.declareCashReturn = async (ref, p) => {
  const { data } = await http.post<Raw>(`${req(ref)}/cash-return-declaration`, { ...p, amount: String(p.amount) }, { idempotencyKey: newKey() });
  return { ...data, amount: Number(data.amount) };
};

export const sendReceiptsToFinance: typeof contract.sendReceiptsToFinance = async (ref) => {
  await http.post(`${req(ref)}/receipts/submit`, {}, { idempotencyKey: newKey() });
  return { to: "Finance", by: "" };
};

export const sendReceiptReminder: typeof contract.sendReceiptReminder = async (ref, message) => {
  await http.post(`${req(ref)}/receipt-reminders`, { message });
  return { requester: "the requester" };
};
