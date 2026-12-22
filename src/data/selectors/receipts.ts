/** S64 receipts for one paid requisition: lines, coverage, what's left. Pure. */
import type { Receipt, Requisition } from "../../domain/index.ts";
import { coverage } from "../../lib/mobile.ts";
import { matchLine, type ReceiptContext } from "../../lib/receipt.ts";
import { receiptsDueOn } from "./requisitions.ts";

export type ReceiptLine = {
  index: number;
  name: string;
  amount: number;
  receipts: Receipt[];
};

export function receiptsView(receipts: readonly Receipt[], r: Requisition) {
  const mine = receipts.filter(
    (x) => x.requisitionId === r.id && x.status !== "rejected",
  );
  const lines: ReceiptLine[] = r.items.map((it, index) => ({
    index,
    name: it.description,
    amount: it.qty * it.unitPrice,
    receipts: mine.filter((x) => (x.line ?? 0) === index),
  }));
  const paid = lines.reduce((s, l) => s + l.amount, 0);
  const covered = mine.reduce((s, x) => s + x.amount, 0);
  const returned =
    r.reconcile?.returned?.amount ?? r.cashReturnDeclared?.amount ?? 0;
  const cov = coverage(paid, covered, returned);
  const needs = lines.filter((l) => !l.receipts.length).length;
  return {
    lines,
    paid,
    covered,
    returned,
    coverage: cov,
    due: receiptsDueOn(r),
    paidAt: r.payment?.paidAt.slice(0, 10),
    /** "Add receipts or return 670,000 RWF". */
    hint: cov.canSend
      ? undefined
      : `Add ${needs > 1 ? `${needs} receipts` : "a receipt"} or return ${cov.remaining.toLocaleString("en-US")} RWF`,
  };
}

/** Validation context for a receipt on a line (EBM numbers used anywhere else count as duplicates). */
export function receiptContext(
  all: readonly Receipt[],
  r: Requisition,
  line: number,
  today: string,
  exceptId?: string,
): ReceiptContext {
  const it = r.items[line] ?? r.items[0]!;
  return {
    lineAmount: it.qty * it.unitPrice,
    paidAt: r.payment?.paidAt.slice(0, 10) ?? today,
    today,
    usedEbm: all
      .filter((x) => x.id !== exceptId && x.status !== "rejected")
      .flatMap((x) => (x.ebmNumber ? [x.ebmNumber] : [])),
  };
}

/** Line for a new receipt: the asked one, else an exact amount match, else the nearest open line. */
export function suggestLine(
  view: ReturnType<typeof receiptsView>,
  amount: number | undefined,
  asked?: number,
) {
  if (asked !== undefined && view.lines[asked])
    return { index: asked, exact: amount === view.lines[asked]!.amount };
  if (!amount) {
    const open = view.lines.find((l) => !l.receipts.length) ?? view.lines[0]!;
    return { index: open.index, exact: false };
  }
  return (
    matchLine(
      amount,
      view.lines.map((l) => ({
        index: l.index,
        amount: l.amount,
        matched: l.receipts.length > 0,
      })),
    ) ?? { index: 0, exact: false }
  );
}
