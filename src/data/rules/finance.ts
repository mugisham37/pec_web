/** Pure finance rules shared by the demo and server implementations. No demo store. */
import type { Bill } from "../../domain/index.ts";
import type { SplitPart, InvoiceDraft } from "../demo/finance.ts";

const fmt = (n: number) => n.toLocaleString("en-US");

/** Pure check used by the form and the api. */
export function splitErrors(
  total: number,
  parts: SplitPart[],
): string | undefined {
  if (parts.length < 2) return "Split into at least two parts.";
  if (parts.some((p) => !Number.isInteger(p.amount) || p.amount <= 0))
    return "Each part needs a whole RWF amount above 0.";
  if (parts.some((p) => !p.ledgerCode)) return "Pick a category.";
  const sum = parts.reduce((s, p) => s + p.amount, 0);
  if (sum !== total)
    return `Split amounts must add up to ${fmt(total)} RWF (currently ${fmt(sum)}).`;
}

/** What stops a draft from being issued (pure; also shown inline). */
export function invoiceIssueErrors(inv: InvoiceDraft): Record<string, string> {
  const e: Record<string, string> = {};
  if (!inv.customer.name.trim()) e.customer = "Choose who to bill.";
  if (!inv.lines.length) e.lines = "Add at least one item.";
  inv.lines.forEach((l, i) => {
    if (!l.description.trim()) e[`line${i}`] = "Describe the item.";
    else if (!(l.quantity >= 1)) e[`line${i}`] = "Quantity must be 1 or more.";
    else if (!Number.isInteger(l.unitPrice) || l.unitPrice <= 0)
      e[`line${i}`] = "Unit price must be a whole number of RWF.";
  });
  if (inv.dueDate < inv.issueDate)
    e.dueDate = "Due date can't be before the invoice date.";
  return e;
}

/** Pure check run before approving: fields a reviewer must confirm. */
export function billErrors(
  b: Pick<
    Bill,
    | "supplierName"
    | "supplierRef"
    | "billDate"
    | "dueDate"
    | "net"
    | "vat"
    | "ledgerCode"
  >,
): Record<string, string> {
  const e: Record<string, string> = {};
  if (!b.supplierName.trim()) e.supplierName = "Pick the supplier.";
  if (!b.supplierRef?.trim()) e.supplierRef = "Bill number is required.";
  if (b.dueDate < b.billDate)
    e.dueDate = "Due date looks wrong — please confirm.";
  if (!Number.isInteger(b.net) || b.net <= 0)
    e.net = "Amount before VAT must be a whole RWF amount above 0.";
  if (!Number.isInteger(b.vat) || b.vat < 0)
    e.vat = "VAT must be a whole RWF amount.";
  if (!b.ledgerCode) e.ledgerCode = "Pick a category.";
  return e;
}
