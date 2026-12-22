import type {
  Customer,
  Order,
  Product,
  PurchaseOrder,
  Return,
  StockMovement,
} from "../../domain/index.ts";
import {
  netFromGross,
  orderTotal,
  orderVat,
  roundHalfUp,
  vatOnNet,
} from "../../domain/rules.ts";
import { addDays, daysBetween, today } from "../clock.ts";
import type { DB } from "../schema.ts";

/** Orders that hold stock but haven't left the shop. */
export const RESERVING: Order["status"][] = [
  "pending",
  "confirmed",
  "processing",
];
/** Orders still being worked (the live pipeline). */
export const LIVE: Order["status"][] = [
  "pending",
  "confirmed",
  "processing",
  "dispatched",
];
/** Return window in days after delivery (policy). */
export const RETURN_WINDOW_DAYS = 7;
/** Discounts above this share of the line need a reason and manager approval. */
export const DISCOUNT_LIMIT = 0.1;

const counts = (o: Order) => o.status !== "draft" && o.status !== "cancelled";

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
export const marginTone = (pct: number) =>
  (pct < 0.2 ? "warning" : "success") as "warning" | "success";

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

const inRange = (iso: string | undefined, from: string, to: string) =>
  !!iso && iso.slice(0, 10) >= from && iso.slice(0, 10) <= to;

/** Live pipeline (now) and the period's outcome (delivered / cancelled or returned in range). */
export function orderPipeline(
  db: Pick<DB, "orders">,
  from = `${today().slice(0, 7)}-01`,
  to = today(),
) {
  const stage = (s: Order["status"]) => {
    const os = db.orders.filter((o) => o.status === s);
    return {
      status: s,
      count: os.length,
      value: os.reduce((a, o) => a + orderTotal(o), 0),
      unpaid: os.filter(
        (o) =>
          o.paymentStatus === "unpaid" &&
          o.paymentMethod !== "cod" &&
          o.paymentMethod !== "invoice",
      ).length,
      delayed: os.filter(isDelayed).length,
    };
  };
  const delivered = db.orders.filter(
    (o) =>
      (o.status === "delivered" || o.status === "returned") &&
      inRange(o.deliveredAt, from, to),
  );
  const closed = db.orders.filter(
    (o) =>
      (o.status === "cancelled" && inRange(o.placedAt, from, to)) ||
      (o.status === "returned" && inRange(o.deliveredAt, from, to)),
  );
  return {
    live: LIVE.map(stage),
    delivered: {
      count: delivered.length,
      value: delivered.reduce((a, o) => a + orderTotal(o), 0),
    },
    closed: {
      count: closed.length,
      value: closed.reduce((a, o) => a + orderTotal(o), 0),
    },
  };
}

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

const EXPENSE_CODES = new Set(["5600", "5700", "5900"]);
/**
 * Store P&L for orders placed in [from, to] (cancelled and drafts excluded). Sales include VAT;
 * gross profit = net sales − cost of goods; net profit also takes refunds (net of VAT) and the
 * department's marketing, delivery and payment-fee spend.
 */
export function storeResults(
  db: Pick<DB, "orders" | "variants" | "products" | "returns" | "transactions">,
  from: string,
  to: string,
) {
  const os = db.orders.filter(
    (o) => counts(o) && inRange(o.placedAt, from, to),
  );
  const sales = os.reduce((s, o) => s + orderTotal(o), 0);
  const vat = os.reduce((s, o) => s + orderVat(o), 0);
  const cogs = os.reduce((s, o) => s + orderCogs(db, o), 0);
  const gross = sales - vat - cogs;
  const refunds = db.returns
    .filter((r) => r.status === "refunded" && inRange(r.refundedAt, from, to))
    .reduce((s, r) => s + r.refundAmount, 0);
  const spend = db.transactions
    .filter(
      (t) =>
        t.departmentId === "ecommerce" &&
        t.direction === "out" &&
        t.status !== "void" &&
        EXPENSE_CODES.has(t.ledgerCode) &&
        t.date >= from &&
        t.date <= to,
    )
    .reduce((s, t) => s + t.amount, 0);
  const net = gross - netFromGross(refunds).net - spend;
  return {
    sales,
    vat,
    orders: os.length,
    average: os.length ? Math.round(sales / os.length) : 0,
    cogs,
    gross,
    margin: sales - vat ? gross / (sales - vat) : 0,
    refunds,
    spend,
    net,
  };
}

