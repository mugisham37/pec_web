import type {
Order,
Product,
PurchaseOrder,
Return,
StockMovement
} from "../../domain/index.ts";
import {
netFromGross,
orderTotal,
orderVat,
roundHalfUp,
vatOnNet,
} from "../../domain/rules.ts";
import { daysBetween,today } from "../clock.ts";
import type { DB } from "../schema.ts";

/** Orders that hold stock but haven't left the shop. */
export const RESERVING: Order["status"][] = [
  "pending",
  "confirmed",
  "processing",
];
/** Return window in days after delivery (policy). */
export const RETURN_WINDOW_DAYS = 7;
/** Discounts above this share of the line need a reason and manager approval. */
export const DISCOUNT_LIMIT = 0.1;

/** Stock movements summed per variant: what is free to sell (reserved orders already took theirs). */
export function stockByVariant(
  db: Pick<DB, "stockMovements">,
  asOf?: string,
): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of db.stockMovements)
    if (!asOf || s.at.slice(0, 10) <= asOf)
      m.set(s.variantId, (m.get(s.variantId) ?? 0) + s.qty);
  return m;
}

/** Units held for open orders that haven't been dispatched. */
export function reservedByVariant(
  db: Partial<Pick<DB, "orders">>,
): Map<string, number> {
  const m = new Map<string, number>();
  for (const o of db.orders ?? [])
    if (RESERVING.includes(o.status) && o.reserved !== false)
      for (const l of o.lines)
        m.set(l.variantId, (m.get(l.variantId) ?? 0) + l.qty);
  return m;
}

export type Incoming = { qty: number; po?: { ref: string; due: string } };
/** Units still expected from sent / partly received purchase orders (earliest PO first). */
export function incomingByVariant(
  db: Partial<Pick<DB, "purchaseOrders">>,
): Map<string, Incoming> {
  const m = new Map<string, Incoming>();
  const open = (db.purchaseOrders ?? [])
    .filter(
      (p) =>
        p.status === "sent" ||
        (p.status === "partially-received" && p.backOrder !== false),
    )
    .sort((a, b) => a.expectedAt.localeCompare(b.expectedAt));
  for (const p of open)
    for (const l of p.lines) {
      const left = l.qty - l.receivedQty - (l.damagedQty ?? 0);
      if (left <= 0) continue;
      const cur = m.get(l.variantId) ?? { qty: 0 };
      m.set(l.variantId, {
        qty: cur.qty + left,
        po: cur.po ?? { ref: p.ref, due: p.expectedAt },
      });
    }
  return m;
}

export type StockState = "in-stock" | "low" | "out";
export const stockState = (available: number, reorderAt: number): StockState =>
  available <= 0 ? "out" : available <= reorderAt ? "low" : "in-stock";

/**
 * Stock position per product: on hand (physical) = available + reserved; available is what can be
 * sold; state compares available with the reorder point. Value is on hand at cost.
 */
export function productStock(
  db: Pick<DB, "products" | "variants" | "stockMovements"> &
    Partial<Pick<DB, "orders" | "purchaseOrders">>,
) {
  const free = stockByVariant(db);
  const held = reservedByVariant(db);
  const coming = incomingByVariant(db);
  const variantsOf = new Map<string, string[]>();
  for (const v of db.variants)
    variantsOf.set(v.productId, [...(variantsOf.get(v.productId) ?? []), v.id]);
  return db.products.map((p) => {
    const ids = variantsOf.get(p.id) ?? [];
    const available = ids.reduce((s, id) => s + (free.get(id) ?? 0), 0);
    const reserved = ids.reduce((s, id) => s + (held.get(id) ?? 0), 0);
    const inc = ids
      .map((id) => coming.get(id))
      .filter((x): x is Incoming => !!x);
    const incoming = inc.reduce((s, x) => s + x.qty, 0);
    const po = inc
      .map((x) => x.po)
      .filter((x) => !!x)
      .sort((a, b) => a!.due.localeCompare(b!.due))[0];
    const onHand = available + reserved;
    return {
      product: p,
      onHand,
      reserved,
      available,
      incoming,
      incomingPo: po,
      state: stockState(available, p.lowStockAt),
      value: onHand * p.cost,
    };
  });
}
export type ProductStock = ReturnType<typeof productStock>[number];

