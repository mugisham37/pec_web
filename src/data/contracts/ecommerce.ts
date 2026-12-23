/** Types of `data/api/ecommerce`: the shape `data/remote/ecommerce` implements. Types only, no runtime code. */
import type { Approval, Invoice, Order, PaymentMethod, Product, Return, StockAdjustment, User } from "../../domain/index.ts";
import type { DB } from "../schema.ts";
import { seesCost, ORDER_INVOICE_DAYS } from "../rules/ecommerce.ts";
export { seesCost, ORDER_INVOICE_DAYS };
/** S26: results for the period and the one before, series, pipeline, deliveries, sellers, alerts, returns. */
export declare const getOverview: (from: string, to: string) => Promise<{
    seesCost: boolean;
    results: {
        sales: number;
        vat: number;
        orders: number;
        average: number;
        cogs: number;
        gross: number;
        margin: number;
        refunds: number;
        spend: number;
        net: number;
    };
    previous: {
        sales: number;
        vat: number;
        orders: number;
        average: number;
        cogs: number;
        gross: number;
        margin: number;
        refunds: number;
        spend: number;
        net: number;
    };
    series: {
        monthly: boolean;
        points: {
            sales: number;
            orders: number;
            date: string;
        }[];
    };
    prevSeries: {
        monthly: boolean;
        points: {
            sales: number;
            orders: number;
            date: string;
        }[];
    };
    pipeline: {
        live: {
            status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
            count: number;
            value: number;
            unpaid: number;
            delayed: number;
        }[];
        delivered: {
            count: number;
            value: number;
        };
        closed: {
            count: number;
            value: number;
        };
    };
    deliveries: {
        order: {
            id: string;
            createdAt: string;
            ref: string;
            customerId: string;
            lines: {
                id: string;
                variantId: string;
                qty: number;
                unitPrice: number;
                discount: number;
            }[];
            deliveryFee: number;
            discount: number;
            status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
            paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
            paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
            channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
            deliveryArea: string;
            placedAt: string;
            createdBy?: string | undefined;
            riderName?: string | undefined;
            paidAt?: string | undefined;
            deliveredAt?: string | undefined;
            transactionId?: string | undefined;
            invoiceId?: string | undefined;
            reserved?: boolean | undefined;
            confirmedAt?: string | undefined;
            packedAt?: string | undefined;
            dispatchedAt?: string | undefined;
            eta?: string | undefined;
            wasEta?: string | undefined;
            delayNote?: string | undefined;
            pickup?: boolean | undefined;
            address?: string | undefined;
            slot?: string | undefined;
            note?: string | undefined;
            riderNote?: string | undefined;
            paymentRef?: string | undefined;
            payerPhone?: string | undefined;
            discountReason?: string | undefined;
            smsConfirm?: boolean | undefined;
        };
        customer: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            kind: "person" | "company";
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            address: string;
            createdBy?: string | undefined;
            tin?: string | undefined;
            prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        } | undefined;
        total: number;
        vat: number;
        units: number;
        step: number;
        delayed: boolean;
        returns: {
            id: string;
            createdAt: string;
            ref: string;
            orderId: string;
            lines: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            }[];
            reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
            status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
            refundAmount: number;
            restock: boolean;
            requestedAt: string;
            createdBy?: string | undefined;
            refundedAt?: string | undefined;
            note?: string | undefined;
            approvedAt?: string | undefined;
            receivedAt?: string | undefined;
            receivedBy?: string | undefined;
            refundType?: "full" | "partial" | "store-credit" | undefined;
            refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
            refundTo?: string | undefined;
            refundDelivery?: boolean | undefined;
            rejectReason?: string | undefined;
        }[];
    }[];
    best: {
        prevUnits: number;
        units: number;
        revenue: number;
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
    }[];
    alerts: {
        variantId: string;
        suggested: number;
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        onHand: number;
        reserved: number;
        available: number;
        incoming: number;
        incomingPo: {
            ref: string;
            due: string;
        };
        state: import("../selectors/ecommerce.ts").StockState;
        value: number;
    }[];
    returns: {
        count: number;
        refunded: number;
        refundedCount: number;
        rate: number;
        reasons: ["damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective", number][];
        pending: {
            id: string;
            createdAt: string;
            ref: string;
            orderId: string;
            lines: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            }[];
            reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
            status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
            refundAmount: number;
            restock: boolean;
            requestedAt: string;
            createdBy?: string | undefined;
            refundedAt?: string | undefined;
            note?: string | undefined;
            approvedAt?: string | undefined;
            receivedAt?: string | undefined;
            receivedBy?: string | undefined;
            refundType?: "full" | "partial" | "store-credit" | undefined;
            refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
            refundTo?: string | undefined;
            refundDelivery?: boolean | undefined;
            rejectReason?: string | undefined;
        }[];
    };
    products: number;
    suppliers: {
        id: string;
        name: string;
        leadTimeDays: number | undefined;
    }[];
}>;
/** Products with stock position, units sold this month and the supplier. */
export declare const listProducts: () => Promise<{
    sold: number;
    supplier: string;
    cost: number | undefined;
    product: {
        id: string;
        createdAt: string;
        name: string;
        slug: string;
        sku: string;
        category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
        supplierId: string;
        cost: number;
        price: number;
        image: string;
        lowStockAt: number;
        status: "archived" | "active";
        createdBy?: string | undefined;
        maxStock?: number | undefined;
        barcode?: string | undefined;
        pendingPrice?: number | undefined;
    };
    onHand: number;
    reserved: number;
    available: number;
    incoming: number;
    incomingPo: {
        ref: string;
        due: string;
    };
    state: import("../selectors/ecommerce.ts").StockState;
    value: number;
}[]>;
export declare const getProduct: (sku: string) => Promise<{
    product: {
        id: string;
        createdAt: string;
        name: string;
        slug: string;
        sku: string;
        category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
        supplierId: string;
        cost: number;
        price: number;
        image: string;
        lowStockAt: number;
        status: "archived" | "active";
        createdBy?: string | undefined;
        maxStock?: number | undefined;
        barcode?: string | undefined;
        pendingPrice?: number | undefined;
    };
    stock: {
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        onHand: number;
        reserved: number;
        available: number;
        incoming: number;
        incomingPo: {
            ref: string;
            due: string;
        };
        state: import("../selectors/ecommerce.ts").StockState;
        value: number;
    };
    variants: {
        variant: {
            id: string;
            productId: string;
            sku: string;
            options: Record<string, string>;
            price?: number | undefined;
        };
        available: number;
    }[];
    sales: {
        date: string;
        units: number;
    }[];
    units30: number;
    unitsPrev30: number;
    revenue30: number;
    movements: {
        label: string;
        ref?: string;
        href?: string;
        movement: {
            id: string;
            variantId: string;
            qty: number;
            reason: "sale" | "opening" | "receive" | "adjust" | "return" | "write-off" | "cancel";
            at: string;
            source?: {
                type: "purchase-order" | "order" | "return" | "adjustment";
                id: string;
            } | undefined;
            byId?: string | undefined;
            note?: string | undefined;
        };
    }[];
    supplier: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        tin: string;
        paymentTermsDays: number;
        createdBy?: string | undefined;
        leadTimeDays?: number | undefined;
    } | undefined;
    lastCost: number | undefined;
    pendingApproval: {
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
    seesCost: boolean;
}>;
export type ProductInput = {
    name: string;
    category: Product["category"];
    price: number;
    cost: number;
    supplierId: string;
    lowStockAt: number;
    maxStock?: number;
};
export declare const createProduct: (input: ProductInput) => Promise<{
    id: string;
    createdAt: string;
    name: string;
    slug: string;
    sku: string;
    category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
    supplierId: string;
    cost: number;
    price: number;
    image: string;
    lowStockAt: number;
    status: "archived" | "active";
    createdBy?: string | undefined;
    maxStock?: number | undefined;
    barcode?: string | undefined;
    pendingPrice?: number | undefined;
}>;
/** Edits product details. A price change by shop staff waits for the store manager instead of saving. */
/** `_version` is the server's If-Match; the demo store has no versions. */
export declare const updateProduct: (id: string, patch: Partial<ProductInput>, _version?: number) => Promise<{
    pendingPrice: boolean;
    before: {
        id: string;
        createdAt: string;
        name: string;
        slug: string;
        sku: string;
        category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
        supplierId: string;
        cost: number;
        price: number;
        image: string;
        lowStockAt: number;
        status: "archived" | "active";
        createdBy?: string | undefined;
        maxStock?: number | undefined;
        barcode?: string | undefined;
        pendingPrice?: number | undefined;
    };
}>;
export declare const restoreProduct: (before: Product) => Promise<void>;
export declare const setProductArchived: (id: string, archived: boolean) => Promise<{
    id: string;
    createdAt: string;
    name: string;
    slug: string;
    sku: string;
    category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
    supplierId: string;
    cost: number;
    price: number;
    image: string;
    lowStockAt: number;
    status: "archived" | "active";
    createdBy?: string | undefined;
    maxStock?: number | undefined;
    barcode?: string | undefined;
    pendingPrice?: number | undefined;
}>;
export declare const duplicateProduct: (id: string) => Promise<{
    id: string;
    createdAt: string;
    name: string;
    slug: string;
    sku: string;
    category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
    supplierId: string;
    cost: number;
    price: number;
    image: string;
    lowStockAt: number;
    status: "archived" | "active";
    createdBy?: string | undefined;
    maxStock?: number | undefined;
    barcode?: string | undefined;
    pendingPrice?: number | undefined;
}>;
export declare const getInventory: () => Promise<{
    rows: {
        last: {
            id: string;
            variantId: string;
            qty: number;
            reason: "sale" | "opening" | "receive" | "adjust" | "return" | "write-off" | "cancel";
            at: string;
            source?: {
                type: "purchase-order" | "order" | "return" | "adjustment";
                id: string;
            } | undefined;
            byId?: string | undefined;
            note?: string | undefined;
        } | undefined;
        supplier: string;
        variantId: string;
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        onHand: number;
        reserved: number;
        available: number;
        incoming: number;
        incomingPo: {
            ref: string;
            due: string;
        };
        state: import("../selectors/ecommerce.ts").StockState;
        value: number;
    }[];
    kpis: {
        value: number;
        low: number;
        out: number;
        overstock: number;
        writeOffs: number;
        reorderValue: number;
    };
    recent: {
        label: string;
        ref?: string;
        href?: string;
        movement: {
            id: string;
            variantId: string;
            qty: number;
            reason: "sale" | "opening" | "receive" | "adjust" | "return" | "write-off" | "cancel";
            at: string;
            source?: {
                type: "purchase-order" | "order" | "return" | "adjustment";
                id: string;
            } | undefined;
            byId?: string | undefined;
            note?: string | undefined;
        };
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        by: string | undefined;
    }[];
    pending: {
        id: string;
        createdAt: string;
        ref: string;
        variantId: string;
        mode: "set" | "remove" | "add";
        delta: number;
        reason: "other" | "expired" | "count" | "damaged" | "lost" | "returned-to-supplier" | "found" | "customer-return";
        cost: number;
        status: "pending-approval" | "rejected" | "posted" | "reversed";
        createdBy?: string | undefined;
        note?: string | undefined;
        hasPhoto?: boolean | undefined;
    }[];
    seesCost: boolean;
}>;
export type AdjustInput = {
    variantId: string;
    mode: StockAdjustment["mode"];
    qty: number;
    reason: StockAdjustment["reason"];
    note?: string;
    hasPhoto?: boolean;
    expectedAvailable?: number;
};
/**
 * Records a stock adjustment. Removals post as write-offs at cost; above 100,000 RWF they wait for
 * approval and stock doesn't move until approved. "Set" takes the counted on-hand quantity.
 */