/** Daily (≤ 62 days) or monthly buckets of sales and orders. */
export function salesSeries(db: Pick<DB, "orders">, from: string, to: string) {
  const days = daysBetween(from, to) + 1;
  const monthly = days > 62;
  const key = (d: string) => (monthly ? d.slice(0, 7) : d);
  const buckets = new Map<string, { sales: number; orders: number }>();
  if (monthly)
    for (
      let d = from;
      d <= to;
      d = addDays(`${d.slice(0, 7)}-28`, 4).slice(0, 7) + "-01"
    )
      buckets.set(key(d), { sales: 0, orders: 0 });
  else
    for (let i = 0; i < days; i++)
      buckets.set(addDays(from, i), { sales: 0, orders: 0 });
  for (const o of db.orders) {
    if (!counts(o) || !inRange(o.placedAt, from, to)) continue;
    const b = buckets.get(key(o.placedAt.slice(0, 10)));
    if (b) {
      b.sales += orderTotal(o);
      b.orders++;
    }
  }
  return {
    monthly,
    points: [...buckets.entries()].map(([date, v]) => ({ date, ...v })),
  };
}

/** Units and revenue per product for orders placed in range. */
export function soldByProduct(
  db: Pick<DB, "orders" | "variants">,
  from: string,
  to: string,
) {
  const productOf = new Map(db.variants.map((v) => [v.id, v.productId]));
  const m = new Map<string, { units: number; revenue: number }>();
  for (const o of db.orders) {
    if (!counts(o) || !inRange(o.placedAt, from, to)) continue;
    for (const l of o.lines) {
      const pid = productOf.get(l.variantId)!;
      const cur = m.get(pid) ?? { units: 0, revenue: 0 };
      m.set(pid, {
        units: cur.units + l.qty,
        revenue: cur.revenue + lineTotal(l),
      });
    }
  }
  return m;
}