/** Suggested reorder: fill up to max stock, never less than the reorder point. */
export function reorderQty(
  s: Pick<ProductStock, "available" | "incoming"> & {
    product: Pick<Product, "lowStockAt" | "maxStock">;
  },
): number {
  const max = s.product.maxStock ?? s.product.lowStockAt * 4;
  return Math.max(
    s.product.lowStockAt,
    max - Math.max(0, s.available) - s.incoming,
  );
}

/** Margin on the price net of VAT (shelf prices include 18% VAT, costs don't). */
export function marginOf(p: Pick<Product, "price" | "cost">, price = p.price) {
  const net = netFromGross(price).net;
  const margin = net - p.cost;
  return { net, margin, pct: net ? margin / net : 0 };
}

// ── Orders ────────────────────────────────────────────────────────────────

export const lineTotal = (l: {
  unitPrice: number;
  qty: number;
  discount: number;
}) => l.unitPrice * l.qty - l.discount;
export const orderUnits = (o: Pick<Order, "lines">) =>
  o.lines.reduce((s, l) => s + l.qty, 0);

/** Totals for an order or a draft: subtotal before discounts, discounts, delivery, VAT inside, total. */
export function orderSummary(
  o: Pick<Order, "lines" | "discount" | "deliveryFee">,
) {
  const subtotal = o.lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  const discounts = o.lines.reduce((s, l) => s + l.discount, 0) + o.discount;
  return {
    subtotal,
    discounts,
    delivery: o.deliveryFee,
    vat: orderVat(o),
    total: orderTotal(o),
    units: orderUnits(o),
    lines: o.lines.length,
  };
}

/** Cost of the goods on an order at current unit cost. */
export function orderCogs(
  db: Pick<DB, "variants" | "products">,
  o: Pick<Order, "lines">,
): number {
  return o.lines.reduce((s, l) => {
    const v = db.variants.find((x) => x.id === l.variantId);
    const p = v && db.products.find((x) => x.id === v.productId);
    return s + (p?.cost ?? 0) * l.qty;
  }, 0);
}

/** Lifecycle step shown by OrderProgressDots / Tracker: 0 placed · 1 confirmed · 2 packed · 3 dispatched · 4 delivered. */
export function orderStep(o: Pick<Order, "status">): number {
  return (
    {
      draft: 0,
      pending: 0,
      confirmed: 1,
      processing: 2,
      dispatched: 3,
      delivered: 4,
      returned: 4,
      cancelled: 0,
    } as const
  )[o.status];
}
export const ORDER_STEPS = [
  "Confirmed",
  "Packed",
  "Dispatched",
  "Delivered",
] as const;
export const isDelayed = (o: Pick<Order, "status" | "delayNote" | "wasEta">) =>
  o.status === "dispatched" && Boolean(o.delayNote || o.wasEta);
/** Minutes between the promised and the new ETA ("14:30" → "15:15" = 45). */
export function delayMinutes(o: Pick<Order, "eta" | "wasEta">): number {
  if (!o.eta || !o.wasEta) return 0;
  const m = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
  return Math.max(0, m(o.eta) - m(o.wasEta));
}

