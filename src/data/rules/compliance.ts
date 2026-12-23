/** Pure compliance rules shared by the demo and server implementations. No demo store. */
import type { Contract } from "../../domain/index.ts";
import { today } from "../clock.ts";
import type { FileReturnInput, RenewalInput, ContractInput } from "../demo/compliance.ts";

const fmt = (n: number) => n.toLocaleString("en-US");

/** Field errors for the "Mark filed" form; empty when valid. */
export function fileReturnErrors(
  i: FileReturnInput,
  expected: number | undefined,
  asOf = today(),
): Partial<Record<keyof FileReturnInput, string>> {
  const e: Partial<Record<keyof FileReturnInput, string>> = {};
  if (!i.reference.trim()) e.reference = "Enter the RRA acknowledgement number";
  if (!i.filedAt) e.filedAt = "Enter the filed date";
  else if (i.filedAt > asOf) e.filedAt = "Filed date can't be in the future";
  if (!i.ackFile) e.ackFile = "Attach the acknowledgement PDF";
  if (!Number.isInteger(i.amount) || i.amount < 0)
    e.amount = "Enter the amount declared";
  else if (expected !== undefined && i.amount !== expected && !i.note?.trim())
    e.note = `Amount differs from the worksheet by ${fmt(Math.abs(i.amount - expected))} — add a note`;
  if (i.paidNow && !i.accountId)
    e.accountId = "Pick the account it was paid from";
  return e;
}

/** Field errors for the renewal form. */
export function renewalErrors(
  i: RenewalInput,
  current: Pick<Contract, "end">,
): Partial<Record<keyof RenewalInput, string>> {
  const e: Partial<Record<keyof RenewalInput, string>> = {};
  if (!Number.isInteger(i.monthly) || i.monthly <= 0)
    e.monthly = "Enter the monthly price";
  if (!i.start) e.start = "Pick a start date";
  else if (current.end && i.start <= current.end)
    e.start = `Start after the current term ends (${current.end})`;
  if (!Number.isInteger(i.months) || i.months < 1 || i.months > 60)
    e.months = "Term must be 1 to 60 months";
  return e;
}

export function contractErrors(
  i: ContractInput,
): Partial<Record<keyof ContractInput, string>> {
  const e: Partial<Record<keyof ContractInput, string>> = {};
  if (i.title.trim().length < 3) e.title = "Give the contract a title";
  if (!i.party.trim()) e.party = "Who is the other party?";
  if (!i.ownerId) e.ownerId = "Pick an owner";
  if (!i.start) e.start = "Pick a start date";
  if (i.end && i.start && i.end < i.start)
    e.end = "End date must be after the start";
  if (!Number.isInteger(i.value) || i.value < 0)
    e.value = "Enter the total value (0 for commission-only)";
  if (!i.paymentTerms.trim()) e.paymentTerms = "Describe how payment works";
  if (!Number.isInteger(i.noticeDays) || i.noticeDays < 0 || i.noticeDays > 365)
    e.noticeDays = "Notice must be 0 to 365 days";
  return e;
}
