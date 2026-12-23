/** Types of `data/api/events`: the shape `data/remote/events` implements. Types only, no runtime code. */
import type { Approval, CheckIn, Event, EventBudgetLine, PaymentMethod } from "../../domain/index.ts";
import { BUDGET_LABEL, type VerdictResult } from "../selectors/events.ts";
import { periodRange, BUDGET_CATEGORIES } from "../rules/events.ts";
export { periodRange, BUDGET_CATEGORIES };
export declare const listEvents: () => Promise<{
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
    alert: import("../selectors/events.ts").EventAlert | undefined;
    ticketTypes: {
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
    }[];
    contractPending: boolean;
}[]>;
export type EventRow = Awaited<ReturnType<typeof listEvents>>[number];
export type OverviewGrain = "month" | "quarter" | "year";
/** S19: KPIs, daily sales, upcoming events, events in the period, budget vs actual, actions, channels. */
export declare const getEventsOverview: (date: string, grain: OverviewGrain) => Promise<{
    label: string;
    from: string;
    to: string;
    user: string;
    kpis: {
        revenue: number;
        prevRevenue: number;
        revenueTrend: number[];
        tickets: number;
        available: number;
        soldForEvents: number;
        cost: number;
        budget: number;
        net: number;
        netTrend: number[];
        lastEvent: {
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
            rate: number;
            checkedIn: number;
            sold: number;
        } | undefined;
    };
    series: {
        total: number;
        vip: number;
        regular: number;
        early: number;
        amount: number;
        date: string;
    }[];
    target: number;
    upcoming: {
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
        alert: import("../selectors/events.ts").EventAlert | undefined;
    }[];
    rows: {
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
        alert: import("../selectors/events.ts").EventAlert | undefined;
        money: {
            income: {
                key: string;
                label: string;
                amount: number;
                detail: string;
            }[];
            totalIncome: number;
            costs: import("../selectors/events.ts").CostLine[];
            spent: number;
            budget: number;
            net: number;
            forecast: {
                income: number;
                costs: number;
                profit: number;
                isForecast: boolean;
            };
        };
        missingReceipts: number;
    }[];
    budgetLines: {
        label: string;
        budget: number;
        actual: number;
    }[];
    actions: {
        id: string;
        kind: "slow" | "contract" | "approval" | "receipt" | "close";
        text: string;
        href: string;
        verb: string;
        billId?: string;
    }[];
    channels: import("../selectors/events.ts").ChannelRow[];
}>;
/** Everything the event page and its tabs need. */
export declare const getEvent: (slug: string) => Promise<{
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
    ticketTypes: {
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
    }[];
    alert: import("../selectors/events.ts").EventAlert | undefined;
    tasks: {
        id: string;
        createdAt: string;
        eventId: string;
        title: string;
        assigneeId: string;
        due: string;
        createdBy?: string | undefined;
        doneAt?: string | undefined;
    }[];
    budget: {
        id: string;
        eventId: string;
        category: "production" | "security" | "venue" | "marketing" | "staffing" | "catering" | "logistics";
        budgeted: number;
    }[];
    money: {
        income: {
            key: string;
            label: string;
            amount: number;
            detail: string;
        }[];
        totalIncome: number;
        costs: import("../selectors/events.ts").CostLine[];
        spent: number;
        budget: number;
        net: number;
        forecast: {
            income: number;
            costs: number;
            profit: number;
            isForecast: boolean;
        };
    };
    pace: {
        points: {
            date: string;
            sold?: number;
            projected?: number;
        }[];
        sold: number;
        projected: number;
        capacity: number;
    };
    team: {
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
    organizer: string | undefined;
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
    bills: {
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
    refundApproval: {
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
    } | undefined;
}>;
export type EventDetail = Awaited<ReturnType<typeof getEvent>>;
export declare const listEventSales: (slug: string) => Promise<{
    sale: {
        id: string;
        createdAt: string;
        ref: string;
        eventId: string;
        ticketTypeId: string;
        qty: number;
        total: number;
        method: "momo" | "airtel" | "bank" | "card" | "cash";
        channel: "corporate" | "box-office" | "online" | "momo-link" | "imported" | "comp" | "agent";
        buyerName: string;
        soldAt: string;
        status: "paid" | "pending" | "refunded";
        createdBy?: string | undefined;
        orderRef?: string | undefined;
        reference?: string | undefined;
        accountId?: string | undefined;
        note?: string | undefined;
        buyerPhone?: string | undefined;
        sellerId?: string | undefined;
        refundedAt?: string | undefined;
        transactionId?: string | undefined;
    };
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
    seller: string | undefined;
}[]>;
export type SaleRow = Awaited<ReturnType<typeof listEventSales>>[number];
export declare const listAttendees: (slug: string) => Promise<{
    ticket: {
        id: string;
        code: string;
        saleId: string;
        ticketTypeId: string;
        eventId: string;
        holder: string;
        status: "cancelled" | "refunded" | "valid" | "used";
    };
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
    sale: {
        id: string;
        createdAt: string;
        ref: string;
        eventId: string;
        ticketTypeId: string;
        qty: number;
        total: number;
        method: "momo" | "airtel" | "bank" | "card" | "cash";
        channel: "corporate" | "box-office" | "online" | "momo-link" | "imported" | "comp" | "agent";
        buyerName: string;
        soldAt: string;
        status: "paid" | "pending" | "refunded";
        createdBy?: string | undefined;
        orderRef?: string | undefined;
        reference?: string | undefined;
        accountId?: string | undefined;
        note?: string | undefined;
        buyerPhone?: string | undefined;
        sellerId?: string | undefined;
        refundedAt?: string | undefined;
        transactionId?: string | undefined;
    };
    checkIn: {
        id: string;
        ticketId: string;
        eventId: string;
        at: string;
        gate: string;
        deviceId: string;
        staffId: string;
        offlineSynced: boolean;
    } | undefined;
}[]>;
export type AttendeeRow = Awaited<ReturnType<typeof listAttendees>>[number];
export declare const getEventHistory: (slug: string) => Promise<{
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
}[]>;
export declare const getEventReport: (slug: string) => Promise<{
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
    ticketTypes: {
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
    }[];
    organizer: string | undefined;
    closedBy: string | undefined;
    money: {
        income: {
            key: string;
            label: string;
            amount: number;
            detail: string;
        }[];
        totalIncome: number;
        costs: import("../selectors/events.ts").CostLine[];
        spent: number;
        budget: number;
        net: number;
        forecast: {
            income: number;
            costs: number;
            profit: number;
            isForecast: boolean;
        };
    };
    checklist: import("../selectors/events.ts").ChecklistItem[];
    channels: import("../selectors/events.ts").ChannelRow[];
    pace: {
        points: {
            date: string;
            sold?: number;
            projected?: number;
        }[];
        sold: number;
        projected: number;
        capacity: number;
    };
    lessons: {
        author: string;
        id: string;
        authorId: string;
        text: string;
        at: string;
    }[];
    vat: number;
}>;
export type EventReport = Awaited<ReturnType<typeof getEventReport>>;
export type CategoryInput = {
    id?: string;
    name: string;
    price: number;
    quantity: number;
    salesStart: string;
    salesEnd: string;
    perks?: string;
    description?: string;
    maxPerOrder?: number;
    inviteOnly?: boolean;
    gate?: string;
};
export type BasicsInput = {
    name: string;
    type: Event["type"];
    venue: string;
    date: string;
    time: string;
    endTime: string;
    capacity: number;
    description?: string;
};
export declare const createEventDraft: (b: BasicsInput) => Promise<{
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
}>;
/** Saves one wizard step. Categories with tickets sold can't be removed or cut below sales. */
export declare const saveEventSetup: (slug: string, patch: {
    basics?: BasicsInput;
    categories?: CategoryInput[];
    free?: boolean;
    checkout?: Event["checkout"];
    budget?: Partial<Record<EventBudgetLine["category"], number>>;
}) => Promise<{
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
}>;
/** Review → publish: puts tickets on sale. Checks categories against capacity. */
export declare const publishEvent: (slug: string) => Promise<{
    status: "on-sale";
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
}>;
/** Deletes a draft (planning, nothing sold). Returns a restore function's input for Undo. */
export declare const discardEvent: (slug: string) => Promise<{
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
    ticketTypes: {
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
    }[];
    lines: {
        id: string;
        eventId: string;
        category: "production" | "security" | "venue" | "marketing" | "staffing" | "catering" | "logistics";
        budgeted: number;
    }[];
}>;
export declare const restoreEvent: (s: Awaited<ReturnType<typeof discardEvent>>) => Promise<void>;
export declare const duplicateEvent: (slug: string, name: string, date: string) => Promise<{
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
}>;
export declare const postponeEvent: (slug: string, date: string, time: string, reason: string) => Promise<{
    event: {
        status: "postponed";
        startsAt: string;
        endsAt: string;
        postponedFrom: string;
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        type: "concert" | "sport" | "gala" | "festival" | "corporate" | "conference";
        description: string;
        venue: string;
        organizerId: string;
        team: string[];
        capacity: number;
        expectedAttendance: number;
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
    };
    holders: number;
}>;
/** Cancels and queues one refund approval for every paid order (Finance decides). */
export declare const cancelEvent: (slug: string, _reason?: string) => Promise<{
    orders: number;
    amount: number;
}>;
export declare const sendUpdateToHolders: (slug: string, message: string, channel: "sms" | "email") => Promise<{
    recipients: number;
}>;
export declare const setCategoryPaused: (ticketTypeId: string, paused: boolean) => Promise<{
    paused: boolean;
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
    sort?: number | undefined;
}>;
export declare const addCategoryQuantity: (ticketTypeId: string, extra: number) => Promise<{
    quantity: number;
    id: string;
    createdAt: string;
    eventId: string;
    name: string;
    price: number;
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
}>;
/** Events a seller can sell for right now, with what's left per category. */
export declare const listSellable: () => Promise<{
    events: {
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
        ticketTypes: {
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
        }[];
    }[];
    shift: {
        orders: number;
        tickets: number;
        total: number;
        byMethod: {
            count: number;
            amount: number;
            method: string;
        }[];
    };
    seller: {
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
    };
    accounts: {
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
    }[];
}>;
/** Past buyer by phone ("Existing buyer: 3 past tickets"). */
export declare const lookupBuyer: (phone: string) => Promise<{
    name: string;
    tickets: number;
} | null>;
export type OrderInput = {
    eventId: string;
    lines: {
        ticketTypeId: string;
        qty: number;
        seatIds?: string[];
    }[];
    buyerName: string;
    buyerPhone?: string;
    buyerEmail?: string;
    method: PaymentMethod;
    reference?: string;
    accountId?: string;
    sms?: boolean;
    /** Complimentary: no money, reason required. */
    comp?: {
        reason: string;
    };
    note?: string;
};
/** One checkout: validates stock, limits and reference, writes sales + tickets + ledger in one go. */
export declare const sellOrder: (input: OrderInput) => Promise<{
    orderRef: string;
    tickets: number;
    total: number;
    smsFailed: boolean;
}>;
export declare const getOrder: (orderRef: string) => Promise<{
    company: {
        name: string;
        tin: string;
    };
    orderRef: string;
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
    sale: {
        id: string;
        createdAt: string;
        ref: string;
        eventId: string;
        ticketTypeId: string;
        qty: number;
        total: number;
        method: "momo" | "airtel" | "bank" | "card" | "cash";
        channel: "corporate" | "box-office" | "online" | "momo-link" | "imported" | "comp" | "agent";
        buyerName: string;
        soldAt: string;
        status: "paid" | "pending" | "refunded";
        createdBy?: string | undefined;
        orderRef?: string | undefined;
        reference?: string | undefined;
        accountId?: string | undefined;
        note?: string | undefined;
        buyerPhone?: string | undefined;
        sellerId?: string | undefined;
        refundedAt?: string | undefined;
        transactionId?: string | undefined;
    };
    lines: {
        sale: {
            id: string;
            createdAt: string;
            ref: string;
            eventId: string;
            ticketTypeId: string;
            qty: number;
            total: number;
            method: "momo" | "airtel" | "bank" | "card" | "cash";
            channel: "corporate" | "box-office" | "online" | "momo-link" | "imported" | "comp" | "agent";
            buyerName: string;
            soldAt: string;
            status: "paid" | "pending" | "refunded";
            createdBy?: string | undefined;
            orderRef?: string | undefined;
            reference?: string | undefined;
            accountId?: string | undefined;
            note?: string | undefined;
            buyerPhone?: string | undefined;
            sellerId?: string | undefined;
            refundedAt?: string | undefined;
            transactionId?: string | undefined;
        };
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
        qty: number;
        unitPrice: number;
        total: number;
        tickets: {
            id: string;
            code: string;
            saleId: string;
            ticketTypeId: string;
            eventId: string;
            holder: string;
            status: "cancelled" | "refunded" | "valid" | "used";
        }[];
    }[];
    total: number;
    vat: number;
    net: number;
    seller: {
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
}>;
export type OrderDetail = NonNullable<Awaited<ReturnType<typeof getOrder>>>;
export declare const getShift: () => Promise<{
    orders: number;
    tickets: number;
    total: number;
    byMethod: {
        count: number;
        amount: number;
        method: string;
    }[];
    seller: {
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
    };
}>;
/** Refund one order now (≤200,000 RWF) or send it for Finance approval. */
export declare const refundSale: (saleId: string, reason: string) => Promise<{
    approval: true;
} | {
    approval: false;
}>;
/** Final decision on an events approval (called by operations.decideApproval): approved refunds are paid out. */
export declare function applyEventsApproval(a: Approval, outcome: "approved" | "rejected" | "changes-requested"): void;
/** Corporate bank transfer arrived: the pending order becomes paid. */
export declare const markSalePaid: (saleId: string, reference: string) => Promise<{
    id: string;
    createdAt: string;
    ref: string;
    eventId: string;
    ticketTypeId: string;
    qty: number;
    total: number;
    method: "momo" | "airtel" | "bank" | "card" | "cash";
    channel: "corporate" | "box-office" | "online" | "momo-link" | "imported" | "comp" | "agent";
    buyerName: string;
    soldAt: string;
    status: "paid" | "pending" | "refunded";
    createdBy?: string | undefined;
    orderRef?: string | undefined;
    reference?: string | undefined;
    accountId?: string | undefined;
    note?: string | undefined;
    buyerPhone?: string | undefined;
    sellerId?: string | undefined;
    refundedAt?: string | undefined;
    transactionId?: string | undefined;
}>;
/** Ticket list for one event, cached on the device for offline scanning. */
export declare const getCheckInList: (slug: string) => Promise<{
    events: {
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
    }[];
    tickets: {
        id: string;
        code: string;
        saleId: string;
        ticketTypeId: string;
        eventId: string;
        holder: string;
        status: "cancelled" | "refunded" | "valid" | "used";
    }[];
    ticketSales: {
        id: string;
        createdAt: string;
        ref: string;
        eventId: string;
        ticketTypeId: string;
        qty: number;
        total: number;
        method: "momo" | "airtel" | "bank" | "card" | "cash";
        channel: "corporate" | "box-office" | "online" | "momo-link" | "imported" | "comp" | "agent";
        buyerName: string;
        soldAt: string;
        status: "paid" | "pending" | "refunded";
        createdBy?: string | undefined;
        orderRef?: string | undefined;
        reference?: string | undefined;
        accountId?: string | undefined;
        note?: string | undefined;
        buyerPhone?: string | undefined;
        sellerId?: string | undefined;
        refundedAt?: string | undefined;
        transactionId?: string | undefined;
    }[];
    ticketTypes: {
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
    }[];
    checkIns: {
        id: string;
        ticketId: string;
        eventId: string;
        at: string;
        gate: string;
        deviceId: string;
        staffId: string;
        offlineSynced: boolean;
    }[];
    fetchedAt: string;
}>;
export type CheckInList = Awaited<ReturnType<typeof getCheckInList>>;
export declare const getDoorContext: (slug: string) => Promise<{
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
    user: {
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
    };
    supervisor: {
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
    counter: {
        sold: number;
        checkedIn: number;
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
            checkedIn: number;
        }[];
    };
    ticketTypes: {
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
    }[];
}>;
/** Online scan: server verdict, and a check-in record when valid. */
export declare const checkIn: (eventId: string, code: string, gate: string, opts?: {
    allowGate?: boolean;
    deviceId?: string;
    at?: string;
}) => Promise<VerdictResult>;
export type QueuedScan = {
    code: string;
    gate: string;
    at: string;
    deviceId: string;
    ticketId: string;
};
/** Sends offline scans. A ticket another gate already let in is a conflict, flagged for review. */
export declare const syncCheckIns: (eventId: string, queue: QueuedScan[]) => Promise<{
    synced: number;
    conflicts: {
        code: string;
        other: CheckIn;
    }[];
    rejected: string[];
}>;
export declare const undoCheckIn: (checkInId: string) => Promise<{
    id: string;
    ticketId: string;
    eventId: string;
    at: string;
    gate: string;
    deviceId: string;
    staffId: string;
    offlineSynced: boolean;
}>;
/** Lets scanning start before the usual doors time (supervisor decision, logged). */
export declare const openDoors: (eventId: string) => Promise<{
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
}>;
export declare const attachReceipt: (billId: string, fileName: string, sizeBytes: number, _file?: File) => Promise<{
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
}>;
/** Who to chase for a bill's receipt, and about what. */
export declare const getReceiptReminder: (billId: string) => Promise<{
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
    eventName: string;
    to: {
        id: string;
        name: string;
    };
} | null>;
export declare const sendReceiptReminder: (billId: string, toUserId: string, message: string) => Promise<{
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
}>;
export declare const markIncomeReceived: (slug: string, incomeId: string) => Promise<{
    id: string;
    kind: "sponsorship" | "vendor-fees";
    label: string;
    amount: number;
    count: number;
    received: boolean;
}>;
export declare const addLesson: (slug: string, text: string) => Promise<{
    id: string;
    authorId: string;
    text: string;
    at: string;
}>;
/**
 * Locks the figures. Blocked by the checklist; a loss or a cost line >10% over budget needs a
 * written reason (kept on the event and in the audit log).
 */
export declare const closeEvent: (slug: string, reason?: string) => Promise<{
    net: number;
}>;
export { BUDGET_LABEL };
/** Ticks an event task done (or back to open). Assignees may tick their own; editors any. */
export declare const setTaskDone: (taskId: string, done: boolean) => Promise<{
    doneAt: string | undefined;
    id: string;
    createdAt: string;
    eventId: string;
    title: string;
    assigneeId: string;
    due: string;
    createdBy?: string | undefined;
}>;
export type NewTask = {
    eventId: string;
    title: string;
    due: string;
    assigneeId: string;
};
export declare const createTask: (input: NewTask) => Promise<{
    task: {
        id: string;
        createdAt: string;
        createdBy: string;
        eventId: string;
        title: string;
        assigneeId: string;
        due: string;
    };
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
}>;
export declare const removeTask: (taskId: string) => Promise<void>;
/** Venue agreement, permit or quote attached to the event (setup step 4, Documents tab). */
export declare const addEventDocument: (slug: string, fileName: string, sizeBytes: number, _file?: File) => Promise<{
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
}>;
/** People an event task can go to: the events team and yourself. */
export declare const listAssignees: () => Promise<{
    id: string;
    name: string;
    title: string;
}[]>;
/** Known venues with the largest capacity used there (Basics step suggestions). */
export declare const listVenues: () => Promise<{
    name: string;
    capacity: number;
}[]>;
/** Common prices for an event type, from past categories (price chips). */
export declare const pricesFor: (type: Event["type"]) => Promise<number[]>;
export type EventTab = "all" | "upcoming" | "planning" | "completed" | "postponed" | "cancelled";
export type EventListQuery = {
    q?: string;
    tab: EventTab;
    venue?: string;
    type?: string;
    alert?: string;
    from?: string;
    to?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
};
export declare const pageEvents: (p: EventListQuery) => Promise<{
    counts: Record<EventTab, number>;
    summary: {
        events: number;
        onSale: number;
        upcoming: number;
        planning: number;
        completedThisYear: number;
        sold: number;
        capacity: number;
        revenue: number;
        belowTarget: number;
        venues: string[];
    };
    items: {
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
        alert: import("../selectors/events.ts").EventAlert | undefined;
        ticketTypes: {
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
        }[];
        contractPending: boolean;
    }[];
    nextCursor: string | null;
    total: number;
}>;
export type SalesQuery = {
    q?: string;
    channel?: string;
    status?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
};
export declare const pageEventSales: (slug: string, p: SalesQuery) => Promise<{
    paidTotal: number;
    items: {
        sale: {
            id: string;
            createdAt: string;
            ref: string;
            eventId: string;
            ticketTypeId: string;
            qty: number;
            total: number;
            method: "momo" | "airtel" | "bank" | "card" | "cash";
            channel: "corporate" | "box-office" | "online" | "momo-link" | "imported" | "comp" | "agent";
            buyerName: string;
            soldAt: string;
            status: "paid" | "pending" | "refunded";
            createdBy?: string | undefined;
            orderRef?: string | undefined;
            reference?: string | undefined;
            accountId?: string | undefined;
            note?: string | undefined;
            buyerPhone?: string | undefined;
            sellerId?: string | undefined;
            refundedAt?: string | undefined;
            transactionId?: string | undefined;
        };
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
        seller: string | undefined;
    }[];
    nextCursor: string | null;
    total: number;
}>;
export declare const pageAttendees: (slug: string, p: {
    q?: string;
    state?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
}) => Promise<{
    checkedIn: number;
    items: {
        ticket: {
            id: string;
            code: string;
            saleId: string;
            ticketTypeId: string;
            eventId: string;
            holder: string;
            status: "cancelled" | "refunded" | "valid" | "used";
        };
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
        sale: {
            id: string;
            createdAt: string;
            ref: string;
            eventId: string;
            ticketTypeId: string;
            qty: number;
            total: number;
            method: "momo" | "airtel" | "bank" | "card" | "cash";
            channel: "corporate" | "box-office" | "online" | "momo-link" | "imported" | "comp" | "agent";
            buyerName: string;
            soldAt: string;
            status: "paid" | "pending" | "refunded";
            createdBy?: string | undefined;
            orderRef?: string | undefined;
            reference?: string | undefined;
            accountId?: string | undefined;
            note?: string | undefined;
            buyerPhone?: string | undefined;
            sellerId?: string | undefined;
            refundedAt?: string | undefined;
            transactionId?: string | undefined;
        };
        checkIn: {
            id: string;
            ticketId: string;
            eventId: string;
            at: string;
            gate: string;
            deviceId: string;
            staffId: string;
            offlineSynced: boolean;
        } | undefined;
    }[];
    nextCursor: string | null;
    total: number;
}>;
