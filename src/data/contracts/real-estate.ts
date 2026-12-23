/** Types of `data/api/real-estate`: the shape `data/remote/real-estate` implements. Types only, no runtime code. */
import type { Lease, MaintenanceTicket, PaymentMethod, Property, Tenant, Unit } from "../../domain/index.ts";
import { unitErrors, propertyBasicsErrors, leaseTermsErrors, remindedLeases } from "../rules/real-estate.ts";
export { unitErrors, propertyBasicsErrors, leaseTermsErrors, remindedLeases };
export declare const listProperties: () => Promise<{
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
    };
    occupancy: {
        rate: number;
        maintenance: number;
        reserved: number;
        occupied: number;
        vacant: number;
        total: number;
    };
}[]>;
export declare const getExpiringLeases: (days?: number) => Promise<{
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
}[]>;
export type RecordRentInput = {
    rentInvoiceId: string;
    amount: number;
    method: PaymentMethod;
    reference: string;
    paidOn?: string;
};
/** S08: everything the overview shows for one month. */
export declare const getOverview: (period: string, months?: number) => Promise<{
    properties: number;
    kpis: {
        billed: number;
        collected: number;
        rate: number;
        occupancy: {
            rate: number;
            maintenance: number;
            reserved: number;
            occupied: number;
            vacant: number;
            total: number;
        };
        occupancyDeltaPts: number;
        overdue: {
            amount: number;
            tenants: number;
            over30: number;
        };
        commission: number;
        commissionPrev: number;
        income: number;
        expenses: number;
        net: number;
        netPrev: number;
        commissionTrend: number[];
        netTrend: number[];
    };
    series: {
        period: string;
        label: string;
        due: number;
        collected: number;
        overdue: number;
    }[];
    byType: {
        type: "apartments" | "houses" | "offices" | "commercial" | "mixed";
        label: string;
        occupied: number;
        total: number;
        rate: number;
    }[];
    arrears: import("../selectors/real-estate-views.ts").ArrearsRow[];
    expiring: {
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
    }[];
    maintenance: {
        counts: {
            open: number;
            assigned: number;
            inProgress: number;
            done: number;
        };
        rows: {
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
        }[];
    };
    top: {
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
        collected: number;
        delta: number;
    }[];
}>;
/** S09: every property with its card stats. */
export declare const listPropertyCards: () => Promise<{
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
    stats: {
        occupancy: {
            rate: number;
            maintenance: number;
            reserved: number;
            occupied: number;
            vacant: number;
            total: number;
        };
        rentRoll: number;
        listedRent: number;
        month: {
            period: string;
            due: number;
            collected: number;
            outstanding: number;
            expenses: number;
            commission: number;
            bps: number;
            payout: number;
        };
        overdueTenants: number;
        overdueAmount: number;
        openTickets: number;
        endingSoon: number;
        floors: number;
    };
}[]>;
/** S11: one property with units, money, attention items and activity. */
export declare const getPropertyDetail: (slug: string) => Promise<{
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
    stats: {
        occupancy: {
            rate: number;
            maintenance: number;
            reserved: number;
            occupied: number;
            vacant: number;
            total: number;
        };
        rentRoll: number;
        listedRent: number;
        month: {
            period: string;
            due: number;
            collected: number;
            outstanding: number;
            expenses: number;
            commission: number;
            bps: number;
            payout: number;
        };
        overdueTenants: number;
        overdueAmount: number;
        openTickets: number;
        endingSoon: number;
        floors: number;
    };
    rows: import("../selectors/real-estate-views.ts").UnitRow[];
    arrears: import("../selectors/real-estate-views.ts").ArrearsRow[];
    tickets: {
        assigneeName: string | undefined;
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
    }[];
    leases: {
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
    }[];
    receipts: import("../selectors/real-estate-views.ts").ReceiptRow[];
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
    months: {
        period: string;
        due: number;
        collected: number;
        outstanding: number;
        expenses: number;
        commission: number;
        bps: number;
        payout: number;
    }[];
}>;
/** S11 / S13 unit panel: unit, its lease and tenant, what's owed and past receipts. */
export declare const getUnitDetail: (propertySlug: string, label: string) => Promise<{
    arrears: {
        owedNow: number;
        overdue: number;
        daysLate: number;
        partial: boolean;
        items: import("../selectors/real-estate-views.ts").OpenItem[];
    } | undefined;
    receipts: import("../selectors/real-estate-views.ts").ReceiptRow[];
    history: {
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
    }[];
    unit: Unit;
    status: import("../selectors/real-estate.ts").UnitStatus;
    lease?: Lease;
    tenant?: Tenant;
    overdue: number;
    daysLate: number;
    ticket?: MaintenanceTicket;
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
}>;
export type NewUnitInput = {
    label: string;
    type: Unit["type"];
    floor: number;
    sizeSqm: number;
    rent: number;
    hold?: Unit["hold"];
};
export type PropertyInput = {
    name: string;
    type: Property["type"];
    district: string;
    sector: string;
    street: string;
    upi: string;
    description?: string;
    amenities: string[];
    landlordId: string;
    commissionBps?: number;
    units: NewUnitInput[];
};
/** S10 finish: creates the property and its units. */
export declare const createProperty: (input: PropertyInput) => Promise<{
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
}>;
/** S11 units tab / S10 step 2 on an existing property. */
export declare const addUnits: (propertyId: string, units: NewUnitInput[]) => Promise<{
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
}[]>;
export declare const updateUnit: (unitId: string, patch: Partial<Pick<Unit, "rent" | "type" | "sizeSqm" | "floor" | "label">> & {
    hold?: Unit["hold"] | null;
}) => Promise<void>;
export declare const removeUnit: (unitId: string) => Promise<{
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
}>;
export declare const restoreUnit: (unit: Unit) => Promise<void>;
/** Hides a property from lists; blocked while leases are running. */
export declare const setPropertyArchived: (propertyId: string, archived: boolean) => Promise<void>;
export declare const listLandlords: () => Promise<{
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
}[]>;
export type LandlordInput = {
    name: string;
    kind: "person" | "company";
    phone?: string;
    email?: string;
    tin?: string;
    commissionBps?: number;
    paymentDay?: number;
    bankName?: string;
    account?: string;
};
export declare const createLandlord: (input: LandlordInput) => Promise<{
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
}>;
export type TenantInput = {
    name: string;
    kind: "person" | "company";
    phone?: string;
    email?: string;
    idNumber?: string;
    tin?: string;
};
export declare const createTenant: (input: TenantInput) => Promise<{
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
}>;
/** What the tenancy agreement says beyond rent and dates; drives escalation, re-rating, extras and notice checks. */
export type LeaseExtraTerms = {
    escalation?: { type: "percent" | "step"; value: number; noticeDays: number };
    currency: "RWF" | "USD";
    rentForeign?: number;
    fxRate?: number;
    guarantor?: { name: string; phone?: string; idNumber?: string };
    extras?: { name: string; monthly: number }[];
    breakClause?: string;
    noticeDays: number;
};
export type LeaseInput = {
    terms?: LeaseExtraTerms;
    unitId: string;
    tenantId: string;
    start: string;
    months: number;
    rent: number;
    serviceCharge?: number;
    frequency: Lease["frequency"];
    dueDay: number;
    deposit: number;
    lateFee?: {
        bps: number;
        afterDays: number;
    };
    renewalReminderDays?: number;
    notes?: string;
    moveIn?: Lease["moveIn"];
};
/** S12 finish: creates the lease, its deposit charge and rent schedule. */
export declare const createLease: (input: LeaseInput) => Promise<{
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
    schedule: {
        id: string;
        createdAt: string;
        ref: string;
        leaseId: string;
        period: string;
        amount: number;
        dueDate: string;
        kind: "rent" | "deposit" | "late-fee" | "service-charge" | "utility" | "extra";
        createdBy?: string | undefined;
    }[];
}>;
/** S12 lease page. */
export declare const getLease: (ref: string) => Promise<{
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
    schedule: {
        paid: number;
        outstanding: number;
        state: import("../selectors/real-estate.ts").RentState;
        daysLate: number;
        invoice: {
            id: string;
            createdAt: string;
            ref: string;
            leaseId: string;
            period: string;
            amount: number;
            dueDate: string;
            kind: "rent" | "deposit" | "late-fee" | "service-charge" | "utility" | "extra";
            createdBy?: string | undefined;
        };
        label: string;
    }[];
    arrears: {
        owedNow: number;
        overdue: number;
        daysLate: number;
        partial: boolean;
        items: import("../selectors/real-estate-views.ts").OpenItem[];
    };
    receipts: import("../selectors/real-estate-views.ts").ReceiptRow[];
}>;
export type LeasePaymentInput = {
    /** Api mode only: the company account that received it. */
    accountId?: string;
    leaseId: string;
    amount: number;
    method: PaymentMethod;
    reference: string;
    date?: string;
    phone?: string;
    note?: string;
};
/**
 * S13: records money from a tenant against what the lease owes now (oldest first) as one
 * receipt (lines share the ref) and one bank/MoMo transaction per ledger code.
 */
