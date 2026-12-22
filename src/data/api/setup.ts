/** S59 first-run setup and S57 company profile. All writes need settings.company:edit and are audited. */
import type { Account, ApprovalRule, Company } from "../../domain/index.ts";
import {
  SETUP_STEPS,
  needsSetup,
  nextSetupStep,
  setupBlocker,
  type SetupStepId,
} from "../../domain/settings.ts";
import { nowIso } from "../clock.ts";
import { getDb, insert, mutate, setCompany } from "../db.ts";
import {
  actor,
  ApiError,
  audit,
  authorize,
  newId,
  notFound,
  request,
} from "./client.ts";

const steps = (c: Company) => c.setup?.steps ?? {};

export const getSetup = () =>
  request(() => {
    const user = actor();
    const company = getDb().company;
    return {
      company,
      needsSetup: needsSetup(user, company),
      next: nextSetupStep({ steps: steps(company) }),
    };
  });

export type CompanyInput = Partial<
  Pick<
    Company,
    | "name"
    | "legalName"
    | "tradingName"
    | "tin"
    | "rdbCode"
    | "vatRegistered"
    | "vatSince"
    | "email"
    | "phone"
    | "address"
    | "logo"
    | "booksStart"
    | "fiscalYearStart"
  >
>;
export const updateCompany = (input: CompanyInput) =>
  request(() => {
    authorize("settings.company", "edit");
    const before = getDb().company;
    const changed = Object.entries(input).filter(
      ([k, v]) => before[k as keyof Company] !== v,
    );
    setCompany((c) => ({ ...c, ...input }));
    if (changed.length)
      audit({
        action: "update",
        entity: { type: "company", id: before.id },
        entityRef: before.name,
        summary: "Updated the company profile",
        diff: Object.fromEntries(
          changed.map(([k, v]) => [k, [before[k as keyof Company], v]]),
        ),
      });
    return getDb().company;
  });

export const setSetupStep = (
  id: SetupStepId,
  state: "done" | "skipped" | "todo",
) =>
  request(() => {
    authorize("settings.company", "edit");
    setCompany((c) => ({
      ...c,
      setup: { ...c.setup, steps: { ...steps(c), [id]: state } },
    }));
    return nextSetupStep({ steps: steps(getDb().company) });
  });

export const completeSetup = () =>
  request(() => {
    authorize("settings.company", "edit");
    // Anything still untouched counts as skipped; it stays on the Home checklist.
    // Check before saving, so a refused finish doesn't mark untouched steps as skipped.
    const final = Object.fromEntries(
      SETUP_STEPS.map((s) => [s, steps(getDb().company)[s] ?? "skipped"]),
    ) as ReturnType<typeof steps>;
    const blocker = setupBlocker({ steps: final });
    if (blocker) throw new ApiError(blocker, "invalid");
    setCompany((c) => ({
      ...c,
      setup: { steps: final, completedAt: nowIso() },
    }));
    audit({
      action: "update",
      entity: { type: "company", id: getDb().company.id },
      entityRef: getDb().company.name,
      summary: "Finished first-run setup",
    });
  });

/** Dev menu "Reset setup": shows the wizard again. */
export const resetSetup = () =>
  request(() => {
    authorize("settings.company", "edit");
    setCompany((c) => ({ ...c, setup: { steps: {} } }));
  });

/* ------------------------------------------------------------------ taxes step */

export type TaxSetupInput = NonNullable<Company["taxes"]> & {
  vatRegistered: boolean;
};
export function taxSetupErrors(
  v: TaxSetupInput,
): Partial<Record<"rssbNumber", string>> {
  return v.rssbNumber && !/^\d{6,10}$/.test(v.rssbNumber.replace(/\s/g, ""))
    ? { rssbNumber: "RSSB employer numbers are 6–10 digits" }
    : {};
}
export const saveTaxSetup = ({ vatRegistered, ...taxes }: TaxSetupInput) =>
  request(() => {
    authorize("settings.company", "edit");
    const first = Object.values(taxSetupErrors({ vatRegistered, ...taxes }))[0];
    if (first) throw new ApiError(first, "invalid");
    const before = getDb().company;
    setCompany((c) => ({
      ...c,
      vatRegistered,
      ...(vatRegistered && !c.vatSince && { vatSince: c.booksStart }),
      taxes: {
        ...taxes,
        rssbNumber: taxes.rssbNumber?.replace(/\s/g, "") || undefined,
      },
    }));
    audit({
      action: "update",
      module: "settings.company",
      risk: before.vatRegistered !== vatRegistered ? "high" : "medium",
      entity: { type: "company", id: before.id },
      entityRef: before.name,
      summary: "Set up taxes (VAT, PAYE, WHT, RSSB)",
    });
    return getDb().company;
  });

