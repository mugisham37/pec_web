/** Types of `data/api/compliance`: the shape `data/remote/compliance` implements. Types only, no runtime code. */
import type { Contract, TaxReturn } from "../../domain/index.ts";
import type { PageParams } from "../http/client.ts";
import { contractState, taxState } from "../selectors/compliance.ts";
import { fileReturnErrors, renewalErrors, contractErrors } from "../rules/compliance.ts";
export { fileReturnErrors, renewalErrors, contractErrors };
export declare const listTaxReturns: () => Promise<{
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
    amount: number | undefined;
    state: import("../selectors/compliance.ts").TaxState;
}[]>;
/** Register rows (with estimates), obligations and the current-month VAT figure for the hub. */
export declare const getTaxesHub: () => Promise<{
    rows: {
        expected: number | undefined;
        taxReturn: TaxReturn;
        state: import("../selectors/compliance.ts").TaxState;
        amount: number | undefined;
        estimate: boolean;
        label: string;
        period: string;
    }[];
    documents: {
        uploaderName: string | undefined;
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
    obligations: {
        id: "paye" | "wht" | "vat" | "cit" | "cit-prepayment" | "rssb";
        name: string;
        rateBps: number | null;
        frequency: "monthly" | "quarterly" | "yearly";
        dueDay: number;
        appliesTo: string;
    }[];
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
    vat: {
        outputBase: number;
        output: number;
        inputBase: number;
        input: number;
        excludedVat: number;
        payable: number;
        period: string;
    };
}>;
/** Bank/MoMo accounts that can pay RRA/RSSB, with balances. */
export declare const getPayAccounts: () => Promise<{
    id: string;
    name: string;
    balance: number;
}[]>;
/** Everything the VAT return page needs for one month. */
export declare const getVatReturn: (period: string) => Promise<{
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
    state: import("../selectors/compliance.ts").TaxState;
    amount: number | undefined;
    sheet: {
        output: import("../selectors/compliance.ts").VatLine[];
        input: import("../selectors/compliance.ts").VatLine[];
        excluded: import("../selectors/compliance.ts").VatDoc[];
        totals: {
            outputBase: number;
            output: number;
            inputBase: number;
            input: number;
            excludedVat: number;
            payable: number;
        };
    };
    previous: {
        period: string;
        totals: {
            outputBase: number;
            output: number;
            inputBase: number;
            input: number;
            excludedVat: number;
            payable: number;
        };
    };
    locked: boolean;
    closeStatus: "open" | "in-review" | "locked";
    reconciled: boolean;
    invoicesWithoutEbm: number;
    invoices: number;
    ackDocument: {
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
    } | undefined;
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
}>;
/** VAT only: marks the return ready to file. The month must be locked so the figures can't move. */
export declare const markVatReady: (id: string) => Promise<void>;
export type FileReturnInput = {
    id: string;
    filedAt: string;
    reference: string;
    amount: number;
    /** Acknowledgement PDF name (the upload itself is mocked). */
    ackFile: string;
    paidNow: boolean;
    accountId?: string;
    note?: string;
};
/** Records a return filed on the RRA portal: freezes the amount, stores the acknowledgement, optionally books the payment. */
export declare const markTaxFiled: (input: FileReturnInput) => Promise<{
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
}>;
/** Pays a filed return from a bank account and attaches the receipt. */
export declare const payTaxReturn: (id: string, accountId: string, receiptFile: string) => Promise<void>;
/** Logs an EBM receipt request to the suppliers behind excluded receipts. */
export declare const askSuppliersForEbm: (vendors: string[], message: string) => Promise<number>;
export declare const listContracts: () => Promise<{
    rows: {
        contract: {
            id: string;
            createdAt: string;
            ref: string;
            title: string;
            category: "sponsorship" | "lease" | "landlord-management" | "supplier" | "event-venue" | "employment" | "service";
            parties: {
                name: string;
                link?: {
                    type: string;
                    id: string;
                } | undefined;
            }[];
            departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
            ownerId: string;
            start: string;
            noticeDays: number;
            value: number;
            paymentTerms: string;
            status: "draft" | "pending-approval" | "active" | "terminated";
            confidential: boolean;
            createdBy?: string | undefined;
            end?: string | undefined;
            renewalDate?: string | undefined;
            archivedAt?: string | undefined;
            endingReason?: string | undefined;
            endingDecidedAt?: string | undefined;
            renewalOfId?: string | undefined;
            renewedById?: string | undefined;
            autoRenew?: boolean | undefined;
            scope?: string | undefined;
        };
        state: import("../selectors/compliance.ts").ContractState;
        monthly: number | undefined;
        owner: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            email: string;
            phone: string;
            role: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
            title: string;
            status: "active" | "invited" | "suspended";
            mfa: boolean;
            createdBy?: string | undefined;
            department?: "real-estate" | "events" | "ecommerce" | undefined;
            managerId?: string | undefined;
            approvalLimit?: number | undefined;
            accessEndsAt?: string | undefined;
            lastLoginAt?: string | undefined;
            invitedAt?: string | undefined;
        } | undefined;
    }[];
    kpis: {
        active: number;
        expiring: number;
        awaiting: number;
        expired: number;
    };
    scope: "real-estate" | "events" | "ecommerce" | undefined;
    users: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        email: string;
        phone: string;
        role: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
        title: string;
        status: "active" | "invited" | "suspended";
        mfa: boolean;
        createdBy?: string | undefined;
        department?: "real-estate" | "events" | "ecommerce" | undefined;
        managerId?: string | undefined;
        approvalLimit?: number | undefined;
        accessEndsAt?: string | undefined;
        lastLoginAt?: string | undefined;
        invitedAt?: string | undefined;
    }[];
}>;
export type ContractRowState = ReturnType<typeof contractState>;
export type TaxRowState = ReturnType<typeof taxState>;
export type ContractListParams = PageParams & {
    q?: string;
    status?: string;
    tab?: string;
    departmentId?: string;
    ownerId?: string;
};
/** Register table: filtered and sorted page of `listContracts` rows. */
export declare const listContractsPage: (p: ContractListParams) => Promise<import("../http/client.ts").Page<{
    contract: {
        id: string;
        createdAt: string;
        ref: string;
        title: string;
        category: "sponsorship" | "lease" | "landlord-management" | "supplier" | "event-venue" | "employment" | "service";
        parties: {
            name: string;
            link?: {
                type: string;
                id: string;
            } | undefined;
        }[];
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        ownerId: string;
        start: string;
        noticeDays: number;
        value: number;
        paymentTerms: string;
        status: "draft" | "pending-approval" | "active" | "terminated";
        confidential: boolean;
        createdBy?: string | undefined;
        end?: string | undefined;
        renewalDate?: string | undefined;
        archivedAt?: string | undefined;
        endingReason?: string | undefined;
        endingDecidedAt?: string | undefined;
        renewalOfId?: string | undefined;
        renewedById?: string | undefined;
        autoRenew?: boolean | undefined;
        scope?: string | undefined;
    };
    state: import("../selectors/compliance.ts").ContractState;
    monthly: number | undefined;
    owner: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        email: string;
        phone: string;
        role: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
        title: string;
        status: "active" | "invited" | "suspended";
        mfa: boolean;
        createdBy?: string | undefined;
        department?: "real-estate" | "events" | "ecommerce" | undefined;
        managerId?: string | undefined;
        approvalLimit?: number | undefined;
        accessEndsAt?: string | undefined;
        lastLoginAt?: string | undefined;
        invitedAt?: string | undefined;
    } | undefined;
}>>;
export declare const getContract: (ref: string) => Promise<{
    contract: {
        id: string;
        createdAt: string;
        ref: string;
        title: string;
        category: "sponsorship" | "lease" | "landlord-management" | "supplier" | "event-venue" | "employment" | "service";
        parties: {
            name: string;
            link?: {
                type: string;
                id: string;
            } | undefined;
        }[];
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        ownerId: string;
        start: string;
        noticeDays: number;
        value: number;
        paymentTerms: string;
        status: "draft" | "pending-approval" | "active" | "terminated";
        confidential: boolean;
        createdBy?: string | undefined;
        end?: string | undefined;
        renewalDate?: string | undefined;
        archivedAt?: string | undefined;
        endingReason?: string | undefined;
        endingDecidedAt?: string | undefined;
        renewalOfId?: string | undefined;
        renewedById?: string | undefined;
        autoRenew?: boolean | undefined;
        scope?: string | undefined;
    };
    state: import("../selectors/compliance.ts").ContractState;
    monthly: number | undefined;
    owner: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        email: string;
        phone: string;
        role: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
        title: string;
        status: "active" | "invited" | "suspended";
        mfa: boolean;
        createdBy?: string | undefined;
        department?: "real-estate" | "events" | "ecommerce" | undefined;
        managerId?: string | undefined;
        approvalLimit?: number | undefined;
        accessEndsAt?: string | undefined;
        lastLoginAt?: string | undefined;
        invitedAt?: string | undefined;
    } | undefined;
    payments: import("../selectors/compliance.ts").ContractPayment[];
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
    renewal: {
        id: string;
        createdAt: string;
        ref: string;
        title: string;
        category: "sponsorship" | "lease" | "landlord-management" | "supplier" | "event-venue" | "employment" | "service";
        parties: {
            name: string;
            link?: {
                type: string;
                id: string;
            } | undefined;
        }[];
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        ownerId: string;
        start: string;
        noticeDays: number;
        value: number;
        paymentTerms: string;
        status: "draft" | "pending-approval" | "active" | "terminated";
        confidential: boolean;
        createdBy?: string | undefined;
        end?: string | undefined;
        renewalDate?: string | undefined;
        archivedAt?: string | undefined;
        endingReason?: string | undefined;
        endingDecidedAt?: string | undefined;
        renewalOfId?: string | undefined;
        renewedById?: string | undefined;
        autoRenew?: boolean | undefined;
        scope?: string | undefined;
    } | undefined;
    previous: {
        id: string;
        createdAt: string;
        ref: string;
        title: string;
        category: "sponsorship" | "lease" | "landlord-management" | "supplier" | "event-venue" | "employment" | "service";
        parties: {
            name: string;
            link?: {
                type: string;
                id: string;
            } | undefined;
        }[];
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        ownerId: string;
        start: string;
        noticeDays: number;
        value: number;
        paymentTerms: string;
        status: "draft" | "pending-approval" | "active" | "terminated";
        confidential: boolean;
        createdBy?: string | undefined;
        end?: string | undefined;
        renewalDate?: string | undefined;
        archivedAt?: string | undefined;
        endingReason?: string | undefined;
        endingDecidedAt?: string | undefined;
        renewalOfId?: string | undefined;
        renewedById?: string | undefined;
        autoRenew?: boolean | undefined;
        scope?: string | undefined;
    } | undefined;
    budget: {
        fiscalYear: number;
        total: number;
    } | undefined;
    link: {
        type: string;
        id: string;
    } | undefined;
    linkName: {
        label: string;
        href: string;
    } | undefined;
    department: string;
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
    users: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        email: string;
        phone: string;
        role: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
        title: string;
        status: "active" | "invited" | "suspended";
        mfa: boolean;
        createdBy?: string | undefined;
        department?: "real-estate" | "events" | "ecommerce" | undefined;
        managerId?: string | undefined;
        approvalLimit?: number | undefined;
        accessEndsAt?: string | undefined;
        lastLoginAt?: string | undefined;
        invitedAt?: string | undefined;
    }[];
}>;
export declare const archiveContract: (id: string) => Promise<void>;
export declare const restoreContract: (id: string) => Promise<void>;
export declare const changeContractOwner: (id: string, ownerId: string) => Promise<string>;
/** Decision not to renew: party is told `noticeDays` before the end. */
export declare const letContractEnd: (id: string, reason: string) => Promise<void>;
export declare const undoLetEnd: (id: string) => Promise<void>;
export type RenewalInput = {
    monthly: number;
    start: string;
    months: number;
};
/** Creates the next-term draft from a contract (same parties and terms, new price and dates). */
export declare const startRenewal: (id: string, input: RenewalInput) => Promise<{
    id: string;
    createdAt: string;
    ref: string;
    title: string;
    category: "sponsorship" | "lease" | "landlord-management" | "supplier" | "event-venue" | "employment" | "service";
    parties: {
        name: string;
        link?: {
            type: string;
            id: string;
        } | undefined;
    }[];
    departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
    ownerId: string;
    start: string;
    noticeDays: number;
    value: number;
    paymentTerms: string;
    status: "draft" | "pending-approval" | "active" | "terminated";
    confidential: boolean;
    createdBy?: string | undefined;
    end?: string | undefined;
    renewalDate?: string | undefined;
    archivedAt?: string | undefined;
    endingReason?: string | undefined;
    endingDecidedAt?: string | undefined;
    renewalOfId?: string | undefined;
    renewedById?: string | undefined;
    autoRenew?: boolean | undefined;
    scope?: string | undefined;
}>;
export type ContractInput = {
    title: string;
    category: Contract["category"];
    party: string;
    departmentId: Contract["departmentId"];
    ownerId: string;
    start: string;
    end: string;
    value: number;
    paymentTerms: string;
    noticeDays: number;
    scope?: string;
};
/** New contract (draft until signed). */
export declare const createContract: (i: ContractInput) => Promise<{
    id: string;
    createdAt: string;
    ref: string;
    title: string;
    category: "sponsorship" | "lease" | "landlord-management" | "supplier" | "event-venue" | "employment" | "service";
    parties: {
        name: string;
        link?: {
            type: string;
            id: string;
        } | undefined;
    }[];
    departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
    ownerId: string;
    start: string;
    noticeDays: number;
    value: number;
    paymentTerms: string;
    status: "draft" | "pending-approval" | "active" | "terminated";
    confidential: boolean;
    createdBy?: string | undefined;
    end?: string | undefined;
    renewalDate?: string | undefined;
    archivedAt?: string | undefined;
    endingReason?: string | undefined;
    endingDecidedAt?: string | undefined;
    renewalOfId?: string | undefined;
    renewedById?: string | undefined;
    autoRenew?: boolean | undefined;
    scope?: string | undefined;
}>;
/** Every step of the contract's approval route is approved (true when it has none). */
export declare const contractApproved: (id: string) => boolean;
/** Both sides signed: the draft becomes active (contracts above the threshold need approval first). */
export declare const markContractSigned: (id: string) => Promise<void>;
export declare const resendForSignature: (id: string) => Promise<string>;
export declare const duplicateContract: (id: string) => Promise<{
    id: string;
    createdAt: string;
    ref: string;
    title: string;
    category: "sponsorship" | "lease" | "landlord-management" | "supplier" | "event-venue" | "employment" | "service";
    parties: {
        name: string;
        link?: {
            type: string;
            id: string;
        } | undefined;
    }[];
    departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
    ownerId: string;
    start: string;
    noticeDays: number;
    value: number;
    paymentTerms: string;
    status: "draft" | "pending-approval" | "active" | "terminated";
    confidential: boolean;
    createdBy?: string | undefined;
    end?: string | undefined;
    renewalDate?: string | undefined;
    archivedAt?: string | undefined;
    endingReason?: string | undefined;
    endingDecidedAt?: string | undefined;
    renewalOfId?: string | undefined;
    renewedById?: string | undefined;
    autoRenew?: boolean | undefined;
    scope?: string | undefined;
}>;
/** Stores a new signed copy / amendment (version bumps; old versions stay). */
export declare const uploadContractDocument: (id: string, fileName: string, sizeBytes: number) => Promise<number>;
export declare const listDocuments: (folder?: string) => Promise<{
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
}[]>;
