/** Types of `data/api/payroll-tax`: the shape `data/remote/payroll-tax` implements. Types only, no runtime code. */
import { canPayDirect, payeFileErrors } from "../rules/payroll-tax.ts";
export { canPayDirect, payeFileErrors };
/** Everything the PAYE & RSSB page needs. */
export declare const getPayeReturn: (period: string) => Promise<{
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
    versions: {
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
    }[];
    canPayDirect: boolean;
    payments: {
        id: string;
        createdAt: string;
        ref: string;
        date: string;
        amount: number;
        direction: "out" | "in";
        accountId: string;
        ledgerCode: string;
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        method: "momo" | "airtel" | "bank" | "card" | "cash";
        description: string;
        counterparty: string;
        reference: string;
        status: "void" | "pending" | "cleared";
        createdBy?: string | undefined;
        source?: {
            type: string;
            id: string;
        } | undefined;
        transferId?: string | undefined;
    }[];
    documents: {
        id: string;
        createdAt: string;
        name: string;
        folder: "events" | "company" | "invoices" | "contracts" | "receipts" | "property" | "tax" | "hr";
        mime: "application/pdf" | "image/jpeg" | "image/png" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        sizeBytes: number;
        version: number;
        uploaderId: string;
        uploadedAt: string;
        locked: boolean;
        confidential: boolean;
        createdBy?: string | undefined;
        link?: {
            type: string;
            id: string;
        } | undefined;
        tags?: string[] | undefined;
    }[];
    history: {
        id: string;
        createdAt: string;
        actorId: string;
        action: "export" | "file" | "view" | "create" | "delete" | "approve" | "update" | "reject" | "login" | "sign-in-failed" | "permission-change" | "import" | "pay" | "transfer" | "post";
        entity: {
            type: string;
            id: string;
        };
        entityRef: string;
        summary: string;
        at: string;
        ip: string;
        createdBy?: string | undefined;
        diff?: Record<string, [unknown, unknown]> | undefined;
        module?: string | undefined;
        risk?: "low" | "medium" | "high" | undefined;
        device?: string | undefined;
        city?: string | undefined;
        sessionId?: string | undefined;
        before?: Record<string, unknown> | undefined;
        after?: Record<string, unknown> | undefined;
        reason?: string | undefined;
        affects?: string[] | undefined;
        onBehalfOf?: string | undefined;
        seq?: number | undefined;
        prevHash?: string | undefined;
        hash?: string | undefined;
    }[];
    previous: {
        period: string;
        filedAt: string;
        ack: string | undefined;
    };
    approverNames: {
        [k: string]: string;
    };
    period: string;
    rates: {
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
    };
    rows: import("../selectors/payroll-tax.ts").PayeRow[];
    groups: import("../selectors/payroll-tax.ts").PayeGroup[];
    totals: import("../../domain/payroll.ts").PayrollCalc;
    paye: {
        id: string;
        createdAt: string;
        ref: string;
        type: "paye" | "wht" | "vat" | "cit" | "cit-prepayment" | "rssb";
        period: string;
        dueDate: string;
        status: "draft" | "paid" | "filed";
        createdBy?: string | undefined;
        filedAmount?: number | undefined;
        filedAt?: string | undefined;
        paidAt?: string | undefined;
        acknowledgement?: string | undefined;
        transactionId?: string | undefined;
        readyAt?: string | undefined;
        note?: string | undefined;
    } | undefined;
    rssb: {
        id: string;
        createdAt: string;
        ref: string;
        type: "paye" | "wht" | "vat" | "cit" | "cit-prepayment" | "rssb";
        period: string;
        dueDate: string;
        status: "draft" | "paid" | "filed";
        createdBy?: string | undefined;
        filedAmount?: number | undefined;
        filedAt?: string | undefined;
        paidAt?: string | undefined;
        acknowledgement?: string | undefined;
        transactionId?: string | undefined;
        readyAt?: string | undefined;
        note?: string | undefined;
    } | undefined;
    status: "draft" | "paid" | "filed";
    payeAmount: number;
    rssbAmount: number;
    amount: number;
    dueDate: string;
    lateDays: number;
    penaltyEstimate: number;
    missingRssb: import("../selectors/payroll-tax.ts").PayeRow[];
    books: {
        posted: boolean;
        salaries: number;
        withheld: number;
        matches: boolean;
    };
    approval: {
        state: import("../selectors/payroll-tax.ts").TaxApprovalState;
        steps: import("../../domain/operations.ts").Approval[];
    };
}>;
/**
 * Books the month's payroll: salary expense per department (from the lines) out of the pay
 * account, and PAYE + employee RSSB withheld back in (they're paid to RRA/RSSB later).
 */