export declare const adjustStock: (input: AdjustInput) => Promise<{
    adjustment: {
        id: string;
        createdAt: string;
        ref: string;
        variantId: string;
        mode: "set" | "remove" | "add";
        delta: number;
        reason: "other" | "expired" | "count" | "damaged" | "lost" | "returned-to-supplier" | "found" | "customer-return";
        cost: number;
        status: "pending-approval" | "rejected" | "posted" | "reversed";
        createdBy?: string | undefined;
        note?: string | undefined;
        hasPhoto?: boolean | undefined;
    };
    applied: boolean;
    before: number;
    after: number;
    availableAfter: number;
    product: {
        id: string;
        createdAt: string;
        name: string;
        slug: string;
        sku: string;
        category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
        supplierId: string;
        cost: number;
        price: number;
        image: string;
        lowStockAt: number;
        status: "archived" | "active";
        createdBy?: string | undefined;
        maxStock?: number | undefined;
        barcode?: string | undefined;
        pendingPrice?: number | undefined;
    };
    belowReorder: boolean;
}>;
/** Undo a posted adjustment (toast Undo): a reversing movement, the adjustment marked reversed. */
export declare const undoAdjustment: (id: string) => Promise<void>;
export declare const listCustomers: () => Promise<{
    customer: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        kind: "person" | "company";
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        address: string;
        createdBy?: string | undefined;
        tin?: string | undefined;
        prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
    };
    stats: {
        orders: number;
        spent: number;
        open: number;
        unpaid: number;
        lastOrder: string | undefined;
        returns: number;
    };
}[]>;
export declare const getCustomer: (slug: string) => Promise<{
    customer: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        kind: "person" | "company";
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        address: string;
        createdBy?: string | undefined;
        tin?: string | undefined;
        prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
    };
    stats: {
        orders: number;
        spent: number;
        open: number;
        unpaid: number;
        lastOrder: string | undefined;
        returns: number;
    };
    orders: {
        order: {
            id: string;
            createdAt: string;
            ref: string;
            customerId: string;
            lines: {
                id: string;
                variantId: string;
                qty: number;
                unitPrice: number;
                discount: number;
            }[];
            deliveryFee: number;
            discount: number;
            status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
            paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
            paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
            channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
            deliveryArea: string;
            placedAt: string;
            createdBy?: string | undefined;
            riderName?: string | undefined;
            paidAt?: string | undefined;
            deliveredAt?: string | undefined;
            transactionId?: string | undefined;
            invoiceId?: string | undefined;
            reserved?: boolean | undefined;
            confirmedAt?: string | undefined;
            packedAt?: string | undefined;
            dispatchedAt?: string | undefined;
            eta?: string | undefined;
            wasEta?: string | undefined;
            delayNote?: string | undefined;
            pickup?: boolean | undefined;
            address?: string | undefined;
            slot?: string | undefined;
            note?: string | undefined;
            riderNote?: string | undefined;
            paymentRef?: string | undefined;
            payerPhone?: string | undefined;
            discountReason?: string | undefined;
            smsConfirm?: boolean | undefined;
        };
        customer: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            kind: "person" | "company";
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            address: string;
            createdBy?: string | undefined;
            tin?: string | undefined;
            prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        } | undefined;
        total: number;
        vat: number;
        units: number;
        step: number;
        delayed: boolean;
        returns: {
            id: string;
            createdAt: string;
            ref: string;
            orderId: string;
            lines: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            }[];
            reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
            status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
            refundAmount: number;
            restock: boolean;
            requestedAt: string;
            createdBy?: string | undefined;
            refundedAt?: string | undefined;
            note?: string | undefined;
            approvedAt?: string | undefined;
            receivedAt?: string | undefined;
            receivedBy?: string | undefined;
            refundType?: "full" | "partial" | "store-credit" | undefined;
            refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
            refundTo?: string | undefined;
            refundDelivery?: boolean | undefined;
            rejectReason?: string | undefined;
        }[];
    }[];
    returns: {
        ret: {
            id: string;
            createdAt: string;
            ref: string;
            orderId: string;
            lines: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            }[];
            reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
            status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
            refundAmount: number;
            restock: boolean;
            requestedAt: string;
            createdBy?: string | undefined;
            refundedAt?: string | undefined;
            note?: string | undefined;
            approvedAt?: string | undefined;
            receivedAt?: string | undefined;
            receivedBy?: string | undefined;
            refundType?: "full" | "partial" | "store-credit" | undefined;
            refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
            refundTo?: string | undefined;
            refundDelivery?: boolean | undefined;
            rejectReason?: string | undefined;
        };
        order: {
            id: string;
            createdAt: string;
            ref: string;
            customerId: string;
            lines: {
                id: string;
                variantId: string;
                qty: number;
                unitPrice: number;
                discount: number;
            }[];
            deliveryFee: number;
            discount: number;
            status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
            paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
            paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
            channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
            deliveryArea: string;
            placedAt: string;
            createdBy?: string | undefined;
            riderName?: string | undefined;
            paidAt?: string | undefined;
            deliveredAt?: string | undefined;
            transactionId?: string | undefined;
            invoiceId?: string | undefined;
            reserved?: boolean | undefined;
            confirmedAt?: string | undefined;
            packedAt?: string | undefined;
            dispatchedAt?: string | undefined;
            eta?: string | undefined;
            wasEta?: string | undefined;
            delayNote?: string | undefined;
            pickup?: boolean | undefined;
            address?: string | undefined;
            slot?: string | undefined;
            note?: string | undefined;
            riderNote?: string | undefined;
            paymentRef?: string | undefined;
            payerPhone?: string | undefined;
            discountReason?: string | undefined;
            smsConfirm?: boolean | undefined;
        };
        customer: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            kind: "person" | "company";
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            address: string;
            createdBy?: string | undefined;
            tin?: string | undefined;
            prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        } | undefined;
        items: {
            rl: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            };
            line: {
                id: string;
                variantId: string;
                qty: number;
                unitPrice: number;
                discount: number;
            };
            product: {
                id: string;
                createdAt: string;
                name: string;
                slug: string;
                sku: string;
                category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
                supplierId: string;
                cost: number;
                price: number;
                image: string;
                lowStockAt: number;
                status: "archived" | "active";
                createdBy?: string | undefined;
                maxStock?: number | undefined;
                barcode?: string | undefined;
                pendingPrice?: number | undefined;
            };
            sku: string;
            value: number;
        }[];
        units: number;
        value: number;
        withinPolicy: boolean;
        deliveredDaysAgo: number;
    }[];
}>;
export type NewCustomer = {
    name: string;
    phone?: string;
    area?: string;
    tin?: string;
    prefers?: PaymentMethod;
};
export declare const createCustomer: (input: NewCustomer) => Promise<{
    id: string;
    createdAt: string;
    slug: string;
    name: string;
    kind: "person" | "company";
    contact: {
        phone?: string | undefined;
        email?: string | undefined;
    };
    address: string;
    createdBy?: string | undefined;
    tin?: string | undefined;
    prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
}>;
export declare const listOrders: () => Promise<{
    order: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
    customer: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        kind: "person" | "company";
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        address: string;
        createdBy?: string | undefined;
        tin?: string | undefined;
        prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
    } | undefined;
    total: number;
    vat: number;
    units: number;
    step: number;
    delayed: boolean;
    returns: {
        id: string;
        createdAt: string;
        ref: string;
        orderId: string;
        lines: {
            orderLineId: string;
            qty: number;
            condition?: "like-new" | "opened" | "damaged" | undefined;
            action?: "write-off" | "restock" | undefined;
            refund?: number | undefined;
        }[];
        reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
        status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
        refundAmount: number;
        restock: boolean;
        requestedAt: string;
        createdBy?: string | undefined;
        refundedAt?: string | undefined;
        note?: string | undefined;
        approvedAt?: string | undefined;
        receivedAt?: string | undefined;
        receivedBy?: string | undefined;
        refundType?: "full" | "partial" | "store-credit" | undefined;
        refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        refundTo?: string | undefined;
        refundDelivery?: boolean | undefined;
        rejectReason?: string | undefined;
    }[];
}[]>;
export declare const getOrder: (ref: string) => Promise<{
    items: import("../selectors/ecommerce.ts").OrderItem[];
    stats: {
        orders: number;
        spent: number;
        open: number;
        unpaid: number;
        lastOrder: string | undefined;
        returns: number;
    } | undefined;
    transaction: {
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
    } | undefined;
    cogs: number | undefined;
    seesCost: boolean;
    order: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
    customer: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        kind: "person" | "company";
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        address: string;
        createdBy?: string | undefined;
        tin?: string | undefined;
        prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
    } | undefined;
    total: number;
    vat: number;
    units: number;
    step: number;
    delayed: boolean;
    returns: {
        id: string;
        createdAt: string;
        ref: string;
        orderId: string;
        lines: {
            orderLineId: string;
            qty: number;
            condition?: "like-new" | "opened" | "damaged" | undefined;
            action?: "write-off" | "restock" | undefined;
            refund?: number | undefined;
        }[];
        reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
        status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
        refundAmount: number;
        restock: boolean;
        requestedAt: string;
        createdBy?: string | undefined;
        refundedAt?: string | undefined;
        note?: string | undefined;
        approvedAt?: string | undefined;
        receivedAt?: string | undefined;
        receivedBy?: string | undefined;
        refundType?: "full" | "partial" | "store-credit" | undefined;
        refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        refundTo?: string | undefined;
        refundDelivery?: boolean | undefined;
        rejectReason?: string | undefined;
    }[];
}>;
/** S28: creates an empty draft so the form autosaves to a real ref (/orders/[ref]/edit). */
export declare const createDraftOrder: () => Promise<{
    id: string;
    createdAt: string;
    ref: string;
    customerId: string;
    lines: {
        id: string;
        variantId: string;
        qty: number;
        unitPrice: number;
        discount: number;
    }[];
    deliveryFee: number;
    discount: number;
    status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
    paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
    paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
    channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
    deliveryArea: string;
    placedAt: string;
    createdBy?: string | undefined;
    riderName?: string | undefined;
    paidAt?: string | undefined;
    deliveredAt?: string | undefined;
    transactionId?: string | undefined;
    invoiceId?: string | undefined;
    reserved?: boolean | undefined;
    confirmedAt?: string | undefined;
    packedAt?: string | undefined;
    dispatchedAt?: string | undefined;
    eta?: string | undefined;
    wasEta?: string | undefined;
    delayNote?: string | undefined;
    pickup?: boolean | undefined;
    address?: string | undefined;
    slot?: string | undefined;
    note?: string | undefined;
    riderNote?: string | undefined;
    paymentRef?: string | undefined;
    payerPhone?: string | undefined;
    discountReason?: string | undefined;
    smsConfirm?: boolean | undefined;
}>;
export type DraftPatch = Partial<Pick<Order, "customerId" | "lines" | "deliveryFee" | "discount" | "pickup" | "deliveryArea" | "address" | "slot" | "riderName" | "riderNote" | "reserved" | "smsConfirm" | "discountReason" | "paymentMethod" | "note" | "channel">>;
export declare const saveDraft: (ref: string, patch: DraftPatch) => Promise<{
    savedAt: string;
}>;
export declare const getDraft: (ref: string) => Promise<{
    order: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
    customer: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        kind: "person" | "company";
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        address: string;
        createdBy?: string | undefined;
        tin?: string | undefined;
        prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
    } | undefined;
    stats: {
        orders: number;
        spent: number;
        open: number;
        unpaid: number;
        lastOrder: string | undefined;
        returns: number;
    } | undefined;
    seesCost: boolean;
}>;
/** Catalogue for the order form: active products with free stock per variant. */
export declare const listSellable: () => Promise<{
    items: {
        variant: {
            id: string;
            productId: string;
            sku: string;
            options: Record<string, string>;
            price?: number | undefined;
        };
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        available: number;
    }[];
    customers: {
        customer: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            kind: "person" | "company";
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            address: string;
            createdBy?: string | undefined;
            tin?: string | undefined;
            prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        };
        orders: number;
    }[];
    seesCost: boolean;
}>;
export declare const discardDraft: (ref: string) => Promise<void>;
export type CollectedInput = {
    method: PaymentMethod;
    reference: string;
    phone?: string;
};
/** Issued Finance invoice for an order paid "by invoice"; totals exactly the order total. */
export declare function orderInvoice(db: DB, o: Order, user: User, total?: number): Invoice;
export type PlaceMode = "pay-now" | "cod" | "invoice" | "pending";
/**
 * Places a draft. Pay now (money already collected) and COD / invoice later confirm it; "pending"
 * keeps it waiting for payment. Reserved orders take stock now; unreserved pending ones on confirm.
 * Staff discounts above 10% keep the order pending until the store manager confirms it.
 */
