/** Types of `data/api/setup`: the shape `data/remote/setup` implements. Types only, no runtime code. */
/** S59 first-run setup and S57 company profile. All writes need settings.company:edit and are audited. */
import type { Account, Company } from "../../domain/index.ts";
import { type SetupStepId } from "../../domain/settings.ts";
import { taxSetupErrors, accountErrors, APPROVAL_PRESET_LIMIT, approvalPresetRules } from "../rules/setup.ts";
export { taxSetupErrors, accountErrors, APPROVAL_PRESET_LIMIT, approvalPresetRules };
export declare const getSetup: () => Promise<{
    company: {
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
    };
    needsSetup: boolean;
    next: "taxes" | "company" | "approvals" | "departments" | "money" | "invite" | undefined;
}>;
export type CompanyInput = Partial<Pick<Company, "name" | "legalName" | "tradingName" | "tin" | "rdbCode" | "vatRegistered" | "vatSince" | "email" | "phone" | "address" | "logo" | "booksStart" | "fiscalYearStart">>;
export declare const updateCompany: (input: CompanyInput) => Promise<{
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
export declare const setSetupStep: (id: SetupStepId, state: "done" | "skipped" | "todo") => Promise<"taxes" | "company" | "approvals" | "departments" | "money" | "invite" | undefined>;
export declare const completeSetup: () => Promise<void>;
/** Dev menu "Reset setup": shows the wizard again. */
export declare const resetSetup: () => Promise<void>;
export type TaxSetupInput = NonNullable<Company["taxes"]> & {
    vatRegistered: boolean;
};
export declare const saveTaxSetup: ({ vatRegistered, ...taxes }: TaxSetupInput) => Promise<{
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
export type AccountKind = Account["kind"];
export type AccountInput = {
    kind: AccountKind;
    name: string;
    number: string;
    institution?: string;
    openingBalance: number;
    overdrawn?: boolean;
};
/**
 * Adds or edits a money account with its opening balance, dated the books start. The trial
 * balance posts every opening balance against 3000 "Opening balance equity", so re-saving an
 * account simply replaces its opening entry (idempotent).
 */
export declare const saveAccount: (input: AccountInput, id?: string) => Promise<{
    id: string;
    createdAt: string;
    slug: string;
    name: string;
    kind: "momo" | "bank" | "cash";
    institution: string;
    numberMasked: string;
    openingBalance: number;
    openingDate: string;
    createdBy?: string | undefined;
    custodianId?: string | undefined;
}>;
/** Removes an account that has no transactions yet (always true during setup). Returns it for Undo. */
export declare const removeAccount: (id: string) => Promise<{
    id: string;
    createdAt: string;
    slug: string;
    name: string;
    kind: "momo" | "bank" | "cash";
    institution: string;
    numberMasked: string;
    openingBalance: number;
    openingDate: string;
    createdBy?: string | undefined;
    custodianId?: string | undefined;
}>;
export declare const restoreAccount: (acc: Account) => Promise<void>;
export type ApprovalPreset = "simple" | "managers";
