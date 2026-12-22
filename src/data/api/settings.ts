/**
 * S57 company profile, departments and document numbering; S61-a tax settings.
 * Company/departments/numbering need settings.company:edit, taxes need settings.taxes:edit.
 * Every save writes one audit event (module "settings", TIN/VAT and tax rates are high risk).
 */
import type { Company, Department, DepartmentId } from "../../domain/index.ts";
import { TaxRateVersion, type PayeBand } from "../../domain/payroll.ts";
import type { NumberFormat } from "../../domain/settings.ts";
import { nowIso, today } from "../clock.ts";
import { getDb, lastRefNumber, mutate, setCompany, type DB } from "../db.ts";
import {
  ApiError,
  audit,
  authorize,
  newId,
  notFound,
  request,
} from "./client.ts";

/* ------------------------------------------------------------------ company profile */

export type CompanyProfileInput = Pick<
  Company,
  | "legalName"
  | "tradingName"
  | "tin"
  | "rdbCode"
  | "vatRegistered"
  | "email"
  | "phone"
  | "address"
  | "logo"
>;

/** Field rules shared by the form and the API (S57 §7 wording). */
export function companyErrors(
  v: Partial<CompanyProfileInput>,
): Partial<Record<keyof CompanyProfileInput, string>> {
  const e: Partial<Record<keyof CompanyProfileInput, string>> = {};
  if (!v.legalName?.trim())
    e.legalName = "Enter the legal name as registered with RDB";
  if (!/^\d{9}$/.test((v.tin ?? "").replace(/\s/g, "")))
    e.tin = "TIN must be 9 digits";
  if (!v.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))
    e.email = "Enter an email like finance@pec.rw";
  if (!/^\+250 ?7\d{2} ?\d{3} ?\d{3}$/.test(v.phone ?? ""))
    e.phone = "Phone must be +250 7XX XXX XXX";
  if (!v.address?.trim()) e.address = "Enter the street address";
  if (v.logo && v.logo.length > 1.4 * 1024 * 1024)
    e.logo = "Logo must be under 1 MB";
  return e;
}

const HIGH_RISK: (keyof Company)[] = ["tin", "vatRegistered", "legalName"];

export const getCompany = () =>
  request(() => {
    authorize("settings.company", "view");
    return getDb().company;
  });

export const saveCompanyProfile = (input: CompanyProfileInput) =>
  request(() => {
    authorize("settings.company", "edit");
    const clean = {
      ...input,
      tin: input.tin.replace(/\s/g, ""),
      legalName: input.legalName?.trim(),
      address: input.address.trim(),
    };
    const errors = companyErrors(clean);
    const first = Object.values(errors)[0];
    if (first) throw new ApiError(first, "invalid");
    const before = getDb().company;
    const changed = (
      Object.keys(clean) as (keyof CompanyProfileInput)[]
    ).filter((k) => before[k] !== clean[k]);
    if (!changed.length) return before;
    const vatOn = clean.vatRegistered && !before.vatRegistered;
    setCompany((c) => ({
      ...c,
      ...clean,
      ...(vatOn && { vatSince: today() }),
    }));
    const show = (k: keyof Company, v: unknown) =>
      k === "logo" ? (v ? "logo" : "none") : v;
    audit({
      action: "update",
      module: "settings.company",
      risk: changed.some((k) => HIGH_RISK.includes(k)) ? "high" : "medium",
      entity: { type: "company", id: before.id },
      entityRef: before.name,
      summary: `Updated the company profile (${changed.length} field${changed.length === 1 ? "" : "s"})`,
      diff: Object.fromEntries(
        changed.map((k) => [k, [show(k, before[k]), show(k, clean[k])]]),
      ),
    });
    return getDb().company;
  });

/**
 * Mock RRA lookup. shortcut: 9 digits not starting with 0 count as registered, replace with the
 * RRA TIN API in pec_server.
 */
export const verifyTin = (tin: string) =>
  request(() => /^[1-9]\d{8}$/.test(tin.replace(/\s/g, "")));

/* ------------------------------------------------------------------ departments (S57-a) */

/** Open records that block archiving a department. */
export function departmentUsage(
  db: Pick<DB, "users" | "requisitions" | "budgets">,
  id: DepartmentId,
) {
  const people = db.users.filter(
    (u) =>
      (u.department ??
        (u.role === "finance-manager" || u.role === "accountant"
          ? "finance"
          : u.role === "system-admin"
            ? "admin"
            : undefined)) === id && u.status !== "suspended",
  ).length;
  const openRequests = db.requisitions.filter(
    (r) =>
      r.departmentId === id &&
      !["reconciled", "rejected", "cancelled"].includes(r.status),
  ).length;
  return { people, openRequests };
}

export type DepartmentInput = Pick<
  Department,
  "name" | "code" | "headId" | "colour"
