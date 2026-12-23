/** Types of `data/api/operations`: the shape `data/remote/operations` implements. Types only, no runtime code. */
import type { ApprovalRule, ApprovalSubject, Receipt, Requisition, Transaction } from "../../domain/index.ts";
import { homeDepartment, ruleProblems, canSeeAllRequisitions } from "../rules/operations.ts";
export { canSeeAllRequisitions, homeDepartment, ruleProblems };
export type RequisitionScope = "mine" | "department" | "all";
export declare const listRequisitions: (scope?: RequisitionScope) => Promise<import("../selectors/requisitions.ts").RequisitionRow[]>;
export declare const getRequisition: (ref: string) => Promise<{
    requisition: {
        id: string;
        createdAt: string;
        ref: string;
        title: string;
        purpose: string;
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        requesterId: string;
        category: string;
        items: {
            description: string;
            qty: number;
            unitPrice: number;
        }[];
        payee: {
            name: string;
            bank?: string | undefined;
            accountMasked?: string | undefined;
            tin?: string | undefined;
        };
        neededBy: string;
        status: "draft" | "pending-approval" | "changes-requested" | "approved" | "rejected" | "paid" | "receipts-submitted" | "reconciled" | "cancelled";
        createdBy?: string | undefined;
        link?: {
            type: string;
            id: string;
        } | undefined;
        approvedAmount?: number | undefined;
        payment?: {
            accountId: string;
            method: "momo" | "airtel" | "bank" | "card" | "cash";
            paidAt: string;
            transactionId: string;
        } | undefined;
        submittedAt?: string | undefined;
        payMethod?: "momo" | "bank" | "cash" | undefined;
        attachments?: {
            id: string;
            name: string;
            sizeBytes: number;
        }[] | undefined;
        route?: {
            ruleId: string;
            ruleName: string;
            version: number;
        } | undefined;
        infoRequest?: {
            message: string;
            byId: string;
            at: string;
        } | undefined;
        cashReturnDeclared?: {
            amount: number;
            reference: string;
            at: string;
        } | undefined;
        reconcile?: {
            actuals: (number | null)[];
            accepted: {
                receiptId: string;
                reason: string;
                byId: string;
            }[];
            returned?: {
                amount: number;
                accountId: string;
                reference: string;
                date: string;
                transactionId: string;
            } | undefined;
            completedAt?: string | undefined;
            completedBy?: string | undefined;
        } | undefined;
    };
    row: import("../selectors/requisitions.ts").RequisitionRow;
    total: number;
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
    receipts: {
        id: string;
        createdAt: string;
        requisitionId: string;
        amount: number;
        date: string;
        vendor: string;
        status: "rejected" | "accepted" | "submitted";
        createdBy?: string | undefined;
        documentId?: string | undefined;
        line?: number | undefined;
        ebmNumber?: string | undefined;
        text?: string[] | undefined;
        tin?: string | undefined;
        vat?: number | undefined;
        ebm?: string | undefined;
        source?: "scan" | "upload" | undefined;
        readConfidence?: number | undefined;
        proofKind?: "ebm" | "other" | undefined;
    }[];
    budget: import("../selectors/requisitions.ts").BudgetImpact | undefined;
    reconcile: {
        receipts: {
            id: string;
            createdAt: string;
            requisitionId: string;
            amount: number;
            date: string;
            vendor: string;
            status: "rejected" | "accepted" | "submitted";
            createdBy?: string | undefined;
            documentId?: string | undefined;
            line?: number | undefined;
            ebmNumber?: string | undefined;
            text?: string[] | undefined;
            tin?: string | undefined;
            vat?: number | undefined;
            ebm?: string | undefined;
            source?: "scan" | "upload" | undefined;
            readConfidence?: number | undefined;
            proofKind?: "ebm" | "other" | undefined;
        }[];
        lines: import("../selectors/requisitions.ts").ReconcileLine[];
        paid: number;
        actual: number;
        unspent: number;
        returned: {
            amount: number;
            accountId: string;
            reference: string;
            date: string;
            transactionId: string;
        } | undefined;
        checks: {
            state: import("../selectors/requisitions.ts").CheckState;
            text: string;
        }[];
        passed: number;
        blockers: string[];
        tagOf: (rc: Receipt) => string;
    };
    transactions: {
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
}>;
export type RequisitionDetail = Awaited<ReturnType<typeof getRequisition>>;
/** S34 "/requisitions/new": an empty draft with the next ref, optionally linked (`?linked=event:slug`). */
export declare const createDraftRequisition: (linked?: string) => Promise<{
    id: string;
    createdAt: string;
    ref: string;
    title: string;
    purpose: string;
    departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
    requesterId: string;
    category: string;
    items: {
        description: string;
        qty: number;
        unitPrice: number;
    }[];
    payee: {
        name: string;
        bank?: string | undefined;
        accountMasked?: string | undefined;
        tin?: string | undefined;
    };
    neededBy: string;
    status: "draft" | "pending-approval" | "changes-requested" | "approved" | "rejected" | "paid" | "receipts-submitted" | "reconciled" | "cancelled";
    createdBy?: string | undefined;
    link?: {
        type: string;
        id: string;
    } | undefined;
    approvedAmount?: number | undefined;
    payment?: {
        accountId: string;
        method: "momo" | "airtel" | "bank" | "card" | "cash";
        paidAt: string;
        transactionId: string;
    } | undefined;
    submittedAt?: string | undefined;
    payMethod?: "momo" | "bank" | "cash" | undefined;
    attachments?: {
        id: string;
        name: string;
        sizeBytes: number;
    }[] | undefined;
    route?: {
        ruleId: string;
        ruleName: string;
        version: number;
    } | undefined;
    infoRequest?: {
        message: string;
        byId: string;
        at: string;
    } | undefined;
    cashReturnDeclared?: {
        amount: number;
        reference: string;
        at: string;
    } | undefined;
    reconcile?: {
        actuals: (number | null)[];
        accepted: {
            receiptId: string;
            reason: string;
            byId: string;
        }[];
        returned?: {
            amount: number;
            accountId: string;
            reference: string;
            date: string;
            transactionId: string;
        } | undefined;
        completedAt?: string | undefined;
        completedBy?: string | undefined;
    } | undefined;
}>;
export type DraftPatch = Partial<Pick<Requisition, "title" | "purpose" | "category" | "neededBy" | "items" | "payee" | "link" | "payMethod" | "attachments">>;
/** Autosave: only the requester, only while it's a draft or sent back for changes. */
export declare const saveRequisitionDraft: (ref: string, patch: DraftPatch) => Promise<{
    savedAt: string;
}>;
/** Submits a draft (or a request sent back for changes): validates, routes by the rules in force now, notifies the first approver. */
export declare const submitRequisition: (ref: string) => Promise<{
    requisition: {
        id: string;
        createdAt: string;
        ref: string;
        title: string;
        purpose: string;
        departmentId: "real-estate" | "events" | "ecommerce" | "finance" | "admin";
        requesterId: string;
        category: string;
        items: {
            description: string;
            qty: number;
            unitPrice: number;
        }[];
        payee: {
            name: string;
            bank?: string | undefined;
            accountMasked?: string | undefined;
            tin?: string | undefined;
        };
        neededBy: string;
        status: "draft" | "pending-approval" | "changes-requested" | "approved" | "rejected" | "paid" | "receipts-submitted" | "reconciled" | "cancelled";
        createdBy?: string | undefined;
        link?: {
            type: string;
            id: string;
        } | undefined;
        approvedAmount?: number | undefined;
        payment?: {
            accountId: string;
            method: "momo" | "airtel" | "bank" | "card" | "cash";
            paidAt: string;
            transactionId: string;
        } | undefined;
        submittedAt?: string | undefined;
        payMethod?: "momo" | "bank" | "cash" | undefined;
        attachments?: {
            id: string;
            name: string;
            sizeBytes: number;
        }[] | undefined;
        route?: {
            ruleId: string;
            ruleName: string;
            version: number;
        } | undefined;
        infoRequest?: {
            message: string;
            byId: string;
            at: string;
        } | undefined;
        cashReturnDeclared?: {
            amount: number;
            reference: string;
            at: string;
        } | undefined;
        reconcile?: {
            actuals: (number | null)[];
            accepted: {
                receiptId: string;
                reason: string;
                byId: string;
            }[];
            returned?: {
                amount: number;
                accountId: string;
                reference: string;
                date: string;
                transactionId: string;
            } | undefined;
            completedAt?: string | undefined;
            completedBy?: string | undefined;
        } | undefined;
    };
    route: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
    firstApprover: string | undefined;
}>;
export declare const discardRequisitionDraft: (ref: string) => Promise<{
    ref: string;
}>;
export declare const listMyApprovals: () => Promise<{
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
}[]>;
/** S36 inbox: what I can decide, what's open that I may see, and what I decided. */
export declare const listInbox: () => Promise<{
    mine: {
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
    visible: {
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
    decided: {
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
    asked: {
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
}>;
export type Decision = "approved" | "rejected" | "changes-requested";
/** Decides the current step. Rejections and info requests stop the chain; the last approval approves the subject. Returns an undo token (15 s). */
export declare const decideApproval: (approvalId: string, decision: Decision, comment?: string) => Promise<{
    undo: string;
    last: boolean;
    subjectStatus: string | undefined;
    next: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor" | undefined;
}>;
/** S63 swipe-to-approve: only when `quickApproveFor` allows it (checks pass, within limit, no pay choice). */
export declare const quickApprove: (approvalId: string) => Promise<{
    undo: string;
    last: boolean;
    subjectStatus: string | undefined;
    next: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor" | undefined;
}>;
/** S36 batch approve: small items only (≤ 200,000 RWF each). */
export declare const batchApprove: (approvalIds: string[]) => Promise<{
    count: number;
    total: number;
    undo: string;
}>;
/** Restores everything a decision changed (Undo in the toast). */
export declare const undoDecision: (token: string) => Promise<void>;
/** The requester withdraws a requisition that hasn't been approved; open approval steps are skipped. */
export declare const cancelRequisition: (id: string) => Promise<{
    ref: string;
    prev: "draft" | "pending-approval" | "changes-requested" | "approved" | "rejected" | "paid" | "receipts-submitted" | "reconciled" | "cancelled";
}>;
/** "Return / ask info": back to the requester with a message; open steps are skipped. */
export declare const returnRequisition: (ref: string, message: string) => Promise<{
    requester: string;
}>;
export type PaymentInput = {
    accountId: string;
    method: Transaction["method"];
    date: string;
    reference: string;
};
/** Pays an approved requisition: money out of the account, receipts due in 7 days, requester notified. */
export declare const recordRequisitionPayment: (ref: string, p: PaymentInput) => Promise<{
    amount: number;
    payee: string;
}>;
/** Merged into receipts.ts (one reminder for requisitions); kept as an alias for old callers. */
export { sendReceiptReminder } from "./receipts.ts";
export type NewReceipt = Pick<Receipt, "vendor" | "amount" | "date" | "line"> & {
    ebmNumber?: string;
    fileName?: string;
};
/** The requester (or Finance) uploads receipts after payment. */
export declare const addReceipts: (ref: string, list: NewReceipt[]) => Promise<{
    count: number;
}>;
export declare const setReconcileActual: (ref: string, line: number, amount: number | null) => Promise<void>;
export declare const acceptReceipt: (ref: string, receiptId: string, reason: string) => Promise<void>;
/** Ask for a better receipt: the chosen receipts are rejected and the request goes back to "receipts due". */
export declare const requestNewReceipt: (ref: string, receiptIds: string[], message: string) => Promise<{
    requester: string;
}>;
export declare const rejectReceipts: (ref: string, reason: string) => Promise<{
    requester: string;
}>;
/** Unspent cash handed back: money into the account, and the same ledger line goes down. */
export declare const recordCashReturn: (ref: string, p: {
    accountId: string;
    amount: number;
    reference: string;
    date: string;
}) => Promise<{
    account: string;
}>;
/** Mark complete: every line has a receipt or reason, unspent cash is back; books the actual and closes the advance. */
export declare const completeReconciliation: (ref: string) => Promise<{
    actual: number;
    budget: string | undefined;
}>;
export declare const getApprovalFlow: (subject: ApprovalSubject) => Promise<{
    rules: {
        id: string;
        subject: "requisition" | "bill" | "payout" | "purchase-order" | "refund" | "stock-write-off" | "contract" | "price-change" | "tax-return" | "commission-adjustment";
        order: number;
        name: string;
        enabled: boolean;
        fallback: boolean;
        conditions: ({
            field: "amount";
            op: "gt" | "lte";
            value: number;
        } | {
            field: "department";
            op: "in";
            value: ("real-estate" | "events" | "ecommerce" | "finance" | "admin")[];
        } | {
            field: "category";
            op: "in";
            value: string[];
        } | {
            field: "requesterRole";
            op: "in";
            value: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
        })[];
        steps: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
        reminderHours: number;
        escalateHours: number;
        escalateTo: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
        requireRejectComment: boolean;
        quotesAbove: number | null;
    }[];
    versions: {
        id: string;
        subject: "requisition" | "bill" | "payout" | "purchase-order" | "refund" | "stock-write-off" | "contract" | "price-change" | "tax-return" | "commission-adjustment";
        version: number;
        publishedAt: string;
        publishedBy: string;
        note: string;
        changes: string[];
        rules: {
            id: string;
            subject: "requisition" | "bill" | "payout" | "purchase-order" | "refund" | "stock-write-off" | "contract" | "price-change" | "tax-return" | "commission-adjustment";
            order: number;
            name: string;
            enabled: boolean;
            fallback: boolean;
            conditions: ({
                field: "amount";
                op: "gt" | "lte";
                value: number;
            } | {
                field: "department";
                op: "in";
                value: ("real-estate" | "events" | "ecommerce" | "finance" | "admin")[];
            } | {
                field: "category";
                op: "in";
                value: string[];
            } | {
                field: "requesterRole";
                op: "in";
                value: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
            })[];
            steps: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
            reminderHours: number;
            escalateHours: number;
            escalateTo: "ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor";
            requireRejectComment: boolean;
            quotesAbove: number | null;
        }[];
    }[];
    counts: Partial<Record<ApprovalSubject, number>>;
}>;
/** Publishes a flow's rules as a new version. Only new requests use them; requests in progress keep their path. */
export declare const publishApprovalRules: (subject: ApprovalSubject, rules: ApprovalRule[], noteText: string, changes: string[]) => Promise<{
    version: number;
    inProgress: number;
}>;
export type RequisitionListQuery = {
    scope: RequisitionScope;
    q?: string;
    stage?: string;
    dept?: string;
    category?: string;
    amount?: string;
    with?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
};
export declare const pageRequisitions: (p: RequisitionListQuery) => Promise<{
    counts: Record<string, number>;
    needsMe: number;
    holders: {
        id: string;
        name: string;
    }[];
    kpis: {
        requested: {
            amount: number;
            count: number;
        };
        pending: {
            amount: number;
            count: number;
        };
        toPay: {
            amount: number;
            count: number;
        };
        paid: {
            amount: number;
            count: number;
        };
        receiptsMissing: {
            amount: number;
            count: number;
        };
        overdue: number;
    };
    items: import("../selectors/requisitions.ts").RequisitionRow[];
    nextCursor: string | null;
    total: number;
}>;