export declare const recordLeasePayment: (input: LeasePaymentInput) => Promise<{
    ref: string;
    amount: number;
    lines: {
        id: string;
        createdAt: string;
        ref: string;
        leaseId: string;
        rentInvoiceId: string;
        amount: number;
        method: "momo" | "airtel" | "bank" | "card" | "cash";
        paidAt: string;
        reference: string;
        createdBy?: string | undefined;
        transactionId?: string | undefined;
        payerPhone?: string | undefined;
        note?: string | undefined;
    }[];
    balanceAfter: number;
}>;
/** Undo (10 s) or reversal: removes a receipt's lines and its transactions. */
export declare const reverseReceipt: (ref: string, reason?: string) => Promise<void>;
export declare const getReceipt: (ref: string) => Promise<import("../selectors/real-estate-views.ts").Receipt>;
export declare const listReceipts: () => Promise<import("../selectors/real-estate-views.ts").ReceiptRow[]>;
export declare const listArrears: (propertyId?: string) => Promise<import("../selectors/real-estate-views.ts").ArrearsRow[]>;
/** Logs reminders (SMS/email are simulated) and returns how many went out. */
export declare const sendRentReminders: (leaseIds: string[], channel: "sms" | "email", message: string) => Promise<{
    sent: number;
    skipped: number;
}>;
export declare const getRemindedLeases: () => Promise<Set<string>>;
/** Company block printed on receipts, statements and reports. */
export declare const getLetterhead: () => Promise<{
    name: string;
    tin: string;
    address: string;
}>;
/** Null in demo mode: there is no stored file to link to. */
export declare const getDocumentUrl: (id: string) => Promise<string | null>;
/** S12: units that can be let now (vacant or reserved by hold only) and tenants to pick from. */
export declare const getLeaseSetup: () => Promise<{
    units: {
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
        commissionBps: number;
    }[];
    tenants: {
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
        activeLease: {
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
        } | undefined;
        unitLabel: string | undefined;
    }[];
}>;
export type PropertyPatch = Partial<Pick<Property, "name" | "description" | "address" | "amenities">> & {
    commissionPct?: number | null;
};
/** S11 "Edit details" (short form). */
export declare const updateProperty: (propertyId: string, patch: PropertyPatch) => Promise<void>;
/** Running and upcoming leases with what they owe now (S13 "Record payment" picker). */
export declare const listPayableLeases: () => Promise<{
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
    owed: number;
}[]>;
export * from "./real-estate-ops.ts";
export declare const pageReceipts: (p: {
    q?: string;
    month?: string;
    property?: string;
    method?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
}) => Promise<{
    summary: {
        month: {
            count: number;
            amount: number;
        };
        total: number;
        receipts: number;
        properties: {
            slug: string;
            name: string;
        }[];
    };
    items: import("../selectors/real-estate-views.ts").ReceiptRow[];
    nextCursor: string | null;
    total: number;
}>;
export type CardsQuery = {
    tab?: string;
    q?: string;
    location?: string;
    landlord?: string;
    vacancy?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
};
export declare const pagePropertyCards: (p: CardsQuery) => Promise<{
    counts: {
        [k: string]: number;
    };
    summary: {
        active: number;
        units: number;
        occupied: number;
        vacant: number;
        overdue: number;
        locations: string[];
        landlords: {
            id: string;
            name: string;
        }[];
    };
    totals: {
        rent: number;
        overdue: number;
    };
    items: {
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
        stats: {
            occupancy: {
                rate: number;
                maintenance: number;
                reserved: number;
                occupied: number;
                vacant: number;
                total: number;
            };
            rentRoll: number;
            listedRent: number;
            month: {
                period: string;
                due: number;
                collected: number;
                outstanding: number;
                expenses: number;
                commission: number;
                bps: number;
                payout: number;
            };
            overdueTenants: number;
            overdueAmount: number;
            openTickets: number;
            endingSoon: number;
            floors: number;
        };
    }[];
    nextCursor: string | null;
    total: number;
}>;
export type ArrearsQuery = {
    q?: string;
    property?: string;
    bucket?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
};
export declare const pageArrears: (p: ArrearsQuery) => Promise<{
    amount: number;
    counts: {
        all: number;
        "1-15": number;
        "16-30": number;
        "30+": number;
    };
    properties: {
        id: string;
        name: string;
    }[];
    items: import("../selectors/real-estate-views.ts").ArrearsRow[];
    nextCursor: string | null;
    total: number;
}>;
