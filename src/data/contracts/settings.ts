/** Types of `data/api/settings`: the shape `data/remote/settings` implements. Types only, no runtime code. */
/**
 * S57 company profile, departments and document numbering; S61-a tax settings.
 * Company/departments/numbering need settings.company:edit, taxes need settings.taxes:edit.
 * Every save writes one audit event (module "settings", TIN/VAT and tax rates are high risk).
 */
import type { Company, Department, DepartmentId } from "../../domain/index.ts";
import { TaxRateVersion } from "../../domain/payroll.ts";
import type { NumberFormat } from "../../domain/settings.ts";
import { companyErrors, departmentUsage, numberingState, numberFormatErrors, bandsError, NUMBERED } from "../rules/settings.ts";
export { companyErrors, departmentUsage, NUMBERED, numberingState, numberFormatErrors, bandsError };
export type CompanyProfileInput = Pick<Company, "legalName" | "tradingName" | "tin" | "rdbCode" | "vatRegistered" | "email" | "phone" | "address" | "logo">;
export declare const getCompany: () => Promise<{
    id: string;
    createdAt: string;
    name: string;
    tin: string;
    fiscalYearStart: number;
    address: string;
    createdBy?: string | undefined;
    legalName?: string | undefined;
    tradingName?: string | undefined;
    rdbCode?: string | undefined;
    vatRegistered?: boolean | undefined;
    vatSince?: string | undefined;
    email?: string | undefined;
    phone?: string | undefined;
    logo?: string | undefined;
    booksStart?: string | undefined;
    taxes?: {
        paye: boolean;
        wht: boolean;
        vatFiling?: "monthly" | "quarterly" | undefined;
        rssbNumber?: string | undefined;
    } | undefined;
    setup?: {
        steps: Record<string, "todo" | "done" | "skipped">;
        completedAt?: string | undefined;
    } | undefined;
}>;
export declare const saveCompanyProfile: (input: CompanyProfileInput) => Promise<{
    id: string;
    createdAt: string;
    name: string;
    tin: string;
    fiscalYearStart: number;
    address: string;
    createdBy?: string | undefined;
    legalName?: string | undefined;
    tradingName?: string | undefined;
    rdbCode?: string | undefined;
    vatRegistered?: boolean | undefined;
    vatSince?: string | undefined;
    email?: string | undefined;
    phone?: string | undefined;
    logo?: string | undefined;
    booksStart?: string | undefined;
    taxes?: {
        paye: boolean;
        wht: boolean;
        vatFiling?: "monthly" | "quarterly" | undefined;
        rssbNumber?: string | undefined;
    } | undefined;
    setup?: {
        steps: Record<string, "todo" | "done" | "skipped">;
        completedAt?: string | undefined;
    } | undefined;
}>;
/**
 * Mock RRA lookup. shortcut: 9 digits not starting with 0 count as registered, replace with the
 * RRA TIN API in pec_server.
 */
export declare const verifyTin: (tin: string) => Promise<boolean>;
export type DepartmentInput = Pick<Department, "name" | "code" | "headId" | "colour">;
export declare const saveDepartment: (id: DepartmentId, input: DepartmentInput) => Promise<{
    createdAt: string;
    id: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
    name: string;
    createdBy?: string | undefined;
    headId?: string | undefined;
    code?: string | undefined;
    colour?: string | undefined;
    archived?: boolean | undefined;
}>;
/** Archive hides the department from pickers. Blocked while it still has people or open requests. */
export declare const setDepartmentArchived: (id: DepartmentId, archived: boolean) => Promise<void>;
export type NumberFormatInput = Pick<NumberFormat, "prefix" | "sep" | "year" | "pad" | "reset"> & {
    next: number;
};
export declare const updateNumberFormat: (id: string, input: NumberFormatInput) => Promise<{
    id: string;
    docType: "requisition" | "bill" | "payout" | "purchase-order" | "contract" | "order" | "sale" | "commission" | "return" | "invoice" | "lease" | "rent-invoice" | "rent-payment" | "transaction" | "ticket" | "stock-adjustment";
    label: string;
    prefix: string;
    sep: "" | "-" | "/";
    year: "none" | "YYYY" | "YY";
    pad: number;
    reset: "never" | "yearly";
    next?: number | undefined;
}>;
export declare const listTaxRates: () => Promise<{
    id: string;
    effectiveFrom: string;
    payeBands: {
        upTo: number | null;
        rate: number;
    }[];
    pensionEE: number;
    pensionER: number;
    maternityEE: number;
    maternityER: number;
    cbhi: number;
    hazardsER: number;
    vat: number;
    wht: number;
    latePenalty: number;
    interestMonthly: number;
    createdAt: string;
    toConfirm?: string[] | undefined;
    note?: string | undefined;
    createdBy?: string | undefined;
}[]>;
export type TaxRateInput = Omit<TaxRateVersion, "id" | "createdAt" | "createdBy" | "toConfirm">;
/**
 * Saves a new rate version from `effectiveFrom` (never edits a past one). A version already
 * scheduled for the same day is replaced. Earlier months keep the rates they were filed with.
 */
export declare const addTaxRateVersion: (input: TaxRateInput) => Promise<{
    id: string;
    effectiveFrom: string;
    payeBands: {
        upTo: number | null;
        rate: number;
    }[];
    pensionEE: number;
    pensionER: number;
    maternityEE: number;
    maternityER: number;
    cbhi: number;
    hazardsER: number;
    vat: number;
    wht: number;
    latePenalty: number;
    interestMonthly: number;
    createdAt: string;
    toConfirm?: string[] | undefined;
    note?: string | undefined;
    createdBy?: string | undefined;
}>;
/** Removes a version that hasn't started yet (undo for a scheduled change). */
export declare const cancelTaxRateVersion: (id: string) => Promise<void>;
