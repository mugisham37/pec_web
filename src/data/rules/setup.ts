/** Pure setup rules shared by the demo and server implementations. No demo store. */
import type { Account, ApprovalRule } from "../../domain/index.ts";
import type { TaxSetupInput, AccountInput, ApprovalPreset } from "../demo/setup.ts";

export function taxSetupErrors(
  v: TaxSetupInput,
): Partial<Record<"rssbNumber", string>> {
  return v.rssbNumber && !/^\d{6,10}$/.test(v.rssbNumber.replace(/\s/g, ""))
    ? { rssbNumber: "RSSB employer numbers are 6–10 digits" }
    : {};
}

/** S59 §6 wording. `selfId` skips the duplicate-name check for the row being edited. */
export function accountErrors(
  v: AccountInput,
  others: readonly Pick<Account, "id" | "name">[],
  selfId?: string,
): Partial<Record<"name" | "number" | "openingBalance", string>> {
  const e: Partial<Record<"name" | "number" | "openingBalance", string>> = {};
  const name = v.name.trim();
  if (!name) e.name = "Give the account a name";
  else if (
    others.some(
      (a) =>
        a.id !== selfId && a.name.trim().toLowerCase() === name.toLowerCase(),
    )
  )
    e.name = "This name is already used";
  const n = v.number.trim();
  if (v.kind === "bank" && !/^[\d-]{6,20}$/.test(n.replace(/\s/g, "")))
    e.number = "Bank account numbers are 6–20 digits and dashes";
  if (
    v.kind === "momo" &&
    n &&
    !/^0?7\d{8}$/.test(n.replace(/\s/g, "")) &&
    !/^\d{4,8}$/.test(n)
  )
    e.number = "MoMo numbers are Rwandan: 07X XXX XXXX, or a merchant code";
  if (v.openingBalance < 0 && !(v.kind === "bank" && v.overdrawn))
    e.openingBalance = "Opening balance can't be negative";
  return e;
}

export const APPROVAL_PRESET_LIMIT = 1_000_000;

export const base = (
  id: string,
  order: number,
  name: string,
  steps: ApprovalRule["steps"],
  extra: Partial<ApprovalRule> = {},
): ApprovalRule => ({
  id,
  subject: "requisition",
  order,
  name,
  enabled: true,
  fallback: false,
  conditions: [],
  steps,
  reminderHours: 24,
  escalateHours: 48,
  escalateTo: "ceo",
  requireRejectComment: true,
  quotesAbove: APPROVAL_PRESET_LIMIT,
  ...extra,
});

/** Spending-request rules for a preset (published through the normal S37 rules API). */
export function approvalPresetRules(preset: ApprovalPreset): ApprovalRule[] {
  const big = [
    {
      field: "amount" as const,
      op: "gt" as const,
      value: APPROVAL_PRESET_LIMIT,
    },
  ];
  return preset === "simple"
    ? [
        base(
          "rule-req-setup-ceo",
          0,
          "Over 1,000,000 – CEO approves",
          ["ceo"],
          { conditions: big },
        ),
        base(
          "rule-req-setup-fallback",
          99,
          "Everything else – department manager",
          ["department-manager"],
          { fallback: true },
        ),
      ]
    : [
        base(
          "rule-req-setup-ceo",
          0,
          "Over 1,000,000 – manager, then CEO",
          ["department-manager", "ceo"],
          { conditions: big },
        ),
        base(
          "rule-req-setup-fallback",
          99,
          "Everything else – department manager",
          ["department-manager"],
          { fallback: true },
        ),
      ];
}
