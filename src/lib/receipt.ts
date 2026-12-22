/**
 * S64 receipt checks, pure. EBM format "SDC-dddd-dddddd" is a design assumption (confirm with Finance/RRA).
 */
import { addDays } from "../data/clock.ts";

export const EBM_RE = /^SDC-\d{4}-\d{6}$/;
export const TIN_RE = /^\d{9}$/;
export const RECEIPT_OVER_LINE = 0.05;

/** "109887214" → "109 887 214". */
export const formatTin = (tin: string) => tin.replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3");
/** VAT inside an 18%-inclusive total. */
export const vatInside = (total: number) => Math.round((total * 18) / 118);

export type ReceiptInput = { total: number; date: string; tin?: string; ebm?: string; vat?: number };
export type ReceiptContext = {
  /** Item line amount the receipt covers. */
  lineAmount: number;
  /** Date the requisition money was paid out. */
  paidAt: string;
  today: string;
  /** EBM numbers already on other receipts. */
  usedEbm: readonly string[];
};
export type ReceiptField = "total" | "date" | "tin" | "ebm" | "vat";
export type ReceiptIssue = { field: ReceiptField; message: string; blocking: boolean };

export function validateReceipt(r: ReceiptInput, ctx: ReceiptContext): ReceiptIssue[] {
  const out: ReceiptIssue[] = [];
  const add = (field: ReceiptField, message: string, blocking = true) => out.push({ field, message, blocking });
  if (!(r.total > 0)) add("total", "Enter the receipt total");
  else if (r.total > Math.round(ctx.lineAmount * (1 + RECEIPT_OVER_LINE))) add("total", "More than 5% above the line amount");
  if (r.date > ctx.today) add("date", "Date is in the future");
  else if (r.date < addDays(ctx.paidAt, -30)) add("date", "Older than the payment window (30 days before payout)");
  if (r.tin !== undefined && r.tin !== "" && !TIN_RE.test(r.tin)) add("tin", "TIN must be 9 digits");
  if (r.ebm) {
    if (!EBM_RE.test(r.ebm)) add("ebm", "EBM number looks like SDC-0000-000000");
    else if (ctx.usedEbm.includes(r.ebm)) add("ebm", "This EBM receipt is already on another receipt");
  }
  if (r.vat !== undefined && r.ebm && r.total > 0 && Math.abs(r.vat - vatInside(r.total)) > 1) add("vat", `VAT should be ${vatInside(r.total)} (18/118 of the total)`, false);
  return out;
}
/** Saving is blocked by any blocking issue. */
export const canSaveReceipt = (issues: readonly ReceiptIssue[]) => !issues.some((i) => i.blocking);
/** No EBM → "other" proof with no claimable VAT. */
export const proofKindOf = (r: Pick<ReceiptInput, "ebm">) => (r.ebm ? ("ebm" as const) : ("other" as const));

/** Exact amount match, else the nearest unmatched line flagged "Check line". */
export function matchLine(amount: number, lines: readonly { index: number; amount: number; matched?: boolean }[]): { index: number; exact: boolean } | undefined {
  const open = lines.filter((l) => !l.matched);
  const exact = open.find((l) => l.amount === amount);
  if (exact) return { index: exact.index, exact: true };
  const near = [...open].sort((a, b) => Math.abs(a.amount - amount) - Math.abs(b.amount - amount))[0];
  return near && { index: near.index, exact: false };
}

/** Paid − covered − returned; canSend when nothing is left. */
export function receiptCoverage(paid: number, receipts: readonly { amount: number; status: string }[], returned = 0) {
  const covered = receipts.filter((r) => r.status !== "rejected").reduce((s, r) => s + r.amount, 0);
  const remaining = paid - covered - returned;
  return { covered, remaining, canSend: remaining <= 0 };
}
