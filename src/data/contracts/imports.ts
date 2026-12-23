/** Types of `data/api/imports`: the shape `data/remote/imports` implements. Types only, no runtime code. */
/**
 * S60 import jobs. Validation runs on the client with domain/import.ts normalisers; these calls
 * write the result, record an ImportJob and allow undo for 24 h.
 */
import type { EntityLink, ImportJob, ImportType } from "../../domain/index.ts";
import type { PageParams } from "../http/client.ts";
export declare const listImportJobs: () => Promise<{
    id: string;
    type: "transactions" | "tenants" | "properties" | "products" | "customers" | "suppliers" | "opening-balances";
    fileName: string;
    rowCount: number;
    mapping: Record<string, string>;
    results: {
        created: number;
        updated: number;
        skipped: number;
        errors: number;
    };
    created: {
        type: string;
        id: string;
    }[];
    byId: string;
    at: string;
    undoUntil: string;
    status: "done" | "partial" | "undone";
    previous?: Record<string, {
        openingBalance: number;
        openingDate: string;
    }> | undefined;
    undoneAt?: string | undefined;
    kept?: {
        type: string;
        id: string;
    }[] | undefined;
}[]>;
export type ImportJobRow = ImportJob & {
    byName: string;
};
export declare const listImportJobsPage: (p: PageParams) => Promise<import("../http/client.ts").Page<ImportJobRow>>;
export type ImportRecord = {
    link: EntityLink;
    rec?: {
        label: string;
        href?: string;
    };
};
/** The job page: the job, who ran it and what it created. */
export declare const getImportDetail: (id: string) => Promise<{
    job: ImportJobRow;
    records: ImportRecord[];
}>;
/** Lookups for the row check the browser runs before importing. */
export declare const getImportContext: (type: ImportType) => Promise<import("../../domain/import-rules.ts").ImportContext>;
/** Any other type: the caller created the records; this logs the job so it can be undone. */
export declare const recordImportJob: (type: ImportType, fileName: string, rows: number, created: EntityLink[], mapping?: Record<string, string>) => Promise<{
    id: string;
    type: "transactions" | "tenants" | "properties" | "products" | "customers" | "suppliers" | "opening-balances";
    fileName: string;
    rowCount: number;
    mapping: Record<string, string>;
    results: {
        created: number;
        updated: number;
        skipped: number;
        errors: number;
    };
    created: {
        type: string;
        id: string;
    }[];
    byId: string;
    at: string;
    undoUntil: string;
    status: "done" | "partial" | "undone";
    previous?: Record<string, {
        openingBalance: number;
        openingDate: string;
    }> | undefined;
    undoneAt?: string | undefined;
    kept?: {
        type: string;
        id: string;
    }[] | undefined;
}>;
export type OpeningBalanceRow = {
    accountId: string;
    balance: number;
};
/** Sets each account's opening balance on the books start date. Blocked in a closed (locked) month. */
export declare const importOpeningBalances: (rows: OpeningBalanceRow[], fileName: string) => Promise<{
    id: string;
    type: "transactions" | "tenants" | "properties" | "products" | "customers" | "suppliers" | "opening-balances";
    fileName: string;
    rowCount: number;
    mapping: Record<string, string>;
    results: {
        created: number;
        updated: number;
        skipped: number;
        errors: number;
    };
    created: {
        type: string;
        id: string;
    }[];
    byId: string;
    at: string;
    undoUntil: string;
    status: "done" | "partial" | "undone";
    previous?: Record<string, {
        openingBalance: number;
        openingDate: string;
    }> | undefined;
    undoneAt?: string | undefined;
    kept?: {
        type: string;
        id: string;
    }[] | undefined;
}>;
export type TransactionRow = {
    accountId: string;
    date: string;
    amount: number;
    description: string;
};
/** Bank lines go to the reconciliation inbox as unmatched statement lines, never posted directly. */
export declare const importTransactions: (rows: TransactionRow[], fileName: string) => Promise<{
    id: string;
    type: "transactions" | "tenants" | "properties" | "products" | "customers" | "suppliers" | "opening-balances";
    fileName: string;
    rowCount: number;
    mapping: Record<string, string>;
    results: {
        created: number;
        updated: number;
        skipped: number;
        errors: number;
    };
    created: {
        type: string;
        id: string;
    }[];
    byId: string;
    at: string;
    undoUntil: string;
    status: "done" | "partial" | "undone";
    previous?: Record<string, {
        openingBalance: number;
        openingDate: string;
    }> | undefined;
    undoneAt?: string | undefined;
    kept?: {
        type: string;
        id: string;
    }[] | undefined;
}>;
/** Within 24 h: removes untouched records, keeps the rest (reported), reverses opening balances. */
export declare const undoImport: (id: string) => Promise<{
    kept: {
        type: string;
        id: string;
    }[];
}>;
export type RunImportInput = {
    type: ImportType;
    fileName: string;
    /** Mapped rows (field key → cell text), already fixed by the user. */
    rows: Record<string, string>[];
    mapping?: Record<string, string>;
    /** Total rows in the file, for the job record (rows not sent are skipped). */
    fileRows?: number;
    /** Continue an earlier chunk of the same import. */
    jobId?: string;
};
/**
 * Re-checks the rows with the same pure checker the browser used, creates every importable row
 * and records (or extends) one ImportJob. Errors and duplicates are skipped, never imported.
 */
export declare const runImport: (input: RunImportInput) => Promise<{
    id: string;
    type: "transactions" | "tenants" | "properties" | "products" | "customers" | "suppliers" | "opening-balances";
    fileName: string;
    rowCount: number;
    mapping: Record<string, string>;
    results: {
        created: number;
        updated: number;
        skipped: number;
        errors: number;
    };
    created: {
        type: string;
        id: string;
    }[];
    byId: string;
    at: string;
    undoUntil: string;
    status: "done" | "partial" | "undone";
    previous?: Record<string, {
        openingBalance: number;
        openingDate: string;
    }> | undefined;
    undoneAt?: string | undefined;
    kept?: {
        type: string;
        id: string;
    }[] | undefined;
}>;
export declare const getImportJob: (id: string) => Promise<{
    id: string;
    type: "transactions" | "tenants" | "properties" | "products" | "customers" | "suppliers" | "opening-balances";
    fileName: string;
    rowCount: number;
    mapping: Record<string, string>;
    results: {
        created: number;
        updated: number;
        skipped: number;
        errors: number;
    };
    created: {
        type: string;
        id: string;
    }[];
    byId: string;
    at: string;
    undoUntil: string;
    status: "done" | "partial" | "undone";
    previous?: Record<string, {
        openingBalance: number;
        openingDate: string;
    }> | undefined;
    undoneAt?: string | undefined;
    kept?: {
        type: string;
        id: string;
    }[] | undefined;
}>;
/** Ids still undoable vs kept, for the confirm text ("3 will be kept"). */
export declare const undoPreview: (id: string) => Promise<{
    kept: number;
    removable: number;
}>;