export declare const placeOrder: (ref: string, mode: PlaceMode, payment?: CollectedInput) => Promise<{
    order: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
    total: number;
    discountApproval: boolean;
    invoiceRef: string | undefined;
}>;
/** Moves an order along Pending → Confirmed → Packed → Dispatched → Delivered (or cancels via cancelOrder). */
export declare const setOrderStatus: (id: string, status: Order["status"]) => Promise<{
    before: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
    order: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
    movedStock: boolean;
}>;
/** Puts an order record back (Undo of a status move, rider change or delivery). */
export declare const restoreOrder: (before: Order) => Promise<void>;
/** Records payment for an unpaid order (COD collection, MoMo link paid, bank transfer). Posts to Finance. */
export declare const collectPayment: (id: string, input: CollectedInput & {
    amount: number;
}) => Promise<{
    order: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
    amount: number;
}>;
export declare const assignRider: (id: string, riderName: string, eta?: string) => Promise<{
    before: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
}>;
export declare const reportDelay: (id: string, minutes: number, note: string) => Promise<{
    before: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
    eta: string;
}>;
export declare const setOrderNote: (id: string, note: string) => Promise<void>;
/** Cancels an order that hasn't left: releases reserved stock and refunds what was paid (≤ 200,000). */
export declare const cancelOrder: (id: string, reason: string) => Promise<{
    released: number;
    refunded: number;
}>;
export declare const sendPaymentLink: (id: string, phone: string) => Promise<{
    phone: string;
}>;
export declare const listPurchases: () => Promise<{
    orders: {
        po: {
            id: string;
            createdAt: string;
            ref: string;
            supplierId: string;
            lines: {
                variantId: string;
                qty: number;
                unitCost: number;
                receivedQty: number;
                damagedQty?: number | undefined;
            }[];
            status: "draft" | "pending-approval" | "cancelled" | "received" | "sent" | "partially-received";
            orderedAt: string;
            expectedAt: string;
            createdBy?: string | undefined;
            receivedAt?: string | undefined;
            billId?: string | undefined;
            approvedAt?: string | undefined;
            approvedById?: string | undefined;
            sentAt?: string | undefined;
            cancelledAt?: string | undefined;
            backOrder?: boolean | undefined;
        };
        supplier: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            tin: string;
            paymentTermsDays: number;
            createdBy?: string | undefined;
            leadTimeDays?: number | undefined;
        } | undefined;
        total: number;
        receivedValue: number;
        receivedPct: number;
        items: {
            line: {
                variantId: string;
                qty: number;
                unitCost: number;
                receivedQty: number;
                damagedQty?: number | undefined;
            };
            product: {
                id: string;
                createdAt: string;
                name: string;
                slug: string;
                sku: string;
                category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
                supplierId: string;
                cost: number;
                price: number;
                image: string;
                lowStockAt: number;
                status: "archived" | "active";
                createdBy?: string | undefined;
                maxStock?: number | undefined;
                barcode?: string | undefined;
                pendingPrice?: number | undefined;
            };
            sku: string;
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
        lastReceived: string;
        overdue: boolean;
    }[];
    kpis: {
        open: number;
        openValue: number;
        awaiting: number;
        receivedUnits: number;
        receivedValue: number;
        overdue: number;
        overdueValue: number;
    };
    suppliers: {
        supplier: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            tin: string;
            paymentTermsDays: number;
            createdBy?: string | undefined;
            leadTimeDays?: number | undefined;
        };
        stats: {
            products: number;
            pos: number;
            open: number;
            openValue: number;
            spent: number;
            owed: number;
            lastPo: string | undefined;
        };
    }[];
    bills: {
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
        po: {
            id: string;
            createdAt: string;
            ref: string;
            supplierId: string;
            lines: {
                variantId: string;
                qty: number;
                unitCost: number;
                receivedQty: number;
                damagedQty?: number | undefined;
            }[];
            status: "draft" | "pending-approval" | "cancelled" | "received" | "sent" | "partially-received";
            orderedAt: string;
            expectedAt: string;
            createdBy?: string | undefined;
            receivedAt?: string | undefined;
            billId?: string | undefined;
            approvedAt?: string | undefined;
            approvedById?: string | undefined;
            sentAt?: string | undefined;
            cancelledAt?: string | undefined;
            backOrder?: boolean | undefined;
        } | undefined;
    }[];
    seesCost: boolean;
}>;
export declare const getPurchaseOrder: (ref: string) => Promise<{
    stock: {
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        onHand: number;
        reserved: number;
        available: number;
        incoming: number;
        incomingPo: {
            ref: string;
            due: string;
        };
        state: import("../selectors/ecommerce.ts").StockState;
        value: number;
    }[];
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
    approverName: string | undefined;
    po: {
        id: string;
        createdAt: string;
        ref: string;
        supplierId: string;
        lines: {
            variantId: string;
            qty: number;
            unitCost: number;
            receivedQty: number;
            damagedQty?: number | undefined;
        }[];
        status: "draft" | "pending-approval" | "cancelled" | "received" | "sent" | "partially-received";
        orderedAt: string;
        expectedAt: string;
        createdBy?: string | undefined;
        receivedAt?: string | undefined;
        billId?: string | undefined;
        approvedAt?: string | undefined;
        approvedById?: string | undefined;
        sentAt?: string | undefined;
        cancelledAt?: string | undefined;
        backOrder?: boolean | undefined;
    };
    supplier: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        tin: string;
        paymentTermsDays: number;
        createdBy?: string | undefined;
        leadTimeDays?: number | undefined;
    } | undefined;
    total: number;
    receivedValue: number;
    receivedPct: number;
    items: {
        line: {
            variantId: string;
            qty: number;
            unitCost: number;
            receivedQty: number;
            damagedQty?: number | undefined;
        };
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        sku: string;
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
    lastReceived: string;
    overdue: boolean;
}>;
export type PoInput = {
    supplierId: string;
    lines: {
        variantId: string;
        qty: number;
        unitCost: number;
    }[];
    expectedAt?: string;
    submit?: boolean;
};
/**
 * New purchase order. Submitted POs within the requester's own approval limit go straight to the
 * supplier; larger ones (and anything from shop staff) follow the approval route.
 */
