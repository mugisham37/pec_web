/** Types of `data/api/real-estate-ops`: the shape `data/remote/real-estate-ops` implements. Types only, no runtime code. */
import type { Deal, DealStage, MaintenanceTicket, PaymentMethod, Payout } from "../../domain/index.ts";
import type { DB } from "../schema.ts";
import type { Page, PageParams } from "../http/client.ts";
import { type DealMoveInput } from "../selectors/real-estate-ops.ts";
import { canEditCommissionRules, issueErrors, listingErrors } from "../rules/real-estate-ops.ts";
export { canEditCommissionRules, issueErrors, listingErrors };
/** One row per lease (a tenant with two leases has two rows), newest first per tenant. */
export declare const listTenancies: () => Promise<{
    status: import("../selectors/real-estate-ops.ts").TenancyStatus;
    owed: number;
    overdue: number;
    daysLate: number;
    lease: {
        id: string;
        createdAt: string;
        ref: string;
        unitId: string;
        tenantId: string;
        start: string;
        end: string;
        rent: number;
        frequency: "monthly" | "quarterly" | "yearly";
        deposit: number;
        dueDay: number;
        status: "draft" | "active" | "ended" | "terminated";
        createdBy?: string | undefined;
        renewalOf?: string | undefined;
        contractId?: string | undefined;
        serviceCharge?: number | undefined;
        lateFee?: {
            bps: number;
            afterDays: number;
        } | undefined;
        renewalReminderDays?: number | undefined;
        notes?: string | undefined;
        moveIn?: {
            date: string;
            keys: number;
            checklist: string[];
            electricity?: string | undefined;
            water?: string | undefined;
        } | undefined;
        notice?: {
            givenOn: string;
            moveOut: string;
            reason: string;
            by: "tenant" | "landlord";
        } | undefined;
    };
    tenant: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        kind: "person" | "company";
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        createdBy?: string | undefined;
        idNumber?: string | undefined;
        tin?: string | undefined;
    };
    unit: {
        id: string;
        createdAt: string;
        propertyId: string;
        label: string;
        type: "studio" | "1-bed" | "2-bed" | "3-bed" | "house" | "office" | "shop";
        floor: number;
        sizeSqm: number;
        rent: number;
        createdBy?: string | undefined;
        hold?: "maintenance" | "reserved" | undefined;
    };
    property: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        landlordId: string;
        type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
        neighbourhood: string;
        address: string;
        district: string;
        description: string;
        photos: string[];
        status: "archived" | "active";
        createdBy?: string | undefined;
        sector?: string | undefined;
        upi?: string | undefined;
        amenities?: string[] | undefined;
        commissionBps?: number | undefined;
        salePrice?: number | undefined;
    };
    deposit: number;
}[]>;
/** /real-estate/tenants/[slug]: the tenant, every lease with its standing, receipts and activity. */
export declare const getTenantDetail: (slug: string) => Promise<{
    tenant: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        kind: "person" | "company";
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        createdBy?: string | undefined;
        idNumber?: string | undefined;
        tin?: string | undefined;
    };
    leases: {
        status: import("../selectors/real-estate-ops.ts").TenancyStatus;
        owed: number;
        overdue: number;
        daysLate: number;
        lease: {
            id: string;
            createdAt: string;
            ref: string;
            unitId: string;
            tenantId: string;
            start: string;
            end: string;
            rent: number;
            frequency: "monthly" | "quarterly" | "yearly";
            deposit: number;
            dueDay: number;
            status: "draft" | "active" | "ended" | "terminated";
            createdBy?: string | undefined;
            renewalOf?: string | undefined;
            contractId?: string | undefined;
            serviceCharge?: number | undefined;
            lateFee?: {
                bps: number;
                afterDays: number;
            } | undefined;
            renewalReminderDays?: number | undefined;
            notes?: string | undefined;
            moveIn?: {
                date: string;
                keys: number;
                checklist: string[];
                electricity?: string | undefined;
                water?: string | undefined;
            } | undefined;
            notice?: {
                givenOn: string;
                moveOut: string;
                reason: string;
                by: "tenant" | "landlord";
            } | undefined;
        };
        unit: {
            id: string;
            createdAt: string;
            propertyId: string;
            label: string;
            type: "studio" | "1-bed" | "2-bed" | "3-bed" | "house" | "office" | "shop";
            floor: number;
            sizeSqm: number;
            rent: number;
            createdBy?: string | undefined;
            hold?: "maintenance" | "reserved" | undefined;
        };
        property: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            landlordId: string;
            type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
            neighbourhood: string;
            address: string;
            district: string;
            description: string;
            photos: string[];
            status: "archived" | "active";
            createdBy?: string | undefined;
            sector?: string | undefined;
            upi?: string | undefined;
            amenities?: string[] | undefined;
            commissionBps?: number | undefined;
            salePrice?: number | undefined;
        };
        arrears: {
            owedNow: number;
            overdue: number;
            daysLate: number;
            partial: boolean;
            items: import("../selectors/real-estate-views.ts").OpenItem[];
        };
        deposit: number;
        refund: {
            held: number;
            owed: number;
            refund: number;
        };
    }[];
    receipts: import("../selectors/real-estate-views.ts").ReceiptRow[];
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
}>;
export type RenewInput = {
    months: number;
    rent: number;
    dueDay?: number;
};
/** Signs a follow-on lease starting the day after this one ends (same unit, same tenant). */
export declare const renewLease: (leaseId: string, input: RenewInput) => Promise<Promise<{
    id: string;
    createdAt: string;
    ref: string;
    unitId: string;
    tenantId: string;
    start: string;
    end: string;
    rent: number;
    frequency: "monthly" | "quarterly" | "yearly";
    deposit: number;
    dueDay: number;
    status: "draft" | "active" | "ended" | "terminated";
    createdBy?: string | undefined;
    renewalOf?: string | undefined;
    contractId?: string | undefined;
    serviceCharge?: number | undefined;
    lateFee?: {
        bps: number;
        afterDays: number;
    } | undefined;
    renewalReminderDays?: number | undefined;
    notes?: string | undefined;
    moveIn?: {
        date: string;
        keys: number;
        checklist: string[];
        electricity?: string | undefined;
        water?: string | undefined;
    } | undefined;
    notice?: {
        givenOn: string;
        moveOut: string;
        reason: string;
        by: "tenant" | "landlord";
    } | undefined;
}>>;
export type EndLeaseInput = {
    moveOut: string;
    reason: string;
    by: "tenant" | "landlord";
};
/**
 * Notice / end of lease. Charges after the move-out month are cancelled. A move-out today or earlier
 * ends the lease now; a later one leaves it running with "Notice given".
 */
