/** Types of `data/api/receipts`: the shape `data/remote/receipts` implements. Types only, no runtime code. */
import { type ReadResult, type ReaderContext } from "../../lib/receipt-reader.ts";
export declare function getReceipts(ref: string): Promise<{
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
    lines: import("../selectors/receipts.ts").ReceiptLine[];
    paid: number;
    covered: number;
    returned: number;
    coverage: import("../../lib/mobile.ts").Coverage;
    due: string | undefined;
    paidAt: string | undefined;
    hint: string | undefined;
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
}>;
export type ReceiptFields = {
    line: number;
    vendor: string;
    amount: number;
    date: string;
    tin?: string;
    ebm?: string;
    vat?: number;
    source: "scan" | "upload";
    readConfidence?: number;
    /** "other" = not an EBM receipt (no claimable VAT). */
    proofKind?: "ebm" | "other";
    fileName?: string;
    /** Set once per capture, so an offline replay can't save the receipt twice. */
    idempotencyKey?: string;
    /** Storage key of the photo (api mode). */
    uploadKey?: string;
};
/** Read the fields off a receipt photo (demo: simulated from the request). */
export declare const readReceipt: (_ref: string, photo: Blob, ctx: ReaderContext) => Promise<ReadResult & {
    uploadKey?: string;
}>;
/** Save one checked receipt. Blocking checks (TIN, EBM format, duplicate EBM, total, date) throw; the first message is shown. */
export declare const saveReceipt: (ref: string, f: ReceiptFields, _photo?: Blob) => Promise<{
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
}>;
/** Undo / remove a receipt while the request is still with the requester. */
export declare const removeReceipt: (ref: string, receiptId: string) => Promise<{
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
}>;
/** Requester says they sent unused cash back (MoMo / deposit ref). Finance confirms it in reconcile. */
export declare const declareCashReturn: (ref: string, p: {
    amount: number;
    reference: string;
}) => Promise<{
    amount: number;
    reference: string;
    at: string;
}>;
/** Covered (receipts + returned cash) → receipts-submitted, Finance is told. */
export declare const sendReceiptsToFinance: (ref: string) => Promise<{
    to: string;
    by: string;
}>;
/** The one "chase a receipt" action for requisitions (Finance → requester). Optional custom message. */
export declare const sendReceiptReminder: (ref: string, message?: string) => Promise<{
    requester: string;
}>;