export declare const createPurchaseOrder: (input: PoInput) => Promise<{
    po: {
        id: string;
        createdAt: string;
        ref: string;
        supplierId: string;
        lines: {
            variantId: string;
            qty: number;
            unitCost: number;
            receivedQty: number;
            damagedQty?: number | undefined;
        }[];
        status: "draft" | "pending-approval" | "cancelled" | "received" | "sent" | "partially-received";
        orderedAt: string;
        expectedAt: string;
        createdBy?: string | undefined;
        receivedAt?: string | undefined;
        billId?: string | undefined;
        approvedAt?: string | undefined;
        approvedById?: string | undefined;
        sentAt?: string | undefined;
        cancelledAt?: string | undefined;
        backOrder?: boolean | undefined;
    };
    amount: number;
    route: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
}>;
export declare const submitPurchaseOrder: (id: string) => Promise<{
    sent: boolean;
    route: ("ceo" | "system-admin" | "finance-manager" | "accountant" | "department-manager" | "department-staff" | "door-staff" | "auditor")[];
}>;
export declare const cancelPurchaseOrder: (id: string, reason: string) => Promise<void>;
export type ReceiveInput = {
    lines: {
        variantId: string;
        arrived: number;
        damaged: number;
    }[];
    backOrder: boolean;
    supplierInvoiceNo: string;
    note?: string;
};
/**
 * Receives goods on a sent PO. Good units (arrived − damaged) go into stock; a supplier bill is
 * created for good units only (VAT 18% on net) so damaged ones are never paid for. With back-order
 * on, short units stay expected and the PO is partially received.
 */