export declare const endLease: (leaseId: string, input: EndLeaseInput) => Promise<{
    lease: {
        id: string;
        createdAt: string;
        ref: string;
        unitId: string;
        tenantId: string;
        start: string;
        end: string;
        rent: number;
        frequency: "monthly" | "quarterly" | "yearly";
        deposit: number;
        dueDay: number;
        status: "draft" | "active" | "ended" | "terminated";
        createdBy?: string | undefined;
        renewalOf?: string | undefined;
        contractId?: string | undefined;
        serviceCharge?: number | undefined;
        lateFee?: {
            bps: number;
            afterDays: number;
        } | undefined;
        renewalReminderDays?: number | undefined;
        notes?: string | undefined;
        moveIn?: {
            date: string;
            keys: number;
            checklist: string[];
            electricity?: string | undefined;
            water?: string | undefined;
        } | undefined;
        notice?: {
            givenOn: string;
            moveOut: string;
            reason: string;
            by: "tenant" | "landlord";
        } | undefined;
    };
    ended: boolean;
    cancelledCharges: number;
}>;
export declare const listLandlordSummaries: () => Promise<{
    properties: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        landlordId: string;
        type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
        neighbourhood: string;
        address: string;
        district: string;
        description: string;
        photos: string[];
        status: "archived" | "active";
        createdBy?: string | undefined;
        sector?: string | undefined;
        upi?: string | undefined;
        amenities?: string[] | undefined;
        commissionBps?: number | undefined;
        salePrice?: number | undefined;
    }[];
    units: number;
    occupied: number;
    current: import("../selectors/real-estate-ops.ts").Statement;
    last: import("../selectors/real-estate-ops.ts").Statement;
    state: {
        state: import("../selectors/real-estate-ops.ts").PayoutState;
        payout?: Payout;
    };
    landlord: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        commissionBps: number;
        paymentDay: number;
        bank: {
            name: string;
            accountMasked: string;
        };
        createdBy?: string | undefined;
        tin?: string | undefined;
    };
}[]>;
/** Landlord page: one month's statement, the payout card state, payout history and properties. */
export declare const getLandlordStatement: (slug: string, period: string) => Promise<{
    landlord: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        commissionBps: number;
        paymentDay: number;
        bank: {
            name: string;
            accountMasked: string;
        };
        createdBy?: string | undefined;
        tin?: string | undefined;
    };
    statement: import("../selectors/real-estate-ops.ts").Statement;
    prev: import("../selectors/real-estate-ops.ts").Statement | undefined;
    card: {
        state: import("../selectors/real-estate-ops.ts").PayoutState;
        payout?: Payout;
    };
    route: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
    transactionRef: string | undefined;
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
    history: {
        id: string;
        createdAt: string;
        ref: string;
        landlordId: string;
        period: string;
        gross: number;
        commission: number;
        deductions: number;
        net: number;
        status: "pending-approval" | "approved" | "rejected" | "paid";
        createdBy?: string | undefined;
        carried?: number | undefined;
        method?: "momo" | "bank" | undefined;
        note?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
    }[];
    properties: {
        property: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            landlordId: string;
            type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
            neighbourhood: string;
            address: string;
            district: string;
            description: string;
            photos: string[];
            status: "archived" | "active";
            createdBy?: string | undefined;
            sector?: string | undefined;
            upi?: string | undefined;
            amenities?: string[] | undefined;
            commissionBps?: number | undefined;
            salePrice?: number | undefined;
        };
        occupancy: {
            rate: number;
            maintenance: number;
            reserved: number;
            occupied: number;
            vacant: number;
            total: number;
        };
    }[];
    months: ({
        period: string;
        landlord: import("../../domain/real-estate.ts").Landlord;
        collected: number;
        byProperty: import("../selectors/real-estate-ops.ts").StatementProperty[];
        commission: number;
        expenses: MaintenanceTicket[];
        expensesTotal: number;
        carried: number;
        owed: number;
        payouts: Payout[];
        raised: number;
        remaining: number;
        dueDate: string;
    } | {
        period: string;
        collected: number;
        owed: number;
        commission: number;
    })[];
    tenants: number;
}>;
export type PayoutRequest = {
    landlordId: string;
    period: string;
    amount?: number;
    method: "bank" | "momo";
    note?: string;
};
/**
 * Raises a payout for a statement. Within the requester's own approval limit (Finance up to 5M,
 * CEO any amount) it is approved at once; otherwise it routes for approval (rules.ts) and
 * a department manager's request goes to Finance.
 */