/** Top sellers by revenue, with units and the change in units vs the previous span of equal length. */
export function bestSellers(
  db: Pick<DB, "orders" | "variants" | "products">,
  from: string,
  to: string,
  n = 5,
) {
  const span = daysBetween(from, to) + 1;
  const now = soldByProduct(db, from, to);
  const before = soldByProduct(db, addDays(from, -span), addDays(from, -1));
  return [...now.entries()]
    .map(([id, v]) => ({
      product: db.products.find((p) => p.id === id)!,
      ...v,
      prevUnits: before.get(id)?.units ?? 0,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, n);
}

/** Daily units sold of one product over the last `days` days (ending today). */
export function dailyUnits(
  db: Pick<DB, "orders" | "variants">,
  productId: string,
  days = 30,
  end = today(),
) {
  const ids = new Set(
    db.variants.filter((v) => v.productId === productId).map((v) => v.id),
  );
  const start = addDays(end, -(days - 1));
  const m = new Map<string, number>(
    Array.from({ length: days }, (_, i) => [addDays(start, i), 0]),
  );
  for (const o of db.orders) {
    if (!counts(o) || !inRange(o.placedAt, start, end)) continue;
    for (const l of o.lines)
      if (ids.has(l.variantId))
        m.set(
          o.placedAt.slice(0, 10),
          (m.get(o.placedAt.slice(0, 10)) ?? 0) + l.qty,
        );
  }
  return [...m.entries()].map(([date, units]) => ({ date, units }));
}

/** Low and out-of-stock active products, emptiest first, with a suggested reorder quantity. */
export function stockAlerts(db: Parameters<typeof productStock>[0]) {
  return productStock(db)
    .filter((s) => s.product.status === "active" && s.state !== "in-stock")
    .sort(
      (a, b) =>
        a.available - b.available ||
        a.product.name.localeCompare(b.product.name),
    )
    .map((s) => ({ ...s, suggested: reorderQty(s) }));
}

/** Inventory header figures: value at cost, below reorder, out of stock, write-offs this month. */
export function inventoryKpis(
  db: Parameters<typeof productStock>[0] & Pick<DB, "stockAdjustments">,
  month = today().slice(0, 7),
) {
  const s = productStock(db).filter((x) => x.product.status === "active");
  const writeOffs = db.stockAdjustments
    .filter(
      (a) =>
        a.status === "posted" &&
        a.delta < 0 &&
        a.createdAt.slice(0, 7) === month,
    )
    .reduce((t, a) => t + a.cost, 0);
  return {
    value: s.reduce((t, x) => t + x.value, 0),
    low: s.filter((x) => x.state === "low").length,
    out: s.filter((x) => x.state === "out").length,
    overstock: s.filter(
      (x) => x.onHand > (x.product.maxStock ?? x.product.lowStockAt * 4),
    ).length,
    writeOffs,
    reorderValue: s
      .filter((x) => x.state !== "in-stock")
      .reduce((t, x) => t + reorderQty(x) * x.product.cost, 0),
  };
}

/** One product's movements, newest first, with a readable label and the source ref. */
export function movementsFor(
  db: Pick<
    DB,
    | "variants"
    | "stockMovements"
    | "orders"
    | "purchaseOrders"
    | "returns"
    | "stockAdjustments"
  >,
  productId: string,
) {
  const ids = new Set(
    db.variants.filter((v) => v.productId === productId).map((v) => v.id),
  );
  return db.stockMovements
    .filter((m) => ids.has(m.variantId))
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((m) => ({ movement: m, ...movementLabel(db, m) }));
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

// ── Returns ───────────────────────────────────────────────────────────────

/** Refund for inspected lines (+ delivery fee when it's refunded). */
export function returnRefund(
  lines: { refund?: number }[],
  deliveryFee = 0,
  withDelivery = false,
): number {
  return (
    lines.reduce((s, l) => s + (l.refund ?? 0), 0) +
    (withDelivery ? deliveryFee : 0)
  );
}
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

export function returnsSummary(
  db: Pick<DB, "returns" | "orders">,
  from: string,
  to: string,
) {
  const rs = db.returns.filter((r) => inRange(r.requestedAt, from, to));
  const refunded = db.returns.filter(
    (r) => r.status === "refunded" && inRange(r.refundedAt, from, to),
  );
  const reasons = new Map<Return["reason"], number>();
  for (const r of rs) reasons.set(r.reason, (reasons.get(r.reason) ?? 0) + 1);
  const delivered = db.orders.filter((o) =>
    inRange(o.deliveredAt, from, to),
  ).length;
  return {
    count: rs.length,
    refunded: refunded.reduce((s, r) => s + r.refundAmount, 0),
    refundedCount: refunded.length,
    rate: delivered ? rs.length / delivered : 0,
    reasons: [...reasons.entries()].sort((a, b) => b[1] - a[1]),
    pending: db.returns
      .filter(
        (r) =>
          r.status === "requested" ||
          r.status === "approved" ||
          r.status === "received" ||
          r.status === "awaiting-approval",
      )
      .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt)),
  };
}

// ── Parties ───────────────────────────────────────────────────────────────

export function customerStats(
  db: Pick<DB, "orders" | "returns">,
  c: Pick<Customer, "id">,
) {
  const os = db.orders.filter((o) => o.customerId === c.id && counts(o));
  const ids = new Set(os.map((o) => o.id));
  return {
    orders: os.length,
    spent: os
      .filter((o) => o.paymentStatus !== "unpaid")
      .reduce((s, o) => s + orderTotal(o), 0),
    open: os.filter((o) => LIVE.includes(o.status)).length,
    unpaid: os
      .filter((o) => o.paymentStatus === "unpaid")
      .reduce((s, o) => s + orderTotal(o), 0),
    lastOrder: os
      .map((o) => o.placedAt)
      .sort()
      .at(-1),
    returns: db.returns.filter((r) => ids.has(r.orderId)).length,
  };
}
export function supplierStats(
  db: Pick<DB, "purchaseOrders" | "products" | "bills">,
  supplierId: string,
) {
  const pos = db.purchaseOrders.filter((p) => p.supplierId === supplierId);
  const bills = db.bills.filter(
    (b) => b.supplierId === supplierId && b.status !== "void",
  );
  return {
    products: db.products.filter(
      (p) => p.supplierId === supplierId && p.status === "active",
    ).length,
    pos: pos.length,
    open: pos.filter(
      (p) =>
        p.status === "sent" ||
        p.status === "partially-received" ||
        p.status === "pending-approval",
    ).length,
    openValue: pos
      .filter((p) => p.status === "sent" || p.status === "partially-received")
      .reduce(
        (s, p) =>
          s +
          poTotal(p) -
          p.lines.reduce((a, l) => a + l.receivedQty * l.unitCost, 0),
        0,
      ),
    spent: bills.reduce((s, b) => s + b.net + b.vat, 0),
    owed: bills
      .filter((b) => b.status !== "paid")
      .reduce((s, b) => s + b.net + b.vat - b.withholding, 0),
    lastPo: pos
      .map((p) => p.orderedAt)
      .sort()
      .at(-1),
  };
}

/** Delivery zones and same-day fees (S28). */
export const DELIVERY_ZONES = [
  { zone: "A", fee: 2_000, areas: ["Kimihurura", "Kacyiru", "Nyarutarama", "Remera"] },
  { zone: "B", fee: 3_000, areas: ["Kicukiro", "Gisozi", "Kibagabaga", "Gikondo", "Nyarugenge"] },
  { zone: "C", fee: 4_000, areas: ["Kanombe", "Rebero", "Nyamirambo"] },
] as const;
export const zoneOf = (area: string) =>
  DELIVERY_ZONES.find((z) => (z.areas as readonly string[]).includes(area));