export declare const receivePurchaseOrder: (id: string, input: ReceiveInput) => Promise<{
    status: "received" | "partially-received";
    added: number;
    damaged: number;
    short: number;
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
    } | undefined;
    total: number;
}>;
export declare const reportSupplierProblem: (id: string, message: string) => Promise<{
    supplier: string;
}>;
export declare const listSuppliers: () => Promise<{
    supplier: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        tin: string;
        paymentTermsDays: number;
        createdBy?: string | undefined;
        leadTimeDays?: number | undefined;
    };
    stats: {
        products: number;
        pos: number;
        open: number;
        openValue: number;
        spent: number;
        owed: number;
        lastPo: string | undefined;
    };
}[]>;
export declare const getSupplier: (slug: string) => Promise<{
    supplier: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        tin: string;
        paymentTermsDays: number;
        createdBy?: string | undefined;
        leadTimeDays?: number | undefined;
    };
    stats: {
        products: number;
        pos: number;
        open: number;
        openValue: number;
        spent: number;
        owed: number;
        lastPo: string | undefined;
    };
    products: {
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        onHand: number;
        reserved: number;
        available: number;
        incoming: number;
        incomingPo: {
            ref: string;
            due: string;
        };
        state: import("../selectors/ecommerce.ts").StockState;
        value: number;
    }[];
    orders: {
        po: {
            id: string;
            createdAt: string;
            ref: string;
            supplierId: string;
            lines: {
                variantId: string;
                qty: number;
                unitCost: number;
                receivedQty: number;
                damagedQty?: number | undefined;
            }[];
            status: "draft" | "pending-approval" | "cancelled" | "received" | "sent" | "partially-received";
            orderedAt: string;
            expectedAt: string;
            createdBy?: string | undefined;
            receivedAt?: string | undefined;
            billId?: string | undefined;
            approvedAt?: string | undefined;
            approvedById?: string | undefined;
            sentAt?: string | undefined;
            cancelledAt?: string | undefined;
            backOrder?: boolean | undefined;
        };
        supplier: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            tin: string;
            paymentTermsDays: number;
            createdBy?: string | undefined;
            leadTimeDays?: number | undefined;
        } | undefined;
        total: number;
        receivedValue: number;
        receivedPct: number;
        items: {
            line: {
                variantId: string;
                qty: number;
                unitCost: number;
                receivedQty: number;
                damagedQty?: number | undefined;
            };
            product: {
                id: string;
                createdAt: string;
                name: string;
                slug: string;
                sku: string;
                category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
                supplierId: string;
                cost: number;
                price: number;
                image: string;
                lowStockAt: number;
                status: "archived" | "active";
                createdBy?: string | undefined;
                maxStock?: number | undefined;
                barcode?: string | undefined;
                pendingPrice?: number | undefined;
            };
            sku: string;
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
        lastReceived: string;
        overdue: boolean;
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
    seesCost: boolean;
}>;
export declare const listReturns: () => Promise<{
    returns: {
        ret: {
            id: string;
            createdAt: string;
            ref: string;
            orderId: string;
            lines: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            }[];
            reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
            status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
            refundAmount: number;
            restock: boolean;
            requestedAt: string;
            createdBy?: string | undefined;
            refundedAt?: string | undefined;
            note?: string | undefined;
            approvedAt?: string | undefined;
            receivedAt?: string | undefined;
            receivedBy?: string | undefined;
            refundType?: "full" | "partial" | "store-credit" | undefined;
            refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
            refundTo?: string | undefined;
            refundDelivery?: boolean | undefined;
            rejectReason?: string | undefined;
        };
        order: {
            id: string;
            createdAt: string;
            ref: string;
            customerId: string;
            lines: {
                id: string;
                variantId: string;
                qty: number;
                unitPrice: number;
                discount: number;
            }[];
            deliveryFee: number;
            discount: number;
            status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
            paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
            paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
            channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
            deliveryArea: string;
            placedAt: string;
            createdBy?: string | undefined;
            riderName?: string | undefined;
            paidAt?: string | undefined;
            deliveredAt?: string | undefined;
            transactionId?: string | undefined;
            invoiceId?: string | undefined;
            reserved?: boolean | undefined;
            confirmedAt?: string | undefined;
            packedAt?: string | undefined;
            dispatchedAt?: string | undefined;
            eta?: string | undefined;
            wasEta?: string | undefined;
            delayNote?: string | undefined;
            pickup?: boolean | undefined;
            address?: string | undefined;
            slot?: string | undefined;
            note?: string | undefined;
            riderNote?: string | undefined;
            paymentRef?: string | undefined;
            payerPhone?: string | undefined;
            discountReason?: string | undefined;
            smsConfirm?: boolean | undefined;
        };
        customer: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            kind: "person" | "company";
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            address: string;
            createdBy?: string | undefined;
            tin?: string | undefined;
            prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        } | undefined;
        items: {
            rl: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            };
            line: {
                id: string;
                variantId: string;
                qty: number;
                unitPrice: number;
                discount: number;
            };
            product: {
                id: string;
                createdAt: string;
                name: string;
                slug: string;
                sku: string;
                category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
                supplierId: string;
                cost: number;
                price: number;
                image: string;
                lowStockAt: number;
                status: "archived" | "active";
                createdBy?: string | undefined;
                maxStock?: number | undefined;
                barcode?: string | undefined;
                pendingPrice?: number | undefined;
            };
            sku: string;
            value: number;
        }[];
        units: number;
        value: number;
        withinPolicy: boolean;
        deliveredDaysAgo: number;
    }[];
    month: {
        count: number;
        refunded: number;
        refundedCount: number;
        rate: number;
        reasons: ["damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective", number][];
        pending: {
            id: string;
            createdAt: string;
            ref: string;
            orderId: string;
            lines: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            }[];
            reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
            status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
            refundAmount: number;
            restock: boolean;
            requestedAt: string;
            createdBy?: string | undefined;
            refundedAt?: string | undefined;
            note?: string | undefined;
            approvedAt?: string | undefined;
            receivedAt?: string | undefined;
            receivedBy?: string | undefined;
            refundType?: "full" | "partial" | "store-credit" | undefined;
            refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
            refundTo?: string | undefined;
            refundDelivery?: boolean | undefined;
            rejectReason?: string | undefined;
        }[];
    };
}>;
export declare const getReturn: (ref: string) => Promise<{
    stock: {
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        onHand: number;
        reserved: number;
        available: number;
        incoming: number;
        incomingPo: {
            ref: string;
            due: string;
        };
        state: import("../selectors/ecommerce.ts").StockState;
        value: number;
    }[];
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
    canComplete: boolean;
    seesCost: boolean;
    ret: {
        id: string;
        createdAt: string;
        ref: string;
        orderId: string;
        lines: {
            orderLineId: string;
            qty: number;
            condition?: "like-new" | "opened" | "damaged" | undefined;
            action?: "write-off" | "restock" | undefined;
            refund?: number | undefined;
        }[];
        reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
        status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
        refundAmount: number;
        restock: boolean;
        requestedAt: string;
        createdBy?: string | undefined;
        refundedAt?: string | undefined;
        note?: string | undefined;
        approvedAt?: string | undefined;
        receivedAt?: string | undefined;
        receivedBy?: string | undefined;
        refundType?: "full" | "partial" | "store-credit" | undefined;
        refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        refundTo?: string | undefined;
        refundDelivery?: boolean | undefined;
        rejectReason?: string | undefined;
    };
    order: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
    customer: {
        id: string;
        createdAt: string;
        slug: string;
        name: string;
        kind: "person" | "company";
        contact: {
            phone?: string | undefined;
            email?: string | undefined;
        };
        address: string;
        createdBy?: string | undefined;
        tin?: string | undefined;
        prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
    } | undefined;
    items: {
        rl: {
            orderLineId: string;
            qty: number;
            condition?: "like-new" | "opened" | "damaged" | undefined;
            action?: "write-off" | "restock" | undefined;
            refund?: number | undefined;
        };
        line: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        };
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        sku: string;
        value: number;
    }[];
    units: number;
    value: number;
    withinPolicy: boolean;
    deliveredDaysAgo: number;
}>;
/** Returnable lines of a delivered order (minus what earlier returns took). */
export declare const getReturnable: (orderRef: string) => Promise<{
    order: {
        id: string;
        createdAt: string;
        ref: string;
        customerId: string;
        lines: {
            id: string;
            variantId: string;
            qty: number;
            unitPrice: number;
            discount: number;
        }[];
        deliveryFee: number;
        discount: number;
        status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
        paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
        paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
        channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
        deliveryArea: string;
        placedAt: string;
        createdBy?: string | undefined;
        riderName?: string | undefined;
        paidAt?: string | undefined;
        deliveredAt?: string | undefined;
        transactionId?: string | undefined;
        invoiceId?: string | undefined;
        reserved?: boolean | undefined;
        confirmedAt?: string | undefined;
        packedAt?: string | undefined;
        dispatchedAt?: string | undefined;
        eta?: string | undefined;
        wasEta?: string | undefined;
        delayNote?: string | undefined;
        pickup?: boolean | undefined;
        address?: string | undefined;
        slot?: string | undefined;
        note?: string | undefined;
        riderNote?: string | undefined;
        paymentRef?: string | undefined;
        payerPhone?: string | undefined;
        discountReason?: string | undefined;
        smsConfirm?: boolean | undefined;
    };
    items: {
        left: number;
        line: Order["lines"][number];
        product: Product;
        variantLabel: string;
        sku: string;
    }[];
}>;
export declare const createReturn: (orderId: string, lines: {
    orderLineId: string;
    qty: number;
}[], reason: Return["reason"], note?: string) => Promise<{
    id: string;
    createdAt: string;
    ref: string;
    orderId: string;
    lines: {
        orderLineId: string;
        qty: number;
        condition?: "like-new" | "opened" | "damaged" | undefined;
        action?: "write-off" | "restock" | undefined;
        refund?: number | undefined;
    }[];
    reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
    status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
    refundAmount: number;
    restock: boolean;
    requestedAt: string;
    createdBy?: string | undefined;
    refundedAt?: string | undefined;
    note?: string | undefined;
    approvedAt?: string | undefined;
    receivedAt?: string | undefined;
    receivedBy?: string | undefined;
    refundType?: "full" | "partial" | "store-credit" | undefined;
    refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
    refundTo?: string | undefined;
    refundDelivery?: boolean | undefined;
    rejectReason?: string | undefined;
}>;
export declare const approveReturn: (id: string) => Promise<void>;
export declare const receiveReturn: (id: string, receivedBy: string) => Promise<void>;
export type InspectInput = {
    lines: {
        orderLineId: string;
        condition: "like-new" | "opened" | "damaged";
        action: "restock" | "write-off";
        refund: number;
    }[];
    refundType: "full" | "partial" | "store-credit";
    amount: number;
    method?: PaymentMethod;
    to?: string;
    refundDelivery: boolean;
    reason?: string;
};
/**
 * Inspect & refund: per-line condition and restock / write-off, refund amount and method. Refunds
 * above 200,000 RWF go to approval and nothing moves until approved. MoMo payouts to numbers
 * ending in 0 fail (demo: unregistered recipient).
 */