export declare const requestPayout: (input: PayoutRequest) => Promise<{
    payout: {
        id: string;
        createdAt: string;
        ref: string;
        landlordId: string;
        period: string;
        gross: number;
        commission: number;
        deductions: number;
        net: number;
        status: "pending-approval" | "approved" | "rejected" | "paid";
        createdBy?: string | undefined;
        carried?: number | undefined;
        method?: "momo" | "bank" | undefined;
        note?: string | undefined;
        paidAt?: string | undefined;
        transactionId?: string | undefined;
    };
    route: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
}>;
/** Pays an approved payout: one bank/MoMo transaction out (5100 Landlord payouts). */
export declare const payPayout: (payoutId: string, _accountId?: string) => Promise<{
    ref: string;
    amount: number;
    landlord: string;
    transactionRef: string;
}>;
export declare const getCommissions: (periods: string[], chartMonths?: number) => Promise<{
    rows: import("../selectors/real-estate-ops.ts").CommissionRow[];
    series: {
        period: string;
        rent: number;
        sale: number;
    }[];
    prevRows: import("../selectors/real-estate-ops.ts").CommissionRow[];
}>;
/** A sale fee paid in directly: books the receipt (4010) and marks the commission received. */
export declare const markCommissionReceived: (commissionId: string, input: {
    date: string;
    method: "bank" | "momo";
    reference: string;
    accountId?: string;
}) => Promise<{
    amount: number;
}>;
/**
 * S18 "Adjust": a corrected commission amount waits for approval (finance manager; the CEO when
 * the finance manager asks). The shared decision path applies it (operations.decideOne).
 */
