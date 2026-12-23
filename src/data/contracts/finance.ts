/** Types of `data/api/finance`: the shape `data/remote/finance` implements. Types only, no runtime code. */
import type { Bill, DepartmentId, Invoice } from "../../domain/index.ts";
import { type BillView, type PnlColumn, type Span, type TxFilter } from "../selectors/finance-views.ts";
import { splitErrors, invoiceIssueErrors, billErrors } from "../rules/finance.ts";
export { splitErrors, invoiceIssueErrors, billErrors };
export declare const undoFinance: (token: string) => Promise<void>;
export declare const getFinanceOverview: (cur: Span, prev: Span) => Promise<{
    cash: {
        rows: {
            trend: number[];
            account: {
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
            };
            balance: number;
        }[];
        deltaVsLastMonth: number;
        total: number;
    };
    pnl: {
        rows: import("../selectors/finance.ts").PnlRow[];
        income: number;
        expenses: number;
        net: number;
        margin: number;
    };
    prev: {
        rows: import("../selectors/finance.ts").PnlRow[];
        income: number;
        expenses: number;
        net: number;
        margin: number;
    };
    series: {
        partial: boolean;
        period: string;
        income: number;
        expenses: number;
        net: number;
    }[];
    byDept: {
        dept: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        amount: number;
    }[];
    receivables: {
        current: number;
        d1_30: number;
        d31_60: number;
        d60plus: number;
        total: number;
    };
    overdue: number;
    payables: {
        total: number;
        thisWeek: number;
        later: number;
        countThisWeek: number;
        toReview: number;
    };
    receipts: {
        count: number;
        amount: number;
    };
    closedTo: string | undefined;
}>;
/** `cursor`/`limit` page the server list; the demo returns every row. */
export declare const getTransactions: (f: TxFilter & {
    sort?: string;
    cursor?: string;
    limit?: number;
}) => Promise<{
    nextCursor: string | null;
    rows: {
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
    counts: Record<import("../selectors/finance-views.ts").TxView, number>;
    totals: {
        in: number;
        out: number;
        net: number;
    };
}>;
export declare const getTransaction: (ref: string) => Promise<{
    tx: {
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
    };
    account: {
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
    };
    candidates: import("../selectors/finance-views.ts").MatchCandidate[];
    linked: {
        id: string;
        createdAt: string;
        ref: string;
        customer: {
            name: string;
            tin?: string | undefined;
            link?: {
                type: string;
                id: string;
            } | undefined;
            email?: string | undefined;
            phone?: string | undefined;
            address?: string | undefined;
        };
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        lines: {
            id: string;
            description: string;
            quantity: number;
            unitPrice: number;
            vat: "standard" | "zero" | "exempt";
        }[];
        issueDate: string;
        dueDate: string;
        status: "void" | "draft" | "paid" | "issued";
        createdBy?: string | undefined;
        ebmNumber?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
        sentVia?: ("email" | "sms")[] | undefined;
        voidReason?: string | undefined;
    } | undefined;
    pair: {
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
    } | undefined;
    locked: boolean;
}>;
/** Books a money-in line against an open invoice: invoice paid, line categorised like the invoice. */
export declare const matchTransaction: (txId: string, invoiceId: string) => Promise<{
    token: string;
    invoice: {
        id: string;
        createdAt: string;
        ref: string;
        customer: {
            name: string;
            tin?: string | undefined;
            link?: {
                type: string;
                id: string;
            } | undefined;
            email?: string | undefined;
            phone?: string | undefined;
            address?: string | undefined;
        };
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        lines: {
            id: string;
            description: string;
            quantity: number;
            unitPrice: number;
            vat: "standard" | "zero" | "exempt";
        }[];
        issueDate: string;
        dueDate: string;
        status: "void" | "draft" | "paid" | "issued";
        createdBy?: string | undefined;
        ebmNumber?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
        sentVia?: ("email" | "sms")[] | undefined;
        voidReason?: string | undefined;
    };
    overpaid: number;
}>;
export declare const categoriseTransaction: (txId: string, input: {
    ledgerCode: string;
    departmentId: DepartmentId;
}) => Promise<{
    token: string;
    category: string;
}>;
/** Pairs the line with its opposite leg on another own account (found ±3 days, or created). */
export declare const markAsTransfer: (txId: string, counterAccountId: string) => Promise<{
    token: string;
    counter: string;
    found: boolean;
}>;
export declare const excludeTransaction: (txId: string) => Promise<{
    token: string;
}>;
export type SplitPart = {
    amount: number;
    ledgerCode: string;
    departmentId: DepartmentId;
};
export declare const splitTransaction: (txId: string, parts: SplitPart[]) => Promise<{
    token: string;
}>;
/** P&L by department; department-scoped viewers only see their own column's transactions. */
export declare const getPnl: (cur: Span, cmp: Span) => Promise<{
    locked: boolean;
    scope: "real-estate" | "events" | "ecommerce" | undefined;
    lines: import("../selectors/finance-views.ts").PnlLine[];
    revenue: {
        values: Record<PnlColumn, number>;
        total: number;
        compare: number;
    };
    cost: {
        values: Record<PnlColumn, number>;
        total: number;
        compare: number;
    };
    opex: {
        values: Record<PnlColumn, number>;
        total: number;
        compare: number;
    };
    gross: {
        values: Record<PnlColumn, number>;
        total: number;
        compare: number;
    };
    costs: {
        values: Record<PnlColumn, number>;
        total: number;
        compare: number;
    };
    net: {
        values: Record<PnlColumn, number>;
        total: number;
        compare: number;
    };
}>;
/** Trial balance at `asOf` (and the month end before, for the change column). */
export declare const getTrialBalance: (asOf: string) => Promise<{
    asOf: string;
    locked: boolean;
    rows: import("../selectors/statements.ts").TbRow[];
    totals: {
        debit: number;
        credit: number;
    };
    balanced: boolean;
}>;
export declare const getBalanceSheet: (asOf: string, compareAsOf: string) => Promise<{
    current: {
        assets: import("../selectors/statements.ts").BsLine[];
        liabilities: import("../selectors/statements.ts").BsLine[];
        equity: import("../selectors/statements.ts").BsLine[];
        totals: {
            assets: number;
            liabilities: number;
            equity: number;
        };
        balanced: boolean;
    };
    compare: {
        assets: import("../selectors/statements.ts").BsLine[];
        liabilities: import("../selectors/statements.ts").BsLine[];
        equity: import("../selectors/statements.ts").BsLine[];
        totals: {
            assets: number;
            liabilities: number;
            equity: number;
        };
        balanced: boolean;
    };
    locked: boolean;
}>;
export declare const getPnlDrill: (code: string, col: PnlColumn | "total", span: Span) => Promise<{
    rows: {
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
    name: string;
}>;
export declare const getBudgetOverview: (fy: number) => Promise<{
    fy: number;
    rows: {
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        budget: number;
        spent: number;
        committed: number;
        remaining: number;
        used: number;
        status: import("../selectors/finance-views.ts").BudgetStatus;
        lines: {
            ledgerCode: string;
            name: string;
            budget: number;
            spent: number;
            committed: number;
            left: number;
            used: number;
            status: import("../selectors/finance-views.ts").BudgetStatus;
        }[];
        commits: {
            ledgerCode: string;
            ref: string;
            title: string;
            amount: number;
            href: string;
        }[];
    }[];
    total: {
        budget: number;
        spent: number;
        committed: number;
        remaining: number;
    };
    elapsed: number;
    years: number[];
}>;
export type BudgetChange = {
    departmentId: DepartmentId;
    fiscalYear: number;
    type: "increase" | "decrease" | "move";
    fromCode?: string;
    toCode: string;
    amount: number;
    reason: string;
};
/** Finance and the CEO change budgets directly; department managers send a request to the finance manager. */
export declare const changeBudget: (c: BudgetChange) => Promise<{
    applied: false;
    approver: string;
    token?: undefined;
} | {
    applied: true;
    token: string;
    approver?: undefined;
}>;
export declare const listInvoices: () => Promise<{
    invoice: {
        id: string;
        createdAt: string;
        ref: string;
        customer: {
            name: string;
            tin?: string | undefined;
            link?: {
                type: string;
                id: string;
            } | undefined;
            email?: string | undefined;
            phone?: string | undefined;
            address?: string | undefined;
        };
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        lines: {
            id: string;
            description: string;
            quantity: number;
            unitPrice: number;
            vat: "standard" | "zero" | "exempt";
        }[];
        issueDate: string;
        dueDate: string;
        status: "void" | "draft" | "paid" | "issued";
        createdBy?: string | undefined;
        ebmNumber?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
        sentVia?: ("email" | "sms")[] | undefined;
        voidReason?: string | undefined;
    };
    state: import("../selectors/finance.ts").InvoiceState;
    totals: {
        subtotal: number;
        vat: number;
        total: number;
    };
}[]>;
export declare const getInvoice: (ref: string) => Promise<{
    invoice: {
        id: string;
        createdAt: string;
        ref: string;
        customer: {
            name: string;
            tin?: string | undefined;
            link?: {
                type: string;
                id: string;
            } | undefined;
            email?: string | undefined;
            phone?: string | undefined;
            address?: string | undefined;
        };
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        lines: {
            id: string;
            description: string;
            quantity: number;
            unitPrice: number;
            vat: "standard" | "zero" | "exempt";
        }[];
        issueDate: string;
        dueDate: string;
        status: "void" | "draft" | "paid" | "issued";
        createdBy?: string | undefined;
        ebmNumber?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
        sentVia?: ("email" | "sms")[] | undefined;
        voidReason?: string | undefined;
    };
    state: import("../selectors/finance.ts").InvoiceState;
    totals: {
        subtotal: number;
        vat: number;
        total: number;
    };
    payment: {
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
    } | undefined;
    order: {
        ref: string;
    } | undefined;
}>;
export type InvoiceDraft = Pick<Invoice, "customer" | "departmentId" | "lines" | "dueDate" | "issueDate">;
export declare const createInvoice: (input: InvoiceDraft) => Promise<{
    id: string;
    createdAt: string;
    ref: string;
    customer: {
        name: string;
        tin?: string | undefined;
        link?: {
            type: string;
            id: string;
        } | undefined;
        email?: string | undefined;
        phone?: string | undefined;
        address?: string | undefined;
    };
    departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
    lines: {
        id: string;
        description: string;
        quantity: number;
        unitPrice: number;
        vat: "standard" | "zero" | "exempt";
    }[];
    issueDate: string;
    dueDate: string;
    status: "void" | "draft" | "paid" | "issued";
    createdBy?: string | undefined;
    ebmNumber?: string | undefined;
    paidAt?: string | undefined;
    transactionId?: string | undefined;
    sentVia?: ("email" | "sms")[] | undefined;
    voidReason?: string | undefined;
}>;
export declare const saveInvoiceDraft: (id: string, patch: Partial<InvoiceDraft>) => Promise<{
    savedAt: string;
}>;
export declare const discardInvoiceDraft: (id: string) => Promise<void>;
/** Issues a draft: EBM number from RRA (mocked) and the invoice is locked. Needs Finance (transactions:create). */
export declare const issueInvoice: (id: string, sentVia?: ("email" | "sms")[]) => Promise<{
    ebmNumber: string;
    total: number;
}>;
export declare const voidInvoice: (id: string, reason: string) => Promise<void>;
export declare const recordInvoicePayment: (id: string, accountId: string) => Promise<void>;
export declare const listBills: () => Promise<{
    bill: {
        id: string;
        createdAt: string;
        ref: string;
        supplierName: string;
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        ledgerCode: string;
        description: string;
        net: number;
        vat: number;
        withholding: number;
        billDate: string;
        dueDate: string;
        status: "void" | "draft" | "pending-approval" | "approved" | "paid";
        createdBy?: string | undefined;
        supplierId?: string | undefined;
        supplierRef?: string | undefined;
        source?: {
            type: string;
            id: string;
        } | undefined;
        ebmNumber?: string | undefined;
        capturedFrom?: "email" | "upload" | "manual" | undefined;
        scheduledFor?: string | undefined;
        payFromAccountId?: string | undefined;
        rejectReason?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
    };
    total: number;
}[]>;
export declare const getBills: (view: BillView) => Promise<{
    rows: {
        id: string;
        createdAt: string;
        ref: string;
        supplierName: string;
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        ledgerCode: string;
        description: string;
        net: number;
        vat: number;
        withholding: number;
        billDate: string;
        dueDate: string;
        status: "void" | "draft" | "pending-approval" | "approved" | "paid";
        createdBy?: string | undefined;
        supplierId?: string | undefined;
        supplierRef?: string | undefined;
        source?: {
            type: string;
            id: string;
        } | undefined;
        ebmNumber?: string | undefined;
        capturedFrom?: "email" | "upload" | "manual" | undefined;
        scheduledFor?: string | undefined;
        payFromAccountId?: string | undefined;
        rejectReason?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
    }[];
    counts: Record<BillView, number>;
}>;
export declare const getBill: (ref: string) => Promise<{
    approvals: {
        id: string;
        createdAt: string;
        subject: {
            type: "requisition" | "bill" | "payout" | "purchase-order" | "refund" | "stock-write-off" | "contract" | "price-change" | "tax-return" | "commission-adjustment";
            id: string;
            ref: string;
        };
        title: string;
        amount: number;
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        requesterId: string;
        step: number;
        approverRole: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
        decision: "skipped" | "changes-requested" | "approved" | "rejected" | "pending";
        dueAt: string;
        createdBy?: string | undefined;
        approverId?: string | undefined;
        comment?: string | undefined;
        decidedAt?: string | undefined;
        delegateOf?: string | undefined;
    }[];
    duplicate: {
        id: string;
        createdAt: string;
        ref: string;
        supplierName: string;
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        ledgerCode: string;
        description: string;
        net: number;
        vat: number;
        withholding: number;
        billDate: string;
        dueDate: string;
        status: "void" | "draft" | "pending-approval" | "approved" | "paid";
        createdBy?: string | undefined;
        supplierId?: string | undefined;
        supplierRef?: string | undefined;
        source?: {
            type: string;
            id: string;
        } | undefined;
        ebmNumber?: string | undefined;
        capturedFrom?: "email" | "upload" | "manual" | undefined;
        scheduledFor?: string | undefined;
        payFromAccountId?: string | undefined;
        rejectReason?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
    } | undefined;
    last: {
        id: string;
        createdAt: string;
        ref: string;
        supplierName: string;
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        ledgerCode: string;
        description: string;
        net: number;
        vat: number;
        withholding: number;
        billDate: string;
        dueDate: string;
        status: "void" | "draft" | "pending-approval" | "approved" | "paid";
        createdBy?: string | undefined;
        supplierId?: string | undefined;
        supplierRef?: string | undefined;
        source?: {
            type: string;
            id: string;
        } | undefined;
        ebmNumber?: string | undefined;
        capturedFrom?: "email" | "upload" | "manual" | undefined;
        scheduledFor?: string | undefined;
        payFromAccountId?: string | undefined;
        rejectReason?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
    };
    bill: {
        id: string;
        createdAt: string;
        ref: string;
        supplierName: string;
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        ledgerCode: string;
        description: string;
        net: number;
        vat: number;
        withholding: number;
        billDate: string;
        dueDate: string;
        status: "void" | "draft" | "pending-approval" | "approved" | "paid";
        createdBy?: string | undefined;
        supplierId?: string | undefined;
        supplierRef?: string | undefined;
        source?: {
            type: string;
            id: string;
        } | undefined;
        ebmNumber?: string | undefined;
        capturedFrom?: "email" | "upload" | "manual" | undefined;
        scheduledFor?: string | undefined;
        payFromAccountId?: string | undefined;
        rejectReason?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
    };
    total: number;
}>;
export type BillPatch = Partial<Pick<Bill, "supplierName" | "supplierRef" | "billDate" | "dueDate" | "net" | "vat" | "withholding" | "departmentId" | "ledgerCode" | "ebmNumber" | "payFromAccountId" | "description">>;
export declare const saveBill: (id: string, patch: BillPatch) => Promise<void>;
export declare const rejectBill: (id: string, reason: string, notifySupplier: boolean) => Promise<{
    token: string;
}>;
export declare const scheduleBill: (id: string, date: string, accountId: string) => Promise<void>;
export declare const unscheduleBill: (id: string) => Promise<void>;
/**
 * Approves a reviewed bill. Within the user's limit it's approved now (and paid when `payFrom` is given);
 * above it, the bill goes to the approval route (S37) and waits.
 */
export declare const approveBill: (id: string, payFrom?: string) => Promise<{
    status: "pending-approval";
    approver: string;
} | {
    status: "approved";
    approver?: undefined;
} | {
    reference: string;
    total: number;
    status: "paid";
    approver?: undefined;
}>;
/** Approves (within limit) every selected bill waiting for review. Returns how many were approved vs sent on. */
export declare const approveBills: (ids: string[]) => Promise<{
    approved: number;
    routed: number;
}>;
export type TransferInput = {
    fromId: string;
    toId: string;
    amount: number;
    purpose: string;
    date?: string;
};
/** Moves money between own accounts: two linked transactions, plus the bank fee charged to the sender. */
export declare const transfer: (input: TransferInput) => Promise<{
    transferId: string;
    reference: string;
    fee: number;
}>;
/** Undo a transfer: voids both legs and the fee. */
export declare const reverseTransfer: (transferId: string) => Promise<void>;
export declare const listReconciliations: () => Promise<{
    account: {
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
    };
    rec: {
        id: string;
        createdAt: string;
        accountId: string;
        period: string;
        statementClosing: number;
        status: "reconciled" | "in-progress";
        createdBy?: string | undefined;
        reconciledById?: string | undefined;
    } | undefined;
    last: {
        id: string;
        createdAt: string;
        accountId: string;
        period: string;
        statementClosing: number;
        status: "reconciled" | "in-progress";
        createdBy?: string | undefined;
        reconciledById?: string | undefined;
    };
    lines: number;
    unmatched: number;
    balance: number;
}[]>;
export declare const getReconciliation: (accountSlug: string, period: string) => Promise<{
    account: {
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
    };
    lastDone: {
        id: string;
        createdAt: string;
        accountId: string;
        period: string;
        statementClosing: number;
        status: "reconciled" | "in-progress";
        createdBy?: string | undefined;
        reconciledById?: string | undefined;
    };
    lastBy: string | undefined;
    rec: {
        id: string;
        createdAt: string;
        accountId: string;
        period: string;
        statementClosing: number;
        status: "reconciled" | "in-progress";
        createdBy?: string | undefined;
        reconciledById?: string | undefined;
    } | undefined;
    lines: {
        id: string;
        accountId: string;
        date: string;
        amount: number;
        description: string;
        matchedTransactionId?: string | undefined;
    }[];
    empty: true;
    start?: undefined;
    end?: undefined;
    books?: undefined;
    unmatchedBank?: undefined;
    outstanding?: undefined;
    matched?: undefined;
    closing?: undefined;
    outstandingSum?: undefined;
    adjusted?: undefined;
    booksBalance?: undefined;
    difference?: undefined;
} | {
    account: {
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
    };
    lastDone: {
        id: string;
        createdAt: string;
        accountId: string;
        period: string;
        statementClosing: number;
        status: "reconciled" | "in-progress";
        createdBy?: string | undefined;
        reconciledById?: string | undefined;
    };
    lastBy: string | undefined;
    rec: {
        id: string;
        createdAt: string;
        accountId: string;
        period: string;
        statementClosing: number;
        status: "reconciled" | "in-progress";
        createdBy?: string | undefined;
        reconciledById?: string | undefined;
    } | undefined;
    lines: {
        id: string;
        accountId: string;
        date: string;
        amount: number;
        description: string;
        matchedTransactionId?: string | undefined;
    }[];
    empty: false;
    start: string;
    end: string;
    books: {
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
    unmatchedBank: {
        id: string;
        accountId: string;
        date: string;
        amount: number;
        description: string;
        matchedTransactionId?: string | undefined;
    }[];
    outstanding: {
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
    matched: number;
    closing: number;
    outstandingSum: number;
    adjusted: number;
    booksBalance: number;
    difference: number;
}>;
export declare const matchStatementLine: (lineId: string, txId: string) => Promise<void>;
export declare const unmatchStatementLine: (lineId: string, _matchedTxId?: string) => Promise<{
    token: string;
}>;
/** Books a bank-only line (interest, charges) and matches it in one step. */
export declare const createEntryFromLine: (lineId: string, input: {
    ledgerCode: string;
    departmentId: DepartmentId;
}) => Promise<{
    token: string;
    name: string;
}>;
/** Mock import: the bank's statement for the month so far, one line per cleared book entry, auto-matched. */
export declare const importStatement: (accountId: string, period: string) => Promise<{
    lines: number;
}>;
export declare const finishReconciliation: (accountId: string, period: string) => Promise<void>;
export declare const getClose: (period: string) => Promise<{
    lockedBy: string | undefined;
    submittedBy: string | undefined;
    periods: {
        period: string;
        status: "open" | "in-review" | "locked";
    }[];
    activity: {
        actor: string;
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
    ownerName: (id?: string) => string | undefined;
    period: string;
    mc: {
        id: string;
        createdAt: string;
        period: string;
        checklist: {
            id: string;
            label: string;
            doneById?: string | undefined;
            doneAt?: string | undefined;
        }[];
        status: "open" | "in-review" | "locked";
        createdBy?: string | undefined;
        lockedById?: string | undefined;
        lockedAt?: string | undefined;
        submittedById?: string | undefined;
        reopenReason?: string | undefined;
    } | undefined;
    status: "open" | "in-review" | "locked";
    locked: boolean;
    tasks: import("../selectors/finance-views.ts").CloseTaskView[];
    counts: {
        done: number;
        "in-progress": number;
        blocked: number;
        "not-started": number;
    };
    open: number;
    pnl: {
        rows: import("../selectors/finance.ts").PnlRow[];
        income: number;
        expenses: number;
        net: number;
        margin: number;
    };
}>;
export declare const setCloseTask: (period: string, taskId: string, done: boolean) => Promise<void>;
/** S47 petty-cash count: ticks the task and posts the shortage/overage to the cash box so books match the count. */
export declare const countPettyCash: (period: string, counted: number) => Promise<{
    token: string;
    expected: number;
    diff: number;
    note: string;
}>;
/** Finance manager submits for the CEO; the CEO (or a finance manager when they are the only approver) locks. */
export declare const lockPeriod: (period: string) => Promise<{
    status: "in-review";
} | {
    status: "locked";
}>;
export declare const reopenPeriod: (period: string, reason: string) => Promise<void>;
/** Starts a close for a month that has none yet (template tasks, all open). */
export declare const startClose: (period: string) => Promise<void>;
export type NewAccount = {
    name: string;
    kind: "bank" | "momo" | "cash";
    institution: string;
    number: string;
    openingBalance: number;
};
export declare const createAccount: (input: NewAccount) => Promise<{
    id: string;
    slug: string;
    createdAt: string;
    createdBy: string;
    name: string;
    kind: "momo" | "bank" | "cash";
    institution: string;
    numberMasked: string;
    openingBalance: number;
    openingDate: string;
}>;
/** Names and balances the finance screens label rows with. */
export declare const getFinanceRefs: () => Promise<{
    rows: {
        trend: number[];
        account: {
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
        };
        balance: number;
    }[];
    ledgerAccounts: {
        code: string;
        name: string;
        type: "asset" | "income" | "expense" | "liability" | "equity";
    }[];
}>;
/** Companies an invoice can be billed to. */
export declare const getBillingParties: () => Promise<({
    type: "customer" | "tenant";
    id: string;
    name: string;
    tin: string | undefined;
    email: string | undefined;
    phone: string | undefined;
    address: string;
} | {
    type: "tenant";
    id: string;
    name: string;
    tin: string | undefined;
    email: string | undefined;
    phone: string | undefined;
    address: string | undefined;
})[]>;
export declare const getAccounts: () => Promise<{
    rows: {
        trend: number[];
        account: {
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
        };
        balance: number;
    }[];
    total: number;
}>;
export type InvoiceTab = "all" | "draft" | "issued" | "overdue" | "paid" | "void";
export declare const pageInvoices: (p: {
    q?: string;
    tab: InvoiceTab;
    sort?: string;
    cursor?: string;
    limit?: number;
}) => Promise<{
    counts: Record<InvoiceTab, number>;
    summary: {
        open: {
            amount: number;
            count: number;
        };
        overdue: {
            amount: number;
            count: number;
        };
        drafts: number;
    };
    items: {
        invoice: {
            id: string;
            createdAt: string;
            ref: string;
            customer: {
                name: string;
                tin?: string | undefined;
                link?: {
                    type: string;
                    id: string;
                } | undefined;
                email?: string | undefined;
                phone?: string | undefined;
                address?: string | undefined;
            };
            departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
            lines: {
                id: string;
                description: string;
                quantity: number;
                unitPrice: number;
                vat: "standard" | "zero" | "exempt";
            }[];
            issueDate: string;
            dueDate: string;
            status: "void" | "draft" | "paid" | "issued";
            createdBy?: string | undefined;
            ebmNumber?: string | undefined;
            paidAt?: string | undefined;
            transactionId?: string | undefined;
            sentVia?: ("email" | "sms")[] | undefined;
            voidReason?: string | undefined;
        };
        state: import("../selectors/finance.ts").InvoiceState;
        totals: {
            subtotal: number;
            vat: number;
            total: number;
        };
    }[];
    nextCursor: string | null;
    total: number;
}>;
export declare const pageBills: (p: {
    q?: string;
    view: BillView;
    sort?: string;
    cursor?: string;
    limit?: number;
}) => Promise<{
    counts: Record<BillView, number>;
    summary: {
        total: number;
        owed: {
            total: number;
            thisWeek: number;
            later: number;
            countThisWeek: number;
            toReview: number;
        };
    };
    items: {
        id: string;
        createdAt: string;
        ref: string;
        supplierName: string;
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        ledgerCode: string;
        description: string;
        net: number;
        vat: number;
        withholding: number;
        billDate: string;
        dueDate: string;
        status: "void" | "draft" | "pending-approval" | "approved" | "paid";
        createdBy?: string | undefined;
        supplierId?: string | undefined;
        supplierRef?: string | undefined;
        source?: {
            type: string;
            id: string;
        } | undefined;
        ebmNumber?: string | undefined;
        capturedFrom?: "email" | "upload" | "manual" | undefined;
        scheduledFor?: string | undefined;
        payFromAccountId?: string | undefined;
        rejectReason?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
    }[];
    nextCursor: string | null;
    total: number;
}>;
