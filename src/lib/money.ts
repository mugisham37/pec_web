import { invoiceTotals, VAT_RATE, type VatCode } from "../domain/rules.ts";

export { VAT_RATE };

export type LineItem = {
  id: string;
  description: string;
  quantity: number;
  /** Whole RWF, VAT-exclusive. */
  unitPrice: number;
  /** "standard" = 18% VAT, "exempt"/"zero" = 0. */
  vat: VatCode;
};

/** Totals in whole RWF. VAT is rounded per line, as on an RRA EBM invoice. */
export const lineTotals = (items: LineItem[]) => invoiceTotals(items);