export declare const requestCommissionAdjustment: (commissionId: string, amount: number, reason: string) => Promise<{
    approverRole: string;
}>;
/** Commission rules: each landlord's default rate and per-property overrides (basis points). */
export declare const getCommissionRules: () => Promise<{
    landlord: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        commissionBps: number;
        paymentDay: number;
        bank: {
            name: string;
            accountMasked: string;
        };
        createdBy?: string | undefined;
        tin?: string | undefined;
    };
    properties: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        landlordId: string;
        type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
        neighbourhood: string;
        address: string;
        district: string;
        description: string;
        photos: string[];
        status: "archived" | "active";
        createdBy?: string | undefined;
        sector?: string | undefined;
        upi?: string | undefined;
        amenities?: string[] | undefined;
        commissionBps?: number | undefined;
        salePrice?: number | undefined;
    }[];
}[]>;
/** Sets a landlord default (`propertyId` omitted) or a property override (`bps` null clears it). Next month's commissions use it. */
export declare const setCommissionRate: (input: {
    landlordId: string;
    propertyId?: string;
    bps: number | null;
}) => Promise<{
    ok: boolean;
}>;
declare const ticketView: (db: DB, t: MaintenanceTicket) => {
    ticket: {
        id: string;
        createdAt: string;
        ref: string;
        propertyId: string;
        title: string;
        description: string;
        priority: "low" | "medium" | "high" | "urgent";
        status: "done" | "cancelled" | "open" | "assigned" | "in-progress";
        reportedAt: string;
        createdBy?: string | undefined;
        unitId?: string | undefined;
        category?: "other" | "plumbing" | "electrical" | "security" | "appliance" | "painting" | "doors" | "structural" | "cleaning" | undefined;
        assigneeId?: string | undefined;
        vendor?: string | undefined;
        estCost?: number | undefined;
        cost?: number | undefined;
        chargeTo?: "tenant" | "landlord" | "pec" | undefined;
        dueAt?: string | undefined;
        reportedBy?: string | undefined;
        photos?: string[] | undefined;
        requisitionId?: string | undefined;
        billId?: string | undefined;
        resolvedAt?: string | undefined;
    };
    property: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        landlordId: string;
        type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
        neighbourhood: string;
        address: string;
        district: string;
        description: string;
        photos: string[];
        status: "archived" | "active";
        createdBy?: string | undefined;
        sector?: string | undefined;
        upi?: string | undefined;
        amenities?: string[] | undefined;
        commissionBps?: number | undefined;
        salePrice?: number | undefined;
    };
    landlord: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        commissionBps: number;
        paymentDay: number;
        bank: {
            name: string;
            accountMasked: string;
        };
        createdBy?: string | undefined;
        tin?: string | undefined;
    } | undefined;
    unit: {
        id: string;
        createdAt: string;
        propertyId: string;
        label: string;
        type: "studio" | "1-bed" | "2-bed" | "3-bed" | "house" | "office" | "shop";
        floor: number;
        sizeSqm: number;
        rent: number;
        createdBy?: string | undefined;
        hold?: "maintenance" | "reserved" | undefined;
    } | undefined;
    assignee: {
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
    } | undefined;
    sla: {
        late: number;
        dueToday: boolean;
    } | undefined;
};
export type TicketView = ReturnType<typeof ticketView>;
type AllTickets = {
    tickets: {
        ticket: {
            id: string;
            createdAt: string;
            ref: string;
            propertyId: string;
            title: string;
            description: string;
            priority: "low" | "medium" | "high" | "urgent";
            status: "done" | "cancelled" | "open" | "assigned" | "in-progress";
            reportedAt: string;
            createdBy?: string | undefined;
            unitId?: string | undefined;
            category?: "other" | "plumbing" | "electrical" | "security" | "appliance" | "painting" | "doors" | "structural" | "cleaning" | undefined;
            assigneeId?: string | undefined;
            vendor?: string | undefined;
            estCost?: number | undefined;
            cost?: number | undefined;
            chargeTo?: "tenant" | "landlord" | "pec" | undefined;
            dueAt?: string | undefined;
            reportedBy?: string | undefined;
            photos?: string[] | undefined;
            requisitionId?: string | undefined;
            billId?: string | undefined;
            resolvedAt?: string | undefined;
        };
        property: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            landlordId: string;
            type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
            neighbourhood: string;
            address: string;
            district: string;
            description: string;
            photos: string[];
            status: "archived" | "active";
            createdBy?: string | undefined;
            sector?: string | undefined;
            upi?: string | undefined;
            amenities?: string[] | undefined;
            commissionBps?: number | undefined;
            salePrice?: number | undefined;
        };
        landlord: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            commissionBps: number;
            paymentDay: number;
            bank: {
                name: string;
                accountMasked: string;
            };
            createdBy?: string | undefined;
            tin?: string | undefined;
        } | undefined;
        unit: {
            id: string;
            createdAt: string;
            propertyId: string;
            label: string;
            type: "studio" | "1-bed" | "2-bed" | "3-bed" | "house" | "office" | "shop";
            floor: number;
            sizeSqm: number;
            rent: number;
            createdBy?: string | undefined;
            hold?: "maintenance" | "reserved" | undefined;
        } | undefined;
        assignee: {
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
        } | undefined;
        sla: {
            late: number;
            dueToday: boolean;
        } | undefined;
    }[];
    kpis: {
        open: number;
        urgent: number;
        late: number;
        avgDays: number | undefined;
        avgDaysPrev: number | undefined;
        spent: number;
        budget: number;
    };
    people: {
        id: string;
        name: string;
    }[];
};
export declare const getTicket: (ref: string) => Promise<{
    tenant: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        kind: "person" | "company";
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        createdBy?: string | undefined;
        idNumber?: string | undefined;
        tin?: string | undefined;
    } | undefined;
    limit: number;
    ticket: {
        id: string;
        createdAt: string;
        ref: string;
        propertyId: string;
        title: string;
        description: string;
        priority: "low" | "medium" | "high" | "urgent";
        status: "done" | "cancelled" | "open" | "assigned" | "in-progress";
        reportedAt: string;
        createdBy?: string | undefined;
        unitId?: string | undefined;
        category?: "other" | "plumbing" | "electrical" | "security" | "appliance" | "painting" | "doors" | "structural" | "cleaning" | undefined;
        assigneeId?: string | undefined;
        vendor?: string | undefined;
        estCost?: number | undefined;
        cost?: number | undefined;
        chargeTo?: "tenant" | "landlord" | "pec" | undefined;
        dueAt?: string | undefined;
        reportedBy?: string | undefined;
        photos?: string[] | undefined;
        requisitionId?: string | undefined;
        billId?: string | undefined;
        resolvedAt?: string | undefined;
    };
    property: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        landlordId: string;
        type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
        neighbourhood: string;
        address: string;
        district: string;
        description: string;
        photos: string[];
        status: "archived" | "active";
        createdBy?: string | undefined;
        sector?: string | undefined;
        upi?: string | undefined;
        amenities?: string[] | undefined;
        commissionBps?: number | undefined;
        salePrice?: number | undefined;
    };
    landlord: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        commissionBps: number;
        paymentDay: number;
        bank: {
            name: string;
            accountMasked: string;
        };
        createdBy?: string | undefined;
        tin?: string | undefined;
    } | undefined;
    unit: {
        id: string;
        createdAt: string;
        propertyId: string;
        label: string;
        type: "studio" | "1-bed" | "2-bed" | "3-bed" | "house" | "office" | "shop";
        floor: number;
        sizeSqm: number;
        rent: number;
        createdBy?: string | undefined;
        hold?: "maintenance" | "reserved" | undefined;
    } | undefined;
    assignee: {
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
    } | undefined;
    sla: {
        late: number;
        dueToday: boolean;
    } | undefined;
}>;
export type IssueInput = {
    propertyId: string;
    unitId?: string;
    category: NonNullable<MaintenanceTicket["category"]>;
    priority: MaintenanceTicket["priority"];
    title: string;
    description?: string;
    reportedBy?: string;
    estCost?: number;
    status?: "open" | "assigned";
    assigneeId?: string;
};
export declare const reportIssue: (input: IssueInput) => Promise<{
    ticket: {
        id: string;
        createdAt: string;
        ref: string;
        propertyId: string;
        title: string;
        description: string;
        priority: "low" | "medium" | "high" | "urgent";
        status: "done" | "cancelled" | "open" | "assigned" | "in-progress";
        reportedAt: string;
        createdBy?: string | undefined;
        unitId?: string | undefined;
        category?: "other" | "plumbing" | "electrical" | "security" | "appliance" | "painting" | "doors" | "structural" | "cleaning" | undefined;
        assigneeId?: string | undefined;
        vendor?: string | undefined;
        estCost?: number | undefined;
        cost?: number | undefined;
        chargeTo?: "tenant" | "landlord" | "pec" | undefined;
        dueAt?: string | undefined;
        reportedBy?: string | undefined;
        photos?: string[] | undefined;
        requisitionId?: string | undefined;
        billId?: string | undefined;
        resolvedAt?: string | undefined;
    };
    where: string;
}>;
export type TicketPatch = Partial<Pick<MaintenanceTicket, "priority" | "vendor" | "estCost" | "description" | "category">> & {
    assigneeId?: string | null;
};
/** Edits a ticket; assigning someone moves a reported ticket to Assigned. Returns the previous values for Undo. */
export declare const updateTicket: (id: string, patch: TicketPatch) => Promise<{
    before: {
        id: string;
        createdAt: string;
        ref: string;
        propertyId: string;
        title: string;
        description: string;
        priority: "low" | "medium" | "high" | "urgent";
        status: "done" | "cancelled" | "open" | "assigned" | "in-progress";
        reportedAt: string;
        createdBy?: string | undefined;
        unitId?: string | undefined;
        category?: "other" | "plumbing" | "electrical" | "security" | "appliance" | "painting" | "doors" | "structural" | "cleaning" | undefined;
        assigneeId?: string | undefined;
        vendor?: string | undefined;
        estCost?: number | undefined;
        cost?: number | undefined;
        chargeTo?: "tenant" | "landlord" | "pec" | undefined;
        dueAt?: string | undefined;
        reportedBy?: string | undefined;
        photos?: string[] | undefined;
        requisitionId?: string | undefined;
        billId?: string | undefined;
        resolvedAt?: string | undefined;
    };
    after: {
        id: string;
        createdAt: string;
        ref: string;
        propertyId: string;
        title: string;
        description: string;
        priority: "low" | "medium" | "high" | "urgent";
        status: "done" | "cancelled" | "open" | "assigned" | "in-progress";
        reportedAt: string;
        createdBy?: string | undefined;
        unitId?: string | undefined;
        category?: "other" | "plumbing" | "electrical" | "security" | "appliance" | "painting" | "doors" | "structural" | "cleaning" | undefined;
        assigneeId?: string | undefined;
        vendor?: string | undefined;
        estCost?: number | undefined;
        cost?: number | undefined;
        chargeTo?: "tenant" | "landlord" | "pec" | undefined;
        dueAt?: string | undefined;
        reportedBy?: string | undefined;
        photos?: string[] | undefined;
        requisitionId?: string | undefined;
        billId?: string | undefined;
        resolvedAt?: string | undefined;
    };
    assigneeName: string | undefined;
}>;
/** Undo for assign / move: puts the ticket back exactly as it was. */
export declare const restoreTicket: (before: MaintenanceTicket) => Promise<void>;
/** Board moves other than closing. In progress needs an assignee; Done goes through closeTicket. */
export declare const moveTicket: (id: string, status: "open" | "assigned" | "in-progress" | "cancelled") => Promise<{
    before: {
        id: string;
        createdAt: string;
        ref: string;
        propertyId: string;
        title: string;
        description: string;
        priority: "low" | "medium" | "high" | "urgent";
        status: "done" | "cancelled" | "open" | "assigned" | "in-progress";
        reportedAt: string;
        createdBy?: string | undefined;
        unitId?: string | undefined;
        category?: "other" | "plumbing" | "electrical" | "security" | "appliance" | "painting" | "doors" | "structural" | "cleaning" | undefined;
        assigneeId?: string | undefined;
        vendor?: string | undefined;
        estCost?: number | undefined;
        cost?: number | undefined;
        chargeTo?: "tenant" | "landlord" | "pec" | undefined;
        dueAt?: string | undefined;
        reportedBy?: string | undefined;
        photos?: string[] | undefined;
        requisitionId?: string | undefined;
        billId?: string | undefined;
        resolvedAt?: string | undefined;
    };
}>;
export type CloseInput = {
    cost: number;
    chargeTo: NonNullable<MaintenanceTicket["chargeTo"]>;
    vendor?: string;
    note?: string;
};
/**
 * Closes a ticket with its actual cost. A vendor cost becomes an approved bill for Finance to pay;
 * a cost charged to the landlord is deducted on that month's statement (derived from the ticket).
 */
