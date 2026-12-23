/** Pure payroll-tax rules shared by the demo and server implementations. No demo store. */
import { withinLimit } from "../../domain/rules.ts";
import { today } from "../clock.ts";
import type { PayeFileInput } from "../demo/payroll-tax.ts";

/** Who may pay without an approval: finance manager or CEO, within their own limit. */
export const canPayDirect = (role: string, amount: number) =>
  (role === "finance-manager" || role === "ceo") &&
  withinLimit(role as "ceo", amount);

export function payeFileErrors(
  i: PayeFileInput,
  asOf = today(),
): Partial<Record<keyof PayeFileInput, string>> {
  const e: Partial<Record<keyof PayeFileInput, string>> = {};
  if (!i.reference.trim()) e.reference = "Enter the RRA reference";
  if (!i.filedAt) e.filedAt = "Enter the filed date";
  else if (i.filedAt > asOf) e.filedAt = "Filed date can't be in the future";
  if (!i.ackFile) e.ackFile = "Attach the acknowledgement";
  return e;
}