/** Why an order can't move to a status, or undefined when it can. */
export function moveBlocker(
  o: Pick<
    Order,
    "status" | "paymentStatus" | "paymentMethod" | "riderName" | "pickup"
  >,
  to: Order["status"],
): string | undefined {
  const order: Order["status"][] = [
    "pending",
    "confirmed",
    "processing",
    "dispatched",
    "delivered",
  ];
  if (o.status === to) return undefined;
  if (
    o.status === "cancelled" ||
    o.status === "returned" ||
    o.status === "delivered"
  )
    return `This order is already ${o.status}.`;
  if (to === "cancelled")
    return o.status === "dispatched"
      ? "It's already with the rider. Wait for it to come back or deliver it."
      : undefined;
  const from = order.indexOf(o.status);
  const target = order.indexOf(to);
  if (target < from) return "Orders can't move back a step.";
  if (
    to === "delivered" &&
    o.paymentStatus !== "paid" &&
    o.paymentMethod !== "invoice"
  )
    return `Can't move to Delivered: payment not collected${o.paymentMethod === "cod" ? " (COD)" : ""}.`;
  if (to === "dispatched" && !o.riderName && !o.pickup)
    return "Assign a rider before dispatching.";
  if (
    o.status === "pending" &&
    target > 1 &&
    o.paymentStatus !== "paid" &&
    o.paymentMethod !== "cod" &&
    o.paymentMethod !== "invoice"
  )
    return "Confirm the payment first.";
  return undefined;
}

export type OrderItem = {
  line: Order["lines"][number];
  product: Product;
  variantLabel: string;
  sku: string;
};
export function orderItems(
  db: Pick<DB, "variants" | "products">,
  o: Pick<Order, "lines">,
): OrderItem[] {
  return o.lines.map((line) => {
    const v = db.variants.find((x) => x.id === line.variantId)!;
    const product = db.products.find((p) => p.id === v.productId)!;
    return {
      line,
      product,
      sku: v.sku,
      variantLabel: Object.values(v.options).join(" · "),
    };
  });
}

export function shopOrderView(
  db: Pick<DB, "customers" | "variants" | "products" | "returns">,
  o: Order,
) {
  const customer = db.customers.find((c) => c.id === o.customerId);
  return {
    order: o,
    customer,
    total: orderTotal(o),
    vat: orderVat(o),
    units: orderUnits(o),
    step: orderStep(o),
    delayed: isDelayed(o),
    returns: db.returns.filter((r) => r.orderId === o.id),
  };
}
export type ShopOrderView = ReturnType<typeof shopOrderView>;

/** Paid sales in [from, to]: revenue (VAT-inclusive), order count and average order value. */
export function salesKpis(db: Pick<DB, "orders">, from: string, to: string) {
  const paid = db.orders.filter(
    (o) =>
      o.paidAt && o.paidAt.slice(0, 10) >= from && o.paidAt.slice(0, 10) <= to,
  );
  const revenue = paid.reduce((s, o) => s + orderTotal(o), 0);
  return {
    revenue,
    orders: paid.length,
    average: paid.length ? Math.round(revenue / paid.length) : 0,
  };
}
const ADJ_REASON: Record<string, string> = {
  damaged: "damaged",
  lost: "lost / missing",
  expired: "expired",
  "returned-to-supplier": "returned to supplier",
  found: "found in count",
  "customer-return": "customer return",
  count: "stock count",
  other: "other",
};
export function movementLabel(
  db: Pick<DB, "orders" | "purchaseOrders" | "returns" | "stockAdjustments">,
  m: StockMovement,
): { label: string; ref?: string; href?: string } {
  const src = m.source;
  if (src?.type === "order") {
    const o = db.orders.find((x) => x.id === src.id);
    return {
      label: m.reason === "cancel" ? "Released – cancelled" : "Sold",
      ref: o?.ref,
      href: o && `/ecommerce/orders?order=${o.ref}`,
    };
  }
  if (src?.type === "purchase-order") {
    const p = db.purchaseOrders.find((x) => x.id === src.id);
    return {
      label: "Received",
      ref: p?.ref,
      href: p && `/ecommerce/purchases/${p.ref}`,
    };
  }
  if (src?.type === "return") {
    const r = db.returns.find((x) => x.id === src.id);
    return {
      label: "Restocked – return",
      ref: r?.ref,
      href: r && `/ecommerce/returns/${r.ref}`,
    };
  }
  if (src?.type === "adjustment") {
    const a = db.stockAdjustments.find((x) => x.id === src.id);
    return {
      label: `Adjustment${a ? ` – ${ADJ_REASON[a.reason]}` : m.note ? ` – ${m.note}` : ""}`,
      ref: a?.ref,
    };
  }
  return { label: m.reason === "opening" ? "Opening count" : m.reason };
}