export declare const closeTicket: (id: string, input: CloseInput) => Promise<{
    ticket: {
        id: string;
        createdAt: string;
        ref: string;
        propertyId: string;
        title: string;
        description: string;
        priority: "low" | "medium" | "high" | "urgent";
        status: "done" | "cancelled" | "open" | "assigned" | "in-progress";
        reportedAt: string;
        createdBy?: string | undefined;
        unitId?: string | undefined;
        category?: "other" | "plumbing" | "electrical" | "security" | "appliance" | "painting" | "doors" | "structural" | "cleaning" | undefined;
        assigneeId?: string | undefined;
        vendor?: string | undefined;
        estCost?: number | undefined;
        cost?: number | undefined;
        chargeTo?: "tenant" | "landlord" | "pec" | undefined;
        dueAt?: string | undefined;
        reportedBy?: string | undefined;
        photos?: string[] | undefined;
        requisitionId?: string | undefined;
        billId?: string | undefined;
        resolvedAt?: string | undefined;
    };
    landlord: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        commissionBps: number;
        paymentDay: number;
        bank: {
            name: string;
            accountMasked: string;
        };
        createdBy?: string | undefined;
        tin?: string | undefined;
    } | undefined;
    period: string;
}>;
/** Over-limit estimate: raises a requisition (REQ-…) linked to the ticket and routes it for approval. */
export declare const requestTicketApproval: (id: string) => Promise<{
    ref: string;
    route: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
}>;
declare const dealView: (db: DB, d: Deal) => {
    deal: {
        id: string;
        createdAt: string;
        ref: string;
        title: string;
        kind: "commercial" | "house" | "plot" | "apartment";
        location: string;
        seller: string;
        stage: "listed" | "offer" | "under-contract" | "completed" | "withdrawn";
        stageEnteredAt: string;
        price: number;
        commissionBps: number;
        paid: number;
        viewings: number;
        ownerId: string;
        expectedCloseDate: string;
        createdBy?: string | undefined;
        propertyId?: string | undefined;
        upi?: string | undefined;
        sizeSqm?: number | undefined;
        photo?: string | undefined;
        buyer?: string | undefined;
        buyerContact?: {
            phone?: string | undefined;
            email?: string | undefined;
        } | undefined;
        offer?: {
            amount: number;
            expiresOn: string;
            counter?: boolean | undefined;
        } | undefined;
        agreedPrice?: number | undefined;
        agreementDocument?: string | undefined;
        closedAt?: string | undefined;
        titleTransferOn?: string | undefined;
        withdrawnReason?: string | undefined;
    };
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
    commission: {
        id: string;
        createdAt: string;
        ref: string;
        source: "rent" | "sale";
        sourceId: string;
        period: string;
        basis: number;
        rateBps: number;
        amount: number;
        status: "paid" | "earned";
        createdBy?: string | undefined;
        landlordId?: string | undefined;
        propertyId?: string | undefined;
        pendingAdjustment?: {
            amount: number;
            reason: string;
            byId: string;
            at: string;
        } | undefined;
        receivedAt?: string | undefined;
        transactionId?: string | undefined;
    } | undefined;
};
export type DealView = ReturnType<typeof dealView>;
type AllSales = {
    deals: {
        deal: {
            id: string;
            createdAt: string;
            ref: string;
            title: string;
            kind: "commercial" | "house" | "plot" | "apartment";
            location: string;
            seller: string;
            stage: "listed" | "offer" | "under-contract" | "completed" | "withdrawn";
            stageEnteredAt: string;
            price: number;
            commissionBps: number;
            paid: number;
            viewings: number;
            ownerId: string;
            expectedCloseDate: string;
            createdBy?: string | undefined;
            propertyId?: string | undefined;
            upi?: string | undefined;
            sizeSqm?: number | undefined;
            photo?: string | undefined;
            buyer?: string | undefined;
            buyerContact?: {
                phone?: string | undefined;
                email?: string | undefined;
            } | undefined;
            offer?: {
                amount: number;
                expiresOn: string;
                counter?: boolean | undefined;
            } | undefined;
            agreedPrice?: number | undefined;
            agreementDocument?: string | undefined;
            closedAt?: string | undefined;
            titleTransferOn?: string | undefined;
            withdrawnReason?: string | undefined;
        };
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
        commission: {
            id: string;
            createdAt: string;
            ref: string;
            source: "rent" | "sale";
            sourceId: string;
            period: string;
            basis: number;
            rateBps: number;
            amount: number;
            status: "paid" | "earned";
            createdBy?: string | undefined;
            landlordId?: string | undefined;
            propertyId?: string | undefined;
            pendingAdjustment?: {
                amount: number;
                reason: string;
                byId: string;
                at: string;
            } | undefined;
            receivedAt?: string | undefined;
            transactionId?: string | undefined;
        } | undefined;
    }[];
    kpis: {
        active: number;
        pipeline: number;
        expectedCommission: number;
        receivedFromBuyers: number;
        contractValue: number;
        completedThisYear: {
            id: string;
            createdAt: string;
            ref: string;
            title: string;
            kind: "commercial" | "house" | "plot" | "apartment";
            location: string;
            seller: string;
            stage: "listed" | "offer" | "under-contract" | "completed" | "withdrawn";
            stageEnteredAt: string;
            price: number;
            commissionBps: number;
            paid: number;
            viewings: number;
            ownerId: string;
            expectedCloseDate: string;
            createdBy?: string | undefined;
            propertyId?: string | undefined;
            upi?: string | undefined;
            sizeSqm?: number | undefined;
            photo?: string | undefined;
            buyer?: string | undefined;
            buyerContact?: {
                phone?: string | undefined;
                email?: string | undefined;
            } | undefined;
            offer?: {
                amount: number;
                expiresOn: string;
                counter?: boolean | undefined;
            } | undefined;
            agreedPrice?: number | undefined;
            agreementDocument?: string | undefined;
            closedAt?: string | undefined;
            titleTransferOn?: string | undefined;
            withdrawnReason?: string | undefined;
        }[];
        avgDaysToClose: number | undefined;
    };
};
export declare const getDeal: (ref: string) => Promise<{
    receipts: {
        id: string;
        ref: string;
        date: string;
        amount: number;
    }[];
    activity: {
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
    deal: {
        id: string;
        createdAt: string;
        ref: string;
        title: string;
        kind: "commercial" | "house" | "plot" | "apartment";
        location: string;
        seller: string;
        stage: "listed" | "offer" | "under-contract" | "completed" | "withdrawn";
        stageEnteredAt: string;
        price: number;
        commissionBps: number;
        paid: number;
        viewings: number;
        ownerId: string;
        expectedCloseDate: string;
        createdBy?: string | undefined;
        propertyId?: string | undefined;
        upi?: string | undefined;
        sizeSqm?: number | undefined;
        photo?: string | undefined;
        buyer?: string | undefined;
        buyerContact?: {
            phone?: string | undefined;
            email?: string | undefined;
        } | undefined;
        offer?: {
            amount: number;
            expiresOn: string;
            counter?: boolean | undefined;
        } | undefined;
        agreedPrice?: number | undefined;
        agreementDocument?: string | undefined;
        closedAt?: string | undefined;
        titleTransferOn?: string | undefined;
        withdrawnReason?: string | undefined;
    };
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
    commission: {
        id: string;
        createdAt: string;
        ref: string;
        source: "rent" | "sale";
        sourceId: string;
        period: string;
        basis: number;
        rateBps: number;
        amount: number;
        status: "paid" | "earned";
        createdBy?: string | undefined;
        landlordId?: string | undefined;
        propertyId?: string | undefined;
        pendingAdjustment?: {
            amount: number;
            reason: string;
            byId: string;
            at: string;
        } | undefined;
        receivedAt?: string | undefined;
        transactionId?: string | undefined;
    } | undefined;
}>;
/** Stage move with its guard (dealMoveError). Completing creates the commission (outstanding). */
export declare const moveDealStage: (id: string, to: DealStage, input?: DealMoveInput) => Promise<{
    deal: {
        id: string;
        createdAt: string;
        ref: string;
        title: string;
        kind: "commercial" | "house" | "plot" | "apartment";
        location: string;
        seller: string;
        stage: "listed" | "offer" | "under-contract" | "completed" | "withdrawn";
        stageEnteredAt: string;
        price: number;
        commissionBps: number;
        paid: number;
        viewings: number;
        ownerId: string;
        expectedCloseDate: string;
        createdBy?: string | undefined;
        propertyId?: string | undefined;
        upi?: string | undefined;
        sizeSqm?: number | undefined;
        photo?: string | undefined;
        buyer?: string | undefined;
        buyerContact?: {
            phone?: string | undefined;
            email?: string | undefined;
        } | undefined;
        offer?: {
            amount: number;
            expiresOn: string;
            counter?: boolean | undefined;
        } | undefined;
        agreedPrice?: number | undefined;
        agreementDocument?: string | undefined;
        closedAt?: string | undefined;
        titleTransferOn?: string | undefined;
        withdrawnReason?: string | undefined;
    };
    commission: {
        id: string;
        createdAt: string;
        ref: string;
        source: "rent" | "sale";
        sourceId: string;
        period: string;
        basis: number;
        rateBps: number;
        amount: number;
        status: "paid" | "earned";
        createdBy?: string | undefined;
        landlordId?: string | undefined;
        propertyId?: string | undefined;
        pendingAdjustment?: {
            amount: number;
            reason: string;
            byId: string;
            at: string;
        } | undefined;
        receivedAt?: string | undefined;
        transactionId?: string | undefined;
    } | undefined;
}>;
/**
 * Money from the buyer toward the agreed price. It is held for the seller, so it posts to the
 * books as a liability (2610 Buyer funds held), not PEC income; the transaction is the receipt.
 */
export declare const recordBuyerPayment: (id: string, amount: number, reference: string, method?: PaymentMethod, _accountId?: string) => Promise<{
    paid: number;
    owed: number;
    receipt: string;
}>;
export type ListingInput = {
    title: string;
    kind: Deal["kind"];
    location: string;
    seller: string;
    price: number;
    commissionPct: number;
    upi?: string;
    sizeSqm?: number;
};
export declare const createListing: (input: ListingInput) => Promise<{
    id: string;
    createdAt: string;
    ref: string;
    title: string;
    kind: "commercial" | "house" | "plot" | "apartment";
    location: string;
    seller: string;
    stage: "listed" | "offer" | "under-contract" | "completed" | "withdrawn";
    stageEnteredAt: string;
    price: number;
    commissionBps: number;
    paid: number;
    viewings: number;
    ownerId: string;
    expectedCloseDate: string;
    createdBy?: string | undefined;
    propertyId?: string | undefined;
    upi?: string | undefined;
    sizeSqm?: number | undefined;
    photo?: string | undefined;
    buyer?: string | undefined;
    buyerContact?: {
        phone?: string | undefined;
        email?: string | undefined;
    } | undefined;
    offer?: {
        amount: number;
        expiresOn: string;
        counter?: boolean | undefined;
    } | undefined;
    agreedPrice?: number | undefined;
    agreementDocument?: string | undefined;
    closedAt?: string | undefined;
    titleTransferOn?: string | undefined;
    withdrawnReason?: string | undefined;
}>;
export type TenancyTab = "all" | "active" | "overdue" | "ending" | "upcoming" | "ended";
export declare const pageTenancies: (p: {
    q?: string;
    tab?: TenancyTab;
    property?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
}) => Promise<{
    counts: Record<TenancyTab, number>;
    summary: {
        leases: number;
        running: number;
        upcoming: number;
        overdue: {
            count: number;
            amount: number;
        };
        ending: number;
        notice: number;
        deposit: number;
        properties: {
            slug: string;
            name: string;
        }[];
    };
    items: {
        status: import("../selectors/real-estate-ops.ts").TenancyStatus;
        owed: number;
        overdue: number;
        daysLate: number;
        lease: {
            id: string;
            createdAt: string;
            ref: string;
            unitId: string;
            tenantId: string;
            start: string;
            end: string;
            rent: number;
            frequency: "monthly" | "quarterly" | "yearly";
            deposit: number;
            dueDay: number;
            status: "draft" | "active" | "ended" | "terminated";
            createdBy?: string | undefined;
            renewalOf?: string | undefined;
            contractId?: string | undefined;
            serviceCharge?: number | undefined;
            lateFee?: {
                bps: number;
                afterDays: number;
            } | undefined;
            renewalReminderDays?: number | undefined;
            notes?: string | undefined;
            moveIn?: {
                date: string;
                keys: number;
                checklist: string[];
                electricity?: string | undefined;
                water?: string | undefined;
            } | undefined;
            notice?: {
                givenOn: string;
                moveOut: string;
                reason: string;
                by: "tenant" | "landlord";
            } | undefined;
        };
        tenant: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            kind: "person" | "company";
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            createdBy?: string | undefined;
            idNumber?: string | undefined;
            tin?: string | undefined;
        };
        unit: {
            id: string;
            createdAt: string;
            propertyId: string;
            label: string;
            type: "studio" | "1-bed" | "2-bed" | "3-bed" | "house" | "office" | "shop";
            floor: number;
            sizeSqm: number;
            rent: number;
            createdBy?: string | undefined;
            hold?: "maintenance" | "reserved" | undefined;
        };
        property: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            landlordId: string;
            type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
            neighbourhood: string;
            address: string;
            district: string;
            description: string;
            photos: string[];
            status: "archived" | "active";
            createdBy?: string | undefined;
            sector?: string | undefined;
            upi?: string | undefined;
            amenities?: string[] | undefined;
            commissionBps?: number | undefined;
            salePrice?: number | undefined;
        };
        deposit: number;
    }[];
    nextCursor: string | null;
    total: number;
}>;
export declare const pageLandlordSummaries: (p: {
    q?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
}) => Promise<{
    items: {
        properties: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            landlordId: string;
            type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
            neighbourhood: string;
            address: string;
            district: string;
            description: string;
            photos: string[];
            status: "archived" | "active";
            createdBy?: string | undefined;
            sector?: string | undefined;
            upi?: string | undefined;
            amenities?: string[] | undefined;
            commissionBps?: number | undefined;
            salePrice?: number | undefined;
        }[];
        units: number;
        occupied: number;
        current: import("../selectors/real-estate-ops.ts").Statement;
        last: import("../selectors/real-estate-ops.ts").Statement;
        state: {
            state: import("../selectors/real-estate-ops.ts").PayoutState;
            payout?: Payout;
        };
        landlord: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            commissionBps: number;
            paymentDay: number;
            bank: {
                name: string;
                accountMasked: string;
            };
            createdBy?: string | undefined;
            tin?: string | undefined;
        };
    }[];
    nextCursor: string | null;
    total: number;
}>;

export type TicketFilters = { q?: string; property?: string; priority?: string; category?: string; status?: string; assigneeId?: string; resolvedSince?: string };
/** `total`, `kpis` and `people` come with the first page only. */
export declare const pageTickets: (p: TicketFilters & PageParams) => Promise<
  Page<AllTickets["tickets"][number]> & { kpis?: AllTickets["kpis"] & { unassigned: number; properties: number }; people?: AllTickets["people"] }
>;
export type SaleFilters = { q?: string; kind?: string; ownerId?: string; board?: "true" };
export declare const pageSales: (p: SaleFilters & PageParams) => Promise<
  Page<AllSales["deals"][number]> & { kpis?: AllSales["kpis"]; stages?: { stage: DealStage; count: number; value: number }[] }
>;