>;
export const saveDepartment = (id: DepartmentId, input: DepartmentInput) =>
  request(() => {
    authorize("settings.company", "edit");
    const db = getDb();
    const before =
      db.departments.find((d) => d.id === id) ?? notFound("Department");
    const name = input.name.trim();
    const code = (input.code ?? "").trim().toUpperCase();
    if (name.length < 2)
      throw new ApiError("Enter a department name", "invalid");
    if (!/^[A-Z]{2,4}$/.test(code))
      throw new ApiError("Code must be 2–4 letters", "invalid");
    const clash = db.departments.find(
      (d) =>
        d.id !== id &&
        (d.code === code || d.name.toLowerCase() === name.toLowerCase()),
    );
    if (clash)
      throw new ApiError(
        clash.code === code
          ? `Code ${code} is already used by ${clash.name}`
          : `${clash.name} already exists`,
        "conflict",
      );
    if (
      input.headId &&
      !db.users.some((u) => u.id === input.headId && u.status === "active")
    )
      throw new ApiError("Pick an active person as manager", "invalid");
    const next = {
      ...before,
      name,
      code,
      headId: input.headId,
      colour: input.colour,
    };
    const changed = (["name", "code", "headId", "colour"] as const).filter(
      (k) => before[k] !== next[k],
    );
    if (!changed.length) return before;
    mutate((d) => ({
      departments: d.departments.map((x) => (x.id === id ? next : x)),
    }));
    audit({
      action: "update",
      module: "settings.company",
      risk: "medium",
      entity: { type: "department", id },
      entityRef: name,
      summary: `Updated department ${name}`,
      diff: Object.fromEntries(changed.map((k) => [k, [before[k], next[k]]])),
    });
    return next;
  });

/** Archive hides the department from pickers. Blocked while it still has people or open requests. */
export const setDepartmentArchived = (id: DepartmentId, archived: boolean) =>
  request(() => {
    authorize("settings.company", "edit");
    const db = getDb();
    const dep =
      db.departments.find((d) => d.id === id) ?? notFound("Department");
    if (archived) {
      const u = departmentUsage(db, id);
      if (u.people || u.openRequests)
        throw new ApiError(
          `${dep.name} still has ${[u.people && `${u.people} people`, u.openRequests && `${u.openRequests} open requests`].filter(Boolean).join(" and ")}. Move or close them first.`,
          "conflict",
        );
    }
    mutate((d) => ({
      departments: d.departments.map((x) =>
        x.id === id ? { ...x, archived } : x,
      ),
    }));
    audit({
      action: "update",
      module: "settings.company",
      risk: "medium",
      entity: { type: "department", id },
      entityRef: dep.name,
      summary: `${archived ? "Archived" : "Restored"} department ${dep.name}`,
      diff: { archived: [!archived, archived] },
    });
  });

/* ------------------------------------------------------------------ numbering (S57-b) */

/** Records each number format counts, so "next" can't go below what's already used. */
export const NUMBERED: Record<
  NumberFormat["docType"],
  (db: DB) => readonly { ref: string }[]
> = {
  requisition: (d) => d.requisitions,
  bill: (d) => d.bills,
  invoice: (d) => d.invoices,
  "rent-invoice": (d) => d.rentInvoices,
  "rent-payment": (d) => d.rentPayments,
  transaction: (d) => d.transactions,
  "purchase-order": (d) => d.purchaseOrders,
  order: (d) => d.orders,
  return: (d) => d.returns,
  contract: (d) => d.contracts,
  payout: (d) => d.payouts,
  ticket: (d) => d.ticketSales,
  lease: (d) => d.leases,
  sale: (d) => d.deals,
  commission: (d) => d.commissions,
  "stock-adjustment": (d) => d.stockAdjustments,
};
const YEAR = () => today().slice(0, 4);

/** Last number used and the next one that will be issued, per format. */
export function numberingState(db: DB, f: NumberFormat) {
  const last = lastRefNumber(NUMBERED[f.docType](db), f, YEAR());
  return { last, next: Math.max(last + 1, f.next ?? 1) };
}

export type NumberFormatInput = Pick<
  NumberFormat,
  "prefix" | "sep" | "year" | "pad" | "reset"
> & { next: number };
export function numberFormatErrors(
  db: DB,
  id: string,
  v: NumberFormatInput,
): Partial<Record<keyof NumberFormatInput, string>> {
  const e: Partial<Record<keyof NumberFormatInput, string>> = {};
  const f = db.numberFormats.find((x) => x.id === id);
  if (!/^[A-Z]{2,4}$/.test(v.prefix))
    e.prefix = "Prefix must be 2–4 capital letters";
  else {
    const clash = db.numberFormats.find(
      (x) => x.id !== id && x.prefix === v.prefix && x.prefix !== f?.prefix,
    );
    if (clash) e.prefix = `Prefix already used by ${clash.label}`;
  }
  if (!Number.isInteger(v.pad) || v.pad < 1 || v.pad > 8)
    e.pad = "Digits must be 1 to 8";
  if (f && !e.prefix) {
    const last = lastRefNumber(NUMBERED[f.docType](db), { ...f, ...v }, YEAR());
    if (!Number.isInteger(v.next) || v.next < 1)
      e.next = "Next number must be 1 or more";
    else if (v.next <= last)
      e.next = `Already used up to ${last}. Next must be ${last + 1} or more`;
  }
  return e;
}