// ── Purchases ─────────────────────────────────────────────────────────────

export const poTotal = (p: Pick<PurchaseOrder, "lines">) =>
  p.lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
/** Supplier bill for what arrived in good condition: net, VAT 18% on net, total. */
export function receiptBill(lines: { good: number; unitCost: number }[]) {
  const net = lines.reduce((s, l) => s + l.good * l.unitCost, 0);
  const vat = vatOnNet(net);
  return { net, vat, total: net + vat };
}
export function poView(
  db: Pick<
    DB,
    "suppliers" | "variants" | "products" | "bills" | "stockMovements"
  >,
  p: PurchaseOrder,
) {
  const ordered = p.lines.reduce((s, l) => s + l.qty, 0);
  const received = p.lines.reduce((s, l) => s + l.receivedQty, 0);
  const last = db.stockMovements
    .filter((m) => m.source?.type === "purchase-order" && m.source.id === p.id)
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  const open = p.status === "sent" || p.status === "partially-received";
  return {
    po: p,
    supplier: db.suppliers.find((s) => s.id === p.supplierId),
    total: poTotal(p),
    receivedValue: p.lines.reduce((s, l) => s + l.receivedQty * l.unitCost, 0),
    receivedPct: ordered ? received / ordered : 0,
    items: p.lines.map((l) => {
      const v = db.variants.find((x) => x.id === l.variantId)!;
      return {
        line: l,
        product: db.products.find((x) => x.id === v.productId)!,
        sku: v.sku,
      };
    }),
    bills: db.bills.filter(
      (b) => b.source?.type === "purchase-order" && b.source.id === p.id,
    ),
    lastReceived: last?.at,
    overdue: open && p.expectedAt < today(),
  };
}
export type PoView = ReturnType<typeof poView>;
export function returnView(
  db: Pick<DB, "orders" | "customers" | "variants" | "products">,
  r: Return,
) {
  const order = db.orders.find((o) => o.id === r.orderId)!;
  const customer = db.customers.find((c) => c.id === order?.customerId);
  const items = r.lines.map((l) => {
    const line = order.lines.find((x) => x.id === l.orderLineId)!;
    const v = db.variants.find((x) => x.id === line.variantId)!;
    const product = db.products.find((p) => p.id === v.productId)!;
    return {
      rl: l,
      line,
      product,
      sku: v.sku,
      value: roundHalfUp((lineTotal(line) * l.qty) / line.qty),
    };
  });
  const deliveredDaysAgo = order?.deliveredAt
    ? daysBetween(order.deliveredAt.slice(0, 10), r.requestedAt.slice(0, 10))
    : 0;
  return {
    ret: r,
    order,
    customer,
    items,
    units: r.lines.reduce((s, l) => s + l.qty, 0),
    value: items.reduce((s, i) => s + i.value, 0),
    withinPolicy: deliveredDaysAgo <= RETURN_WINDOW_DAYS,
    deliveredDaysAgo,
  };
}
export type ReturnView = ReturnType<typeof returnView>;

/** Delivery zones and same-day fees (S28). */
export const DELIVERY_ZONES = [
  { zone: "A", fee: 2_000, areas: ["Kimihurura", "Kacyiru", "Nyarutarama", "Remera"] },
  { zone: "B", fee: 3_000, areas: ["Kicukiro", "Gisozi", "Kibagabaga", "Gikondo", "Nyarugenge"] },
  { zone: "C", fee: 4_000, areas: ["Kanombe", "Rebero", "Nyamirambo"] },
] as const;
export const zoneOf = (area: string) =>
  DELIVERY_ZONES.find((z) => (z.areas as readonly string[]).includes(area));