export declare const completeReturn: (id: string, input: InspectInput) => Promise<{
    pending: true;
    amount: number;
    restocked?: undefined;
    writtenOff?: undefined;
} | {
    pending: false;
    amount: number;
    restocked: number;
    writtenOff: number;
}>;
export declare const rejectReturn: (id: string, reason: string) => Promise<void>;
/**
 * Runs inside operationsApi.decideApproval once the last step is decided: applies approved
 * write-offs (stock moves now), big refunds (stock + money), staff price changes and PO approvals.
 */
export declare function applyEcommerceApproval(a: Approval, outcome: "approved" | "rejected" | "changes-requested"): void;
export type ListQuery = {
    q?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
    status?: string;
    /** Comma-separated, like the URL. */
    payment?: string;
    area?: string;
    rider?: string;
    stock?: string;
    supplier?: string;
    category?: string;
    board?: "true";
};
export declare const pageOrders: (p: ListQuery) => Promise<{
    counts: Record<string, number>;
    areas: string[];
    summary: {
        all: number;
        pending: number;
        dispatched: number;
        delayed: number;
    };
    items: {
        order: {
            id: string;
            createdAt: string;
            ref: string;
            customerId: string;
            lines: {
                id: string;
                variantId: string;
                qty: number;
                unitPrice: number;
                discount: number;
            }[];
            deliveryFee: number;
            discount: number;
            status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
            paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
            paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
            channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
            deliveryArea: string;
            placedAt: string;
            createdBy?: string | undefined;
            riderName?: string | undefined;
            paidAt?: string | undefined;
            deliveredAt?: string | undefined;
            transactionId?: string | undefined;
            invoiceId?: string | undefined;
            reserved?: boolean | undefined;
            confirmedAt?: string | undefined;
            packedAt?: string | undefined;
            dispatchedAt?: string | undefined;
            eta?: string | undefined;
            wasEta?: string | undefined;
            delayNote?: string | undefined;
            pickup?: boolean | undefined;
            address?: string | undefined;
            slot?: string | undefined;
            note?: string | undefined;
            riderNote?: string | undefined;
            paymentRef?: string | undefined;
            payerPhone?: string | undefined;
            discountReason?: string | undefined;
            smsConfirm?: boolean | undefined;
        };
        customer: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            kind: "person" | "company";
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            address: string;
            createdBy?: string | undefined;
            tin?: string | undefined;
            prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        } | undefined;
        total: number;
        vat: number;
        units: number;
        step: number;
        delayed: boolean;
        returns: {
            id: string;
            createdAt: string;
            ref: string;
            orderId: string;
            lines: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            }[];
            reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
            status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
            refundAmount: number;
            restock: boolean;
            requestedAt: string;
            createdBy?: string | undefined;
            refundedAt?: string | undefined;
            note?: string | undefined;
            approvedAt?: string | undefined;
            receivedAt?: string | undefined;
            receivedBy?: string | undefined;
            refundType?: "full" | "partial" | "store-credit" | undefined;
            refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
            refundTo?: string | undefined;
            refundDelivery?: boolean | undefined;
            rejectReason?: string | undefined;
        }[];
    }[];
    nextCursor: string | null;
    total: number;
}>;
export declare const pageSuppliers: (p: ListQuery) => Promise<{
    items: {
        supplier: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            tin: string;
            paymentTermsDays: number;
            createdBy?: string | undefined;
            leadTimeDays?: number | undefined;
        };
        stats: {
            products: number;
            pos: number;
            open: number;
            openValue: number;
            spent: number;
            owed: number;
            lastPo: string | undefined;
        };
    }[];
    nextCursor: string | null;
    total: number;
}>;
export declare const pageCustomers: (p: ListQuery) => Promise<{
    summary: {
        all: number;
        returning: number;
        spent: number;
    };
    items: {
        customer: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            kind: "person" | "company";
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            address: string;
            createdBy?: string | undefined;
            tin?: string | undefined;
            prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        };
        stats: {
            orders: number;
            spent: number;
            open: number;
            unpaid: number;
            lastOrder: string | undefined;
            returns: number;
        };
    }[];
    nextCursor: string | null;
    total: number;
}>;
export declare const pageProducts: (p: ListQuery) => Promise<{
    counts: Record<string, number>;
    summary: {
        active: number;
        low: number;
        out: number;
        categories: number;
    };
    seesCost: boolean;
    items: {
        sold: number;
        supplier: string;
        cost: number | undefined;
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        onHand: number;
        reserved: number;
        available: number;
        incoming: number;
        incomingPo: {
            ref: string;
            due: string;
        };
        state: import("../selectors/ecommerce.ts").StockState;
        value: number;
    }[];
    nextCursor: string | null;
    total: number;
}>;
export declare const pageReturns: (p: ListQuery) => Promise<{
    counts: Record<string, number>;
    waiting: number;
    month: {
        count: number;
        refunded: number;
        refundedCount: number;
        rate: number;
        reasons: ["damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective", number][];
        pending: {
            id: string;
            createdAt: string;
            ref: string;
            orderId: string;
            lines: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            }[];
            reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
            status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
            refundAmount: number;
            restock: boolean;
            requestedAt: string;
            createdBy?: string | undefined;
            refundedAt?: string | undefined;
            note?: string | undefined;
            approvedAt?: string | undefined;
            receivedAt?: string | undefined;
            receivedBy?: string | undefined;
            refundType?: "full" | "partial" | "store-credit" | undefined;
            refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
            refundTo?: string | undefined;
            refundDelivery?: boolean | undefined;
            rejectReason?: string | undefined;
        }[];
    };
    items: {
        ret: {
            id: string;
            createdAt: string;
            ref: string;
            orderId: string;
            lines: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            }[];
            reason: "damaged" | "wrong-item" | "changed-mind" | "late-delivery" | "defective";
            status: "approved" | "rejected" | "received" | "refunded" | "requested" | "awaiting-approval";
            refundAmount: number;
            restock: boolean;
            requestedAt: string;
            createdBy?: string | undefined;
            refundedAt?: string | undefined;
            note?: string | undefined;
            approvedAt?: string | undefined;
            receivedAt?: string | undefined;
            receivedBy?: string | undefined;
            refundType?: "full" | "partial" | "store-credit" | undefined;
            refundMethod?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
            refundTo?: string | undefined;
            refundDelivery?: boolean | undefined;
            rejectReason?: string | undefined;
        };
        order: {
            id: string;
            createdAt: string;
            ref: string;
            customerId: string;
            lines: {
                id: string;
                variantId: string;
                qty: number;
                unitPrice: number;
                discount: number;
            }[];
            deliveryFee: number;
            discount: number;
            status: "draft" | "cancelled" | "returned" | "pending" | "confirmed" | "processing" | "dispatched" | "delivered";
            paymentStatus: "paid" | "refunded" | "unpaid" | "partially-refunded";
            paymentMethod: "momo" | "airtel" | "bank" | "card" | "cash" | "cod" | "invoice";
            channel: "phone" | "web" | "whatsapp" | "instagram" | "walk-in";
            deliveryArea: string;
            placedAt: string;
            createdBy?: string | undefined;
            riderName?: string | undefined;
            paidAt?: string | undefined;
            deliveredAt?: string | undefined;
            transactionId?: string | undefined;
            invoiceId?: string | undefined;
            reserved?: boolean | undefined;
            confirmedAt?: string | undefined;
            packedAt?: string | undefined;
            dispatchedAt?: string | undefined;
            eta?: string | undefined;
            wasEta?: string | undefined;
            delayNote?: string | undefined;
            pickup?: boolean | undefined;
            address?: string | undefined;
            slot?: string | undefined;
            note?: string | undefined;
            riderNote?: string | undefined;
            paymentRef?: string | undefined;
            payerPhone?: string | undefined;
            discountReason?: string | undefined;
            smsConfirm?: boolean | undefined;
        };
        customer: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            kind: "person" | "company";
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            address: string;
            createdBy?: string | undefined;
            tin?: string | undefined;
            prefers?: "momo" | "airtel" | "bank" | "card" | "cash" | undefined;
        } | undefined;
        items: {
            rl: {
                orderLineId: string;
                qty: number;
                condition?: "like-new" | "opened" | "damaged" | undefined;
                action?: "write-off" | "restock" | undefined;
                refund?: number | undefined;
            };
            line: {
                id: string;
                variantId: string;
                qty: number;
                unitPrice: number;
                discount: number;
            };
            product: {
                id: string;
                createdAt: string;
                name: string;
                slug: string;
                sku: string;
                category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
                supplierId: string;
                cost: number;
                price: number;
                image: string;
                lowStockAt: number;
                status: "archived" | "active";
                createdBy?: string | undefined;
                maxStock?: number | undefined;
                barcode?: string | undefined;
                pendingPrice?: number | undefined;
            };
            sku: string;
            value: number;
        }[];
        units: number;
        value: number;
        withinPolicy: boolean;
        deliveredDaysAgo: number;
    }[];
    nextCursor: string | null;
    total: number;
}>;
export declare const pagePurchases: (p: ListQuery) => Promise<{
    counts: Record<string, number>;
    kpis: {
        open: number;
        openValue: number;
        awaiting: number;
        receivedUnits: number;
        receivedValue: number;
        overdue: number;
        overdueValue: number;
    };
    suppliers: {
        supplier: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            tin: string;
            paymentTermsDays: number;
            createdBy?: string | undefined;
            leadTimeDays?: number | undefined;
        };
    }[];
    bills: {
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
        po: {
            id: string;
            createdAt: string;
            ref: string;
            supplierId: string;
            lines: {
                variantId: string;
                qty: number;
                unitCost: number;
                receivedQty: number;
                damagedQty?: number | undefined;
            }[];
            status: "draft" | "pending-approval" | "cancelled" | "received" | "sent" | "partially-received";
            orderedAt: string;
            expectedAt: string;
            createdBy?: string | undefined;
            receivedAt?: string | undefined;
            billId?: string | undefined;
            approvedAt?: string | undefined;
            approvedById?: string | undefined;
            sentAt?: string | undefined;
            cancelledAt?: string | undefined;
            backOrder?: boolean | undefined;
        } | undefined;
    }[];
    seesCost: boolean;
    items: {
        po: {
            id: string;
            createdAt: string;
            ref: string;
            supplierId: string;
            lines: {
                variantId: string;
                qty: number;
                unitCost: number;
                receivedQty: number;
                damagedQty?: number | undefined;
            }[];
            status: "draft" | "pending-approval" | "cancelled" | "received" | "sent" | "partially-received";
            orderedAt: string;
            expectedAt: string;
            createdBy?: string | undefined;
            receivedAt?: string | undefined;
            billId?: string | undefined;
            approvedAt?: string | undefined;
            approvedById?: string | undefined;
            sentAt?: string | undefined;
            cancelledAt?: string | undefined;
            backOrder?: boolean | undefined;
        };
        supplier: {
            id: string;
            createdAt: string;
            slug: string;
            name: string;
            contact: {
                phone?: string | undefined;
                email?: string | undefined;
            };
            tin: string;
            paymentTermsDays: number;
            createdBy?: string | undefined;
            leadTimeDays?: number | undefined;
        } | undefined;
        total: number;
        receivedValue: number;
        receivedPct: number;
        items: {
            line: {
                variantId: string;
                qty: number;
                unitCost: number;
                receivedQty: number;
                damagedQty?: number | undefined;
            };
            product: {
                id: string;
                createdAt: string;
                name: string;
                slug: string;
                sku: string;
                category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
                supplierId: string;
                cost: number;
                price: number;
                image: string;
                lowStockAt: number;
                status: "archived" | "active";
                createdBy?: string | undefined;
                maxStock?: number | undefined;
                barcode?: string | undefined;
                pendingPrice?: number | undefined;
            };
            sku: string;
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
        lastReceived: string;
        overdue: boolean;
    }[];
    nextCursor: string | null;
    total: number;
}>;
export declare const pageInventory: (p: {
    tab?: string;
    q?: string;
    category?: string;
    supplier?: string;
    sort?: string;
    cursor?: string;
    limit?: number;
}) => Promise<{
    counts: {
        [k: string]: number;
    };
    active: number;
    kpis: {
        value: number;
        low: number;
        out: number;
        overstock: number;
        writeOffs: number;
        reorderValue: number;
    };
    recent: {
        label: string;
        ref?: string;
        href?: string;
        movement: {
            id: string;
            variantId: string;
            qty: number;
            reason: "sale" | "opening" | "receive" | "adjust" | "return" | "write-off" | "cancel";
            at: string;
            source?: {
                type: "purchase-order" | "order" | "return" | "adjustment";
                id: string;
            } | undefined;
            byId?: string | undefined;
            note?: string | undefined;
        };
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        by: string | undefined;
    }[];
    pending: {
        id: string;
        createdAt: string;
        ref: string;
        variantId: string;
        mode: "set" | "remove" | "add";
        delta: number;
        reason: "other" | "expired" | "count" | "damaged" | "lost" | "returned-to-supplier" | "found" | "customer-return";
        cost: number;
        status: "pending-approval" | "rejected" | "posted" | "reversed";
        createdBy?: string | undefined;
        note?: string | undefined;
        hasPhoto?: boolean | undefined;
    }[];
    seesCost: boolean;
    items: {
        last: {
            id: string;
            variantId: string;
            qty: number;
            reason: "sale" | "opening" | "receive" | "adjust" | "return" | "write-off" | "cancel";
            at: string;
            source?: {
                type: "purchase-order" | "order" | "return" | "adjustment";
                id: string;
            } | undefined;
            byId?: string | undefined;
            note?: string | undefined;
        } | undefined;
        supplier: string;
        variantId: string;
        product: {
            id: string;
            createdAt: string;
            name: string;
            slug: string;
            sku: string;
            category: "electronics" | "home-kitchen" | "beauty" | "fashion" | "groceries";
            supplierId: string;
            cost: number;
            price: number;
            image: string;
            lowStockAt: number;
            status: "archived" | "active";
            createdBy?: string | undefined;
            maxStock?: number | undefined;
            barcode?: string | undefined;
            pendingPrice?: number | undefined;
        };
        onHand: number;
        reserved: number;
        available: number;
        incoming: number;
        incomingPo: {
            ref: string;
            due: string;
        };
        state: import("../selectors/ecommerce.ts").StockState;
        value: number;
    }[];
    nextCursor: string | null;
    total: number;
}>;