export const updateNumberFormat = (id: string, input: NumberFormatInput) =>
  request(() => {
    authorize("settings.company", "edit");
    const db = getDb();
    const before =
      db.numberFormats.find((f) => f.id === id) ?? notFound("Number format");
    const errors = numberFormatErrors(db, id, input);
    const first = Object.values(errors)[0];
    if (first) throw new ApiError(first, "invalid");
    const next: NumberFormat = { ...before, ...input };
    const keys = ["prefix", "sep", "year", "pad", "reset", "next"] as const;
    const changed = keys.filter(
      (k) =>
        before[k] !== next[k] &&
        !(
          k === "next" &&
          before.next === undefined &&
          input.next === numberingState(db, before).next
        ),
    );
    if (!changed.length) return before;
    mutate((d) => ({
      numberFormats: d.numberFormats.map((f) => (f.id === id ? next : f)),
    }));
    audit({
      action: "update",
      module: "settings.company",
      risk: "medium",
      entity: { type: "number-format", id },
      entityRef: before.label,
      summary: `Changed ${before.label.toLowerCase()} numbering`,
      diff: Object.fromEntries(
        changed.map((k) => [k, [before[k] ?? null, next[k]]]),
      ),
    });
    return next;
  });

/* ------------------------------------------------------------------ tax settings (S61-a) */

export const listTaxRates = () =>
  request(() => {
    authorize("settings.taxes", "view");
    return [...getDb().taxRates].sort((a, b) =>
      b.effectiveFrom.localeCompare(a.effectiveFrom),
    );
  });

export type TaxRateInput = Omit<
  TaxRateVersion,
  "id" | "createdAt" | "createdBy" | "toConfirm"
>;
/** PAYE bands: start at 0, contiguous, only the last open, rates 0–100%. */
export function bandsError(bands: readonly PayeBand[]): string | undefined {
  if (!bands.length) return "Add at least one band";
  let floor = 0;
  for (const [i, b] of bands.entries()) {
    if (b.rate < 0 || b.rate > 1)
      return `Band ${i + 1}: rate must be between 0% and 100%`;
    if (b.upTo === null && i < bands.length - 1)
      return "Only the last band can be open-ended";
    if (b.upTo !== null && b.upTo <= floor)
      return `Band ${i + 1} must end above ${floor.toLocaleString("en-US")}`;
    floor = b.upTo ?? floor;
  }
  return bands.at(-1)!.upTo === null
    ? undefined
    : "The last band must be open-ended";
}

/**
 * Saves a new rate version from `effectiveFrom` (never edits a past one). A version already
 * scheduled for the same day is replaced. Earlier months keep the rates they were filed with.
 */
export const addTaxRateVersion = (input: TaxRateInput) =>
  request(() => {
    const me = authorize("settings.taxes", "edit");
    if (input.effectiveFrom <= today())
      throw new ApiError(
        "Pick a start date after today. Past months keep their rates.",
        "invalid",
      );
    const bad = bandsError(input.payeBands);
    if (bad) throw new ApiError(bad, "invalid");
    const rates = [
      "pensionEE",
      "pensionER",
      "maternityEE",
      "maternityER",
      "cbhi",
      "hazardsER",
      "vat",
      "wht",
      "latePenalty",
      "interestMonthly",
    ] as const;
    if (rates.some((k) => !(input[k] >= 0 && input[k] <= 1)))
      throw new ApiError("Rates must be between 0% and 100%", "invalid");
    const v = TaxRateVersion.parse({
      ...input,
      id: newId("rates"),
      createdAt: nowIso(),
      createdBy: me.id,
    });
    const replaced = getDb().taxRates.find(
      (r) => r.effectiveFrom === v.effectiveFrom,
    );
    mutate((d) => ({
      taxRates: [
        ...d.taxRates.filter((r) => r.effectiveFrom !== v.effectiveFrom),
        v,
      ],
    }));
    audit({
      action: "update",
      module: "settings.taxes",
      risk: "high",
      entity: { type: "tax-rates", id: v.id },
      entityRef: `Tax rates from ${v.effectiveFrom}`,
      summary: `${replaced ? "Replaced" : "Scheduled"} tax rates from ${v.effectiveFrom}`,
      after: { ...input } as Record<string, unknown>,
    });
    return v;
  });

/** Removes a version that hasn't started yet (undo for a scheduled change). */
export const cancelTaxRateVersion = (id: string) =>
  request(() => {
    authorize("settings.taxes", "edit");
    const v =
      getDb().taxRates.find((r) => r.id === id) ?? notFound("Rate version");
    if (v.effectiveFrom <= today())
      throw new ApiError("Rates already in use can't be removed.", "conflict");
    mutate((d) => ({ taxRates: d.taxRates.filter((r) => r.id !== id) }));
    audit({
      action: "delete",
      module: "settings.taxes",
      risk: "high",
      entity: { type: "tax-rates", id },
      entityRef: `Tax rates from ${v.effectiveFrom}`,
      summary: `Cancelled tax rates scheduled from ${v.effectiveFrom}`,
    });
  });
