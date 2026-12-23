/** Types of `data/api/home`: the shape `data/remote/home` implements. Types only, no runtime code. */
import { type Span } from "../selectors/company.ts";
import { type HomeRange } from "../selectors/home.ts";
/** My work (S06): KPIs for the signed-in person's role and department. */
export declare const getMyKpis: (range: HomeRange) => Promise<import("../selectors/home.ts").HomeKpi[]>;
export declare const listMyTasks: () => Promise<import("../selectors/home.ts").HomeTask[]>;
/** Events starting in the next `days` days (from today), with sales so far. */
export declare const listUpcomingEvents: (days?: number) => Promise<{
    event: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        type: "concert" | "sport" | "gala" | "festival" | "corporate" | "conference";
        description: string;
        venue: string;
        startsAt: string;
        endsAt: string;
        organizerId: string;
        team: string[];
        capacity: number;
        expectedAttendance: number;
        status: "cancelled" | "completed" | "planning" | "on-sale" | "closed" | "postponed";
        poster: string;
        createdBy?: string | undefined;
        ref?: string | undefined;
        gates?: string[] | undefined;
        doorsOpenedAt?: string | undefined;
        checkout?: {
            collectPhone: boolean;
            showRemaining: boolean;
            refundsUntilHours?: number | undefined;
            comps?: number | undefined;
        } | undefined;
        otherIncome?: {
            id: string;
            kind: "sponsorship" | "vendor-fees";
            label: string;
            amount: number;
            count: number;
            received: boolean;
        }[] | undefined;
        lessons?: {
            id: string;
            authorId: string;
            text: string;
            at: string;
        }[] | undefined;
        closedAt?: string | undefined;
        closedBy?: string | undefined;
        closeReason?: string | undefined;
        postponedFrom?: string | undefined;
    };
    summary: {
        sold: number;
        capacity: number;
        sellThrough: number;
        revenue: number;
        checkedIn: number;
        checkInRate: number;
        budget: number;
        cost: number;
        otherIncome: number;
        income: number;
        profit: number;
        byType: {
            ticketType: {
                id: string;
                createdAt: string;
                eventId: string;
                name: string;
                price: number;
                quantity: number;
                salesStart: string;
                salesEnd: string;
                createdBy?: string | undefined;
                perks?: string | undefined;
                description?: string | undefined;
                maxPerOrder?: number | undefined;
                inviteOnly?: boolean | undefined;
                gate?: string | undefined;
                paused?: boolean | undefined;
                sort?: number | undefined;
            };
            sold: number;
            revenue: number;
            left: number;
        }[];
        comps: number;
        refunded: number;
        pending: number;
    };
}[]>;
/** The signed-in person's requisitions, newest first, with total and progress dots. */
export declare const listMyRequests: () => Promise<{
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
    total: number;
    progress: import("../selectors/home.ts").StepDot[];
}[]>;
export type ActivityRow = {
    id: string;
    at: string;
    text: string;
    href?: string;
    unread: boolean;
    kind: "notification" | "audit";
    actorId?: string;
};
/** My notifications plus changes to my own records (by me or others), newest first. */
export declare const listMyActivity: (limit?: number) => Promise<ActivityRow[]>;
/** S07 overview: KPIs, units, requisitions, taxes and alerts for a period (and the one before it). */
export declare const getCompanyOverview: (cur: Span, prev: Span) => Promise<{
    kpis: {
        revenue: number;
        expenses: number;
        net: number;
        margin: number;
        deltas: {
            revenue: number | undefined;
            expenses: number | undefined;
            net: number | undefined;
        };
        cash: {
            total: number;
            byKind: {
                bank: number;
                momo: number;
                cash: number;
            };
            accounts: number;
            rows: {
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
        };
        owed: {
            total: number;
            tenants: number;
            customers: number;
            overdue: number;
        };
    };
    units: import("../selectors/company.ts").UnitResult[];
    requisitions: import("../selectors/company.ts").ReqGroup[];
    taxes: {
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
        estimate: boolean;
    }[];
    alerts: import("../selectors/company.ts").CompanyAlert[];
}>;
export declare const getCompanySeries: (anchor: string, months: number) => Promise<{
    profit: number;
    period: string;
    income: number;
    expenses: number;
    net: number;
}[]>;
/**
 * The decision queue: what's on my desk first, then everything else still open (read-only,
 * "Waiting for Finance"), so the CEO sees the whole pipeline.
 */
export declare const listDecisionQueue: () => Promise<{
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
    mine: number;
}>;
