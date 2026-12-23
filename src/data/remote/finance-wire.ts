/** Server JSON to front-end types for finance: digit-string money becomes a number, nulls are dropped. */
import { toMoney } from "../http/errors.ts";

/** Every key finance responses carry money under. Array items and `values` columns included. */
const MONEY = new Set(
  (
    "amount openingBalance balance trend series unitPrice net vat withholding subtotal total budget spent committed left remaining " +
    "income expenses expected diff fee overpaid statementClosing debit credit compare closing opening in out other " +
    "current d1_30 d31_60 d60plus thisWeek later assets liabilities equity adjusted outstandingSum booksBalance difference " +
    "real-estate events ecommerce shared"
  ).split(" "),
);

export function wire<T>(value: unknown, key = "", money = MONEY): T {
  if (value === null) return undefined as T;
  // VAT codes on invoice lines ("standard") share the `vat` key with bill amounts.
  if (typeof value === "string") return (money.has(key) && /^-?\d+$/.test(value) ? toMoney({ [key]: value }, key)[key] : value) as T;
  if (Array.isArray(value)) return value.map((v) => wire(v, key, money)) as T;
  if (typeof value !== "object") return value as T;
  return Object.fromEntries(Object.entries(value).flatMap(([k, v]) => (v === null ? [] : [[k, wire(v, k, money)]]))) as T;
}