/* ------------------------------------------------------------------ money step */

export type AccountKind = Account["kind"];
export type AccountInput = {
  kind: AccountKind;
  name: string;
  number: string;
  institution?: string;
  openingBalance: number;
  overdrawn?: boolean;
};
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
const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const hasTransactions = (id: string) =>
  getDb().transactions.some((t) => t.accountId === id);

/**
 * Adds or edits a money account with its opening balance, dated the books start. The trial
 * balance posts every opening balance against 3000 "Opening balance equity", so re-saving an
 * account simply replaces its opening entry (idempotent).
 */
export const saveAccount = (input: AccountInput, id?: string) =>
  request(() => {
    authorize("settings.company", "edit");
    const db = getDb();
    const first = Object.values(accountErrors(input, db.accounts, id))[0];
    if (first) throw new ApiError(first, "invalid");
    const asOf = db.company.booksStart;
    if (!asOf)
      throw new ApiError(
        "Set the books start date in step 1 first.",
        "invalid",
      );
    const name = input.name.trim();
    const fields = {
      name,
      kind: input.kind,
      numberMasked: input.number.trim(),
      institution:
        input.institution?.trim() ||
        (input.kind === "cash"
          ? "Cash box"
          : input.kind === "momo"
            ? "Mobile money"
            : name.split(/\s[–-]\s/)[0]!),
      openingBalance: input.openingBalance,
    };
    let acc: Account;
    if (id) {
      const before =
        db.accounts.find((a) => a.id === id) ?? notFound("Account");
      acc = {
        ...before,
        ...fields,
        openingDate: hasTransactions(id) ? before.openingDate : asOf,
      };
      mutate((d) => ({
        accounts: d.accounts.map((a) => (a.id === id ? acc : a)),
      }));
    } else {
      let slug = slugify(name) || "account";
      if (db.accounts.some((a) => a.slug === slug))
        slug = `${slug}-${db.accounts.length}`;
      acc = {
        id: newId("acc"),
        slug,
        createdAt: nowIso(),
        ...fields,
        openingDate: asOf,
      };
      insert("accounts", acc);
    }
    audit({
      action: id ? "update" : "create",
      module: "accounts",
      risk: "medium",
      entity: { type: "account", id: acc.id },
      entityRef: name,
      summary: `${id ? "Updated" : "Added"} ${name} · opening ${acc.openingBalance.toLocaleString("en-US")} RWF to Opening balance equity`,
    });
    return acc;
  });

/** Removes an account that has no transactions yet (always true during setup). Returns it for Undo. */
export const removeAccount = (id: string) =>
  request(() => {
    authorize("settings.company", "edit");
    const acc =
      getDb().accounts.find((a) => a.id === id) ?? notFound("Account");
    if (hasTransactions(id))
      throw new ApiError(
        `${acc.name} has transactions, so it can't be removed.`,
        "conflict",
      );
    mutate((d) => ({ accounts: d.accounts.filter((a) => a.id !== id) }));
    audit({
      action: "delete",
      module: "accounts",
      entity: { type: "account", id },
      entityRef: acc.name,
      summary: `Removed ${acc.name} and its opening balance`,
    });
    return acc;
  });
export const restoreAccount = (acc: Account) =>
  request(() => {
    authorize("settings.company", "edit");
    if (!getDb().accounts.some((a) => a.id === acc.id)) insert("accounts", acc);
    audit({
      action: "create",
      module: "accounts",
      entity: { type: "account", id: acc.id },
      entityRef: acc.name,
      summary: `Restored ${acc.name}`,
    });
  });

/* ------------------------------------------------------------------ approvals step */

export type ApprovalPreset = "simple" | "managers";
export const APPROVAL_PRESET_LIMIT = 1_000_000;
const base = (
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