export declare const postPayroll: (period: string, accountId?: string) => Promise<{
    gross: number;
    net: number;
}>;
/** Starts the `tax-return` approval for paying the month's PAYE + RSSB. */
export declare const sendPayeForApproval: (period: string, note?: string) => Promise<{
    approver: string;
    route: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
}>;
export type PayeFileInput = {
    reference: string;
    filedAt: string;
    ackFile: string;
};
/** Files PAYE and RSSB together: amounts frozen from the worksheet, acknowledgement stored. */
export declare const markPayeFiled: (period: string, input: PayeFileInput) => Promise<{
    reference: string;
}>;
/**
 * Pays RRA (PAYE) and RSSB as two payments from one account. Needs the return filed, and either
 * the payer's own limit (finance manager / CEO) or an approved `tax-return` approval.
 */
export declare const payPayeReturn: (period: string, accountId: string) => Promise<{
    amount: number;
    account: string;
}>;
/** Stores the employee's RSSB number on this and later payroll lines. */
export declare const updateEmployeeRssb: (userId: string, rssbNumber: string) => Promise<void>;
export declare const getWhtReturn: (period: string) => Promise<{
    taxReturn: {
        id: string;
        createdAt: string;
        ref: string;
        type: "paye" | "wht" | "vat" | "cit" | "cit-prepayment" | "rssb";
        period: string;
        dueDate: string;
        status: "draft" | "paid" | "filed";
        createdBy?: string | undefined;
        filedAmount?: number | undefined;
        filedAt?: string | undefined;
        paidAt?: string | undefined;
        acknowledgement?: string | undefined;
        transactionId?: string | undefined;
        readyAt?: string | undefined;
        note?: string | undefined;
    };
    lines: import("../selectors/payroll-tax.ts").WhtLine[];
    total: number;
    amount: number;
    gross: number;
    missingTin: import("../selectors/payroll-tax.ts").WhtLine[];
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
    documents: {
        id: string;
        createdAt: string;
        name: string;
        folder: "events" | "company" | "invoices" | "contracts" | "receipts" | "property" | "tax" | "hr";
        mime: "application/pdf" | "image/jpeg" | "image/png" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        sizeBytes: number;
        version: number;
        uploaderId: string;
        uploadedAt: string;
        locked: boolean;
        confidential: boolean;
        createdBy?: string | undefined;
        link?: {
            type: string;
            id: string;
        } | undefined;
        tags?: string[] | undefined;
    }[];
    certificates: {
        id: string;
        createdAt: string;
        name: string;
        folder: "events" | "company" | "invoices" | "contracts" | "receipts" | "property" | "tax" | "hr";
        mime: "application/pdf" | "image/jpeg" | "image/png" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        sizeBytes: number;
        version: number;
        uploaderId: string;
        uploadedAt: string;
        locked: boolean;
        confidential: boolean;
        createdBy?: string | undefined;
        link?: {
            type: string;
            id: string;
        } | undefined;
        tags?: string[] | undefined;
    }[];
    history: {
        id: string;
        createdAt: string;
        actorId: string;
        action: "export" | "file" | "view" | "create" | "delete" | "approve" | "update" | "reject" | "login" | "sign-in-failed" | "permission-change" | "import" | "pay" | "transfer" | "post";
        entity: {
            type: string;
            id: string;
        };
        entityRef: string;
        summary: string;
        at: string;
        ip: string;
        createdBy?: string | undefined;
        diff?: Record<string, [unknown, unknown]> | undefined;
        module?: string | undefined;
        risk?: "low" | "medium" | "high" | undefined;
        device?: string | undefined;
        city?: string | undefined;
        sessionId?: string | undefined;
        before?: Record<string, unknown> | undefined;
        after?: Record<string, unknown> | undefined;
        reason?: string | undefined;
        affects?: string[] | undefined;
        onBehalfOf?: string | undefined;
        seq?: number | undefined;
        prevHash?: string | undefined;
        hash?: string | undefined;
    }[];
}>;
/** Issues the WHT certificate for one supplier payment (needs the supplier's TIN). */
export declare const issueWhtCertificate: (billId: string) => Promise<{
    id: string;
    existing: boolean;
}>;
