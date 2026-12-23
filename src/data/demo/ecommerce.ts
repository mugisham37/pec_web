import { matches, paged, picked, tally } from "./paging.ts";
import type {
  Approval,
  Bill,
  Customer,
  Invoice,
  Order,
  OrderLine,
  PaymentMethod,
  Product,
  PurchaseOrder,
  Return,
  StockAdjustment,
  StockMovement,
  Transaction,
  User,
} from "../../domain/index.ts";
import {
  netForGross,
  orderTotal,
  REFUND_THRESHOLD,
  resolveApprovalRoute,
  withinLimit,
} from "../../domain/rules.ts";
import type { ApprovalSubject } from "../../domain/operations.ts";
import { addDays, nowIso, today } from "../clock.ts";
import { getDb, insert, mutate, nextRef, remove, update } from "../db.ts";
import type { DB } from "../schema.ts";
import {
  bestSellers,
  customerStats,
  dailyUnits,
  DISCOUNT_LIMIT,
  inventoryKpis,
  lineTotal,
  marginOf,
  moveBlocker,
  movementLabel,
  movementsFor,
  orderItems,
  orderPipeline,
  poTotal,
  poView,
  productStock,
  receiptBill,
  returnsSummary,
  returnView,
  salesSeries,
  shopOrderView,
  soldByProduct,
  stockAlerts,
  stockByVariant,
  storeResults,
  supplierStats,
  orderCogs,
} from "../selectors/ecommerce.ts";
import { ACCOUNT, accountForMethod, LEDGER } from "../seed/ledger.ts";
import {
  ApiError,
  actor,
  audit,
  authorize,
  newId,
  notFound,
  request,
} from "./client.ts";
import { normalizeRwPhone } from "../../lib/momo.ts";
import { seesCost, ORDER_INVOICE_DAYS } from "../rules/ecommerce.ts";
export { seesCost, ORDER_INVOICE_DAYS };

const DEPT = { department: "ecommerce" } as const;
const editor = () => authorize("ecommerce", "edit", DEPT);
const fmt = (n: number) => n.toLocaleString("en-US");
/** Shop cash and card takings are banked at Equity (as in the seed). */
const shopAccount = (m: PaymentMethod) =>
  m === "cash" || m === "card" ? ACCOUNT.equity : accountForMethod(m);

function tx(
  d: DB,
  user: User,
  t: Pick<
    Transaction,
    | "amount"
    | "direction"
    | "method"
    | "ledgerCode"
    | "description"
    | "counterparty"
    | "reference"
    | "source"
  > & { accountId?: string },
): Transaction {
  return {
    id: newId("tx"),
    ref: nextRef(d.transactions, "TX", "2026", 6),
    createdAt: nowIso(),
    createdBy: user.id,
    date: today(),
    accountId: t.accountId ?? shopAccount(t.method),
    departmentId: "ecommerce",
    status: "cleared",
    ...t,
  };
}
function approvalSteps(
  user: User,
  subject: ApprovalSubject,
  s: { id: string; ref: string },
  title: string,
  amount: number,
  route = resolveApprovalRoute({
    subject,
    amount,
    department: "ecommerce",
    requesterRole: user.role,
  }, getDb().approvalRules),
): Approval[] {
  return route.map((role, i) => ({
    id: newId("apr"),
    createdAt: nowIso(),
    subject: { type: subject, id: s.id, ref: s.ref },
    title,
    amount,
    departmentId: "ecommerce",
    requesterId: user.id,
    step: i + 1,
    approverRole: role,
    decision: "pending",
    dueAt: `${addDays(today(), 2)}T17:00:00+02:00`,
  }));
}
const variantInfo = (db: DB, variantId: string) => {
  const v =
    db.variants.find((x) => x.id === variantId) ?? notFound("Product variant");
  return {
    variant: v,
    product: db.products.find((p) => p.id === v.productId)!,
  };
};
const customerName = (db: DB, id: string) =>
  db.customers.find((c) => c.id === id)?.name ?? "Walk-in customer";
const monthStart = () => `${today().slice(0, 7)}-01`;

// ── Overview ──────────────────────────────────────────────────────────────

/** S26: results for the period and the one before, series, pipeline, deliveries, sellers, alerts, returns. */
export const getOverview = (from: string, to: string) =>
  request(() => {
    const user = authorize("ecommerce", "view");
    const db = getDb();
    const span =
      Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
    const prevTo = addDays(from, -1);
    const prevFrom =
      from.endsWith("-01") && span >= 28 && span <= 31
        ? `${prevTo.slice(0, 7)}-01`
        : addDays(from, -span);
    const deliveries = db.orders
      .filter(
        (o) =>
          o.status === "confirmed" ||
          o.status === "processing" ||
          o.status === "dispatched" ||
          (o.status === "pending" && o.paymentStatus === "unpaid") ||
          (o.status === "delivered" && o.deliveredAt?.slice(0, 10) === today()),
      )
      .sort((a, b) => b.placedAt.localeCompare(a.placedAt))
      .map((o) => shopOrderView(db, o));
    return {
      seesCost: seesCost(user),
      results: storeResults(db, from, to),
      previous: storeResults(db, prevFrom, prevTo),
      series: salesSeries(db, from, to),
      prevSeries: salesSeries(db, prevFrom, prevTo),
      pipeline: orderPipeline(db, from, to),
      deliveries,
      best: bestSellers(db, from, to),
      alerts: stockAlerts(db).map((a) => ({ ...a, variantId: db.variants.find((v) => v.productId === a.product.id)!.id })),
      returns: returnsSummary(db, from, to),
      products: db.products.filter((p) => p.status === "active").length,
      suppliers: db.suppliers.map((s) => ({
        id: s.id,
        name: s.name,
        leadTimeDays: s.leadTimeDays,
      })),
    };
  });

// ── Catalogue ─────────────────────────────────────────────────────────────

/** Products with stock position, units sold this month and the supplier. */
export const listProducts = () =>
  request(() => {
    const user = authorize("ecommerce", "view");
    const db = getDb();
    const sold = soldByProduct(db, monthStart(), today());
    const seen = seesCost(user);
    return productStock(db).map((s) => ({
      ...s,
      sold: sold.get(s.product.id)?.units ?? 0,
      supplier:
        db.suppliers.find((x) => x.id === s.product.supplierId)?.name ?? "",
      cost: seen ? s.product.cost : undefined,
    }));
  });

export const getProduct = (sku: string) =>
  request(() => {
    const user = authorize("ecommerce", "view");
    const db = getDb();
    const product =
      db.products.find((p) => p.sku === sku) ?? notFound(`Product ${sku}`);
    const stock = productStock(db).find((s) => s.product.id === product.id)!;
    const free = stockByVariant(db);
    const variants = db.variants
      .filter((v) => v.productId === product.id)
      .map((v) => ({ variant: v, available: free.get(v.id) ?? 0 }));
    const sales = dailyUnits(db, product.id, 30);
    const before = dailyUnits(db, product.id, 30, addDays(today(), -30));
    const ids = new Set(variants.map((v) => v.variant.id));
    const lastPo = db.purchaseOrders
      .filter((p) => p.lines.some((l) => ids.has(l.variantId)))
      .sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))[0];
    return {
      product,
      stock,
      variants,
      sales,
      units30: sales.reduce((s, d) => s + d.units, 0),
      unitsPrev30: before.reduce((s, d) => s + d.units, 0),
      revenue30:
        soldByProduct(db, addDays(today(), -29), today()).get(product.id)
          ?.revenue ?? 0,
      movements: movementsFor(db, product.id).slice(0, 40),
      supplier: db.suppliers.find((s) => s.id === product.supplierId),
      lastCost: lastPo?.lines.find((l) => ids.has(l.variantId))?.unitCost,
      pendingApproval: db.approvals.find(
        (a) =>
          a.subject.type === "price-change" &&
          a.subject.id === product.id &&
          a.decision === "pending",
      ),
      seesCost: seesCost(user),
    };
  });

export type ProductInput = {
  name: string;
  category: Product["category"];
  price: number;
  cost: number;
  supplierId: string;
  lowStockAt: number;
  maxStock?: number;
};
const checkProduct = (i: Partial<ProductInput>) => {
  if (i.name !== undefined && i.name.trim().length < 2)
    throw new ApiError("Enter the product name.", "invalid");
  if (i.price !== undefined && (!Number.isInteger(i.price) || i.price < 1))
    throw new ApiError("Price must be a whole number in RWF.", "invalid");
  if (i.cost !== undefined && (!Number.isInteger(i.cost) || i.cost < 1))
    throw new ApiError("Cost must be a whole number in RWF.", "invalid");
  if (i.lowStockAt !== undefined && i.lowStockAt < 0)
    throw new ApiError("Reorder point must be 0 or more.", "invalid");
};

export const createProduct = (input: ProductInput) =>
  request(() => {
    const user = authorize("ecommerce", "create", DEPT);
    checkProduct(input);
    const db = getDb();
    const code = {
      electronics: "EL",
      "home-kitchen": "HK",
      beauty: "BT",
      fashion: "FA",
      groceries: "GR",
    }[input.category];
    const words = input.name
      .replace(/[^A-Za-z ]/g, "")
      .split(" ")
      .filter(Boolean);
    const sku = `${code}-${((words[0]?.[0] ?? "X") + (words[1]?.[0] ?? "X")).toUpperCase()}-${String(db.products.length + 101).padStart(3, "0")}`;
    if (db.products.some((p) => p.sku === sku))
      throw new ApiError(`SKU already used by ${sku}.`, "conflict");
    const slug = `${input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")}-${db.products.length + 1}`;
    const p: Product = {
      id: newId("prd"),
      slug,
      sku,
      createdAt: nowIso(),
      createdBy: user.id,
      name: input.name.trim(),
      category: input.category,
      supplierId: input.supplierId,
      cost: input.cost,
      price: input.price,
      image: "",
      lowStockAt: input.lowStockAt,
      maxStock: input.maxStock ?? Math.max(1, input.lowStockAt * 4),
      status: "active",
    };
    mutate((d) => ({
      products: [...d.products, p],
      variants: [
        ...d.variants,
        { id: newId("var"), productId: p.id, sku, options: {} },
      ],
    }));
    audit({
      action: "create",
      entity: { type: "product", id: p.id },
      entityRef: sku,
      summary: `Added ${p.name}`,
    });
    return p;
  });

/** Edits product details. A price change by shop staff waits for the store manager instead of saving. */
/** `_version` is the server's If-Match; the demo store has no versions. */
export const updateProduct = (id: string, patch: Partial<ProductInput>, _version?: number) =>
  request(() => {
    const user = editor();
    checkProduct(patch);
    const db = getDb();
    const p = db.products.find((x) => x.id === id) ?? notFound("Product");
    const priceChange = patch.price !== undefined && patch.price !== p.price;
    const needsApproval = priceChange && user.role === "department-staff";
    const { price, ...rest } = patch;
    const next: Product = {
      ...p,
      ...rest,
      ...(priceChange && !needsApproval && { price }),
      ...(needsApproval && { pendingPrice: price }),
    };
    mutate((d) => ({
      products: d.products.map((x) => (x.id === id ? next : x)),
      ...(needsApproval && {
        approvals: [
          ...d.approvals.filter(
            (a) =>
              !(
                a.subject.type === "price-change" &&
                a.subject.id === id &&
                a.decision === "pending"
              ),
          ),
          ...approvalSteps(
            user,
            "price-change",
            { id, ref: p.sku },
            `Price change – ${p.name}: ${fmt(p.price)} → ${fmt(price!)} RWF`,
            price!,
            ["department-manager"],
          ),
        ],
      }),
    }));
    audit({
      action: "update",
      entity: { type: "product", id },
      entityRef: p.sku,
      summary: needsApproval
        ? `Asked to change ${p.name} price to ${fmt(price!)} RWF`
        : `Updated ${p.name}`,
      diff: priceChange ? { price: [p.price, price] } : undefined,
    });
    return { pendingPrice: needsApproval, before: p };
  });

export const restoreProduct = (before: Product) =>
  request(() => {
    editor();
    update("products", before.id, before);
  });

export const setProductArchived = (id: string, archived: boolean) =>
  request(() => {
    editor();
    const db = getDb();
    const p = db.products.find((x) => x.id === id) ?? notFound("Product");
    const s = productStock(db).find((x) => x.product.id === id)!;
    if (archived && s.reserved > 0)
      throw new ApiError(
        `${s.reserved} reserved for open orders. Deliver or cancel them first.`,
        "conflict",
      );
    update("products", id, { status: archived ? "archived" : "active" });
    audit({
      action: "update",
      entity: { type: "product", id },
      entityRef: p.sku,
      summary: `${archived ? "Archived" : "Restored"} ${p.name}`,
    });
    return p;
  });

export const duplicateProduct = (id: string) =>
  request(() => {
    const user = authorize("ecommerce", "create", DEPT);
    const db = getDb();
    const p = db.products.find((x) => x.id === id) ?? notFound("Product");
    let sku = `${p.sku}-COPY`;
    for (let n = 2; db.products.some((x) => x.sku === sku); n++)
      sku = `${p.sku}-COPY${n}`;
    const copy: Product = {
      ...p,
      id: newId("prd"),
      slug: `${p.slug}-copy-${db.products.length}`,
      sku,
      name: `${p.name} (copy)`,
      createdAt: nowIso(),
      createdBy: user.id,
      pendingPrice: undefined,
      barcode: undefined,
    };
    mutate((d) => ({
      products: [...d.products, copy],
      variants: [
        ...d.variants,
        { id: newId("var"), productId: copy.id, sku, options: {} },
      ],
    }));
    audit({
      action: "create",
      entity: { type: "product", id: copy.id },
      entityRef: sku,
      summary: `Copied ${p.name}`,
    });
    return copy;
  });

// ── Inventory ─────────────────────────────────────────────────────────────

export const getInventory = () =>
  request(() => {
    const user = authorize("ecommerce", "view");
    const db = getDb();
    const last = new Map<string, StockMovement>();
    const productOf = new Map(db.variants.map((v) => [v.id, v.productId]));
    for (const m of db.stockMovements) {
      const pid = productOf.get(m.variantId)!;
      if (!last.has(pid) || last.get(pid)!.at < m.at) last.set(pid, m);
    }
    const recent = [...db.stockMovements]
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 80)
      .map((m) => {
        const { product } = variantInfo(db, m.variantId);
        return {
          movement: m,
          product,
          by: db.users.find((u) => u.id === m.byId)?.name,
          ...movementLabel(db, m),
        };
      });
    return {
      rows: productStock(db).map((s) => ({
        ...s,
        last: last.get(s.product.id),
        supplier:
          db.suppliers.find((x) => x.id === s.product.supplierId)?.name ?? "",
        variantId: db.variants.find((v) => v.productId === s.product.id)!.id,
      })),
      kpis: inventoryKpis(db),
      recent,
      pending: db.stockAdjustments.filter(
        (a) => a.status === "pending-approval",
      ),
      seesCost: seesCost(user),
    };
  });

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
export const adjustStock = (input: AdjustInput) =>
  request(() => {
    const user = editor();
    const db = getDb();
    const { variant, product } = variantInfo(db, input.variantId);
    const available = stockByVariant(db).get(variant.id) ?? 0;
    const reserved = db.orders
      .filter(
        (o) =>
          ["pending", "confirmed", "processing"].includes(o.status) &&
          o.reserved !== false,
      )
      .reduce(
        (s, o) =>
          s +
          o.lines
            .filter((l) => l.variantId === variant.id)
            .reduce((a, l) => a + l.qty, 0),
        0,
      );
    if (
      input.expectedAvailable !== undefined &&
      input.expectedAvailable !== available
    )
      throw new ApiError(
        `Stock changed since you opened this (now ${available}). Review and try again.`,
        "conflict",
      );
    if (
      !Number.isInteger(input.qty) ||
      (input.mode === "set" ? input.qty < 0 : input.qty < 1)
    )
      throw new ApiError(
        input.mode === "set"
          ? "Counted quantity must be 0 or more."
          : "Enter a quantity of 1 or more.",
        "invalid",
      );
    if (
      (input.reason === "other" || input.mode === "remove") &&
      input.reason === "other" &&
      !input.note?.trim()
    )
      throw new ApiError("Add a note for 'Other'.", "invalid");
    const delta =
      input.mode === "remove"
        ? -input.qty
        : input.mode === "add"
          ? input.qty
          : input.qty - (available + reserved);
    if (delta === 0)
      throw new ApiError(
        "The count matches what's on hand. Nothing to adjust.",
        "invalid",
      );
    if (delta < 0 && -delta > available)
      throw new ApiError(
        `You can't remove more than ${available} available${reserved ? ` (${reserved} more are reserved for orders)` : ""}.`,
        "invalid",
      );
    const cost = delta < 0 ? -delta * product.cost : 0;
    const route =
      delta < 0
        ? resolveApprovalRoute({
            subject: "stock-write-off",
            amount: cost,
            department: "ecommerce",
            requesterRole: user.role,
          }, getDb().approvalRules)
        : [];
    const adj: StockAdjustment = {
      id: newId("adj"),
      ref: nextRef(db.stockAdjustments, "ADJ"),
      createdAt: nowIso(),
      createdBy: user.id,
      variantId: variant.id,
      mode: input.mode,
      delta,
      reason: input.reason,
      note: input.note?.trim() || undefined,
      cost,
      status: route.length ? "pending-approval" : "posted",
      hasPhoto: input.hasPhoto,
    };
    mutate((d) => ({
      stockAdjustments: [...d.stockAdjustments, adj],
      ...(route.length
        ? {
            approvals: [
              ...d.approvals,
              ...approvalSteps(
                user,
                "stock-write-off",
                adj,
                `Write off ${-delta} × ${product.name}`,
                cost,
                route,
              ),
            ],
          }
        : {
            stockMovements: [
              ...d.stockMovements,
              {
                id: newId("sm"),
                variantId: variant.id,
                qty: delta,
                reason: delta < 0 ? "write-off" : "adjust",
                at: nowIso(),
                source: { type: "adjustment", id: adj.id },
                byId: user.id,
                note: adj.note,
              },
            ],
          }),
    }));
    audit({
      action: "create",
      entity: { type: "adjustment", id: adj.id },
      entityRef: adj.ref,
      summary: `${route.length ? "Asked to adjust" : "Adjusted"} ${product.name} by ${delta > 0 ? "+" : ""}${delta}`,
    });
    const onHandBefore = available + reserved;
    return {
      adjustment: adj,
      applied: !route.length,
      before: onHandBefore,
      after: onHandBefore + delta,
      availableAfter: available + delta,
      product,
      belowReorder: !route.length && available + delta <= product.lowStockAt,
    };
  });

/** Undo a posted adjustment (toast Undo): a reversing movement, the adjustment marked reversed. */
export const undoAdjustment = (id: string) =>
  request(() => {
    const user = editor();
    const db = getDb();
    const a =
      db.stockAdjustments.find((x) => x.id === id) ?? notFound("Adjustment");
    if (a.status !== "posted") {
      if (a.status === "pending-approval") {
        mutate((d) => ({
          stockAdjustments: d.stockAdjustments.map((x) =>
            x.id === id ? { ...x, status: "reversed" as const } : x,
          ),
          approvals: d.approvals.map((x) =>
            x.subject.id === id && x.decision === "pending"
              ? { ...x, decision: "skipped" as const }
              : x,
          ),
        }));
        return;
      }
      throw new ApiError(
        "This adjustment can't be undone any more.",
        "conflict",
      );
    }
    mutate((d) => ({
      stockAdjustments: d.stockAdjustments.map((x) =>
        x.id === id ? { ...x, status: "reversed" as const } : x,
      ),
      stockMovements: [
        ...d.stockMovements,
        {
          id: newId("sm"),
          variantId: a.variantId,
          qty: -a.delta,
          reason: "adjust",
          at: nowIso(),
          source: { type: "adjustment", id },
          byId: user.id,
          note: `Undo ${a.ref}`,
        },
      ],
    }));
    audit({
      action: "update",
      entity: { type: "adjustment", id },
      entityRef: a.ref,
      summary: `Undid ${a.ref}`,
    });
  });

// ── Customers ─────────────────────────────────────────────────────────────

export const listCustomers = () =>
  request(() => {
    authorize("ecommerce", "view");
    const db = getDb();
    return db.customers.map((c) => ({
      customer: c,
      stats: customerStats(db, c),
    }));
  });

export const getCustomer = (slug: string) =>
  request(() => {
    authorize("ecommerce", "view");
    const db = getDb();
    const c = db.customers.find((x) => x.slug === slug) ?? notFound("Customer");
    const orders = db.orders
      .filter((o) => o.customerId === c.id && o.status !== "draft")
      .sort((a, b) => b.placedAt.localeCompare(a.placedAt));
    const ids = new Set(orders.map((o) => o.id));
    return {
      customer: c,
      stats: customerStats(db, c),
      orders: orders.map((o) => shopOrderView(db, o)),
      returns: db.returns
        .filter((r) => ids.has(r.orderId))
        .map((r) => returnView(db, r)),
    };
  });

export type NewCustomer = {
  name: string;
  phone?: string;
  area?: string;
  tin?: string;
  prefers?: PaymentMethod;
};
export const createCustomer = (input: NewCustomer) =>
  request(() => {
    const user = authorize("ecommerce", "create", DEPT);
    const name = input.name.trim();
    if (name.length < 2)
      throw new ApiError("Enter the customer's name.", "invalid");
    const phone = input.phone ? normalizeRwPhone(input.phone) : undefined;
    if (input.phone && !phone)
      throw new ApiError(
        "Enter a valid MTN or Airtel number (07X XXX XXXX).",
        "invalid",
      );
    if (input.tin && !/^\d{9}$/.test(input.tin.replace(/\s/g, "")))
      throw new ApiError("A TIN has 9 digits.", "invalid");
    const db = getDb();
    const base = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    let slug = base;
    for (let n = 2; db.customers.some((c) => c.slug === slug); n++)
      slug = `${base}-${n}`;
    const tin = input.tin?.replace(/\s/g, "");
    const c: Customer = {
      id: newId("cus"),
      slug,
      createdAt: nowIso(),
      createdBy: user.id,
      name,
      kind: tin ? "company" : "person",
      contact: {
        ...(phone && {
          phone: phone
            .replace(/^0/, "+250 ")
            .replace(/^(\+250 )(\d{3})(\d{3})(\d{3})$/, "$1$2 $3 $4"),
        }),
      },
      ...(tin && { tin }),
      address: `${input.area?.trim() || "Kigali"}, Kigali`,
      prefers: input.prefers,
    };
    insert("customers", c);
    audit({
      action: "create",
      entity: { type: "customer", id: c.id },
      entityRef: c.name,
      summary: `Added customer ${c.name}`,
    });
    return c;
  });

// ── Orders ────────────────────────────────────────────────────────────────

export const listOrders = () =>
  request(() => {
    authorize("ecommerce", "view");
    const db = getDb();
    return db.orders
      .filter((o) => o.status !== "draft")
      .map((o) => shopOrderView(db, o));
  });

export const getOrder = (ref: string) =>
  request(() => {
    const user = authorize("ecommerce", "view");
    const db = getDb();
    const order =
      db.orders.find((o) => o.ref === ref) ?? notFound(`Order ${ref}`);
    const view = shopOrderView(db, order);
    return {
      ...view,
      items: orderItems(db, order),
      stats: view.customer ? customerStats(db, view.customer) : undefined,
      transaction: db.transactions.find((t) => t.id === order.transactionId),
      invoice: order.invoiceId
        ? db.invoices.find((i) => i.id === order.invoiceId)
        : undefined,
      cogs: seesCost(user) ? orderCogs(db, order) : undefined,
      seesCost: seesCost(user),
    };
  });

/** S28: creates an empty draft so the form autosaves to a real ref (/orders/[ref]/edit). */
export const createDraftOrder = () =>
  request(() => {
    const user = authorize("ecommerce", "create", DEPT);
    const db = getDb();
    const o: Order = {
      id: newId("ord"),
      ref: nextRef(db.orders, "ORD", "2026", 5),
      createdAt: nowIso(),
      createdBy: user.id,
      customerId: "",
      lines: [],
      deliveryFee: 2_000,
      discount: 0,
      status: "draft",
      paymentStatus: "unpaid",
      paymentMethod: "momo",
      channel: "phone",
      deliveryArea: "",
      placedAt: nowIso(),
      reserved: true,
      smsConfirm: true,
    };
    insert("orders", o);
    return o;
  });

export type DraftPatch = Partial<
  Pick<
    Order,
    | "customerId"
    | "lines"
    | "deliveryFee"
    | "discount"
    | "pickup"
    | "deliveryArea"
    | "address"
    | "slot"
    | "riderName"
    | "riderNote"
    | "reserved"
    | "smsConfirm"
    | "discountReason"
    | "paymentMethod"
    | "note"
    | "channel"
  >
>;
export const saveDraft = (ref: string, patch: DraftPatch) =>
  request(() => {
    authorize("ecommerce", "create", DEPT);
    const o =
      getDb().orders.find((x) => x.ref === ref) ?? notFound(`Order ${ref}`);
    if (o.status !== "draft")
      throw new ApiError(
        `${ref} was already placed. Open it from the orders list.`,
        "conflict",
      );
    update("orders", o.id, patch);
    return { savedAt: nowIso() };
  });

export const getDraft = (ref: string) =>
  request(() => {
    const user = authorize("ecommerce", "view");
    const db = getDb();
    const order =
      db.orders.find((o) => o.ref === ref) ?? notFound(`Order ${ref}`);
    const customer = db.customers.find((c) => c.id === order.customerId);
    return {
      order,
      customer,
      stats: customer ? customerStats(db, customer) : undefined,
      seesCost: seesCost(user),
    };
  });

/** Catalogue for the order form: active products with free stock per variant. */
export const listSellable = () =>
  request(() => {
    const user = authorize("ecommerce", "view");
    const db = getDb();
    const free = stockByVariant(db);
    const products = new Map(db.products.map((p) => [p.id, p]));
    return {
      items: db.variants
        .map((v) => ({
          variant: v,
          product: products.get(v.productId)!,
          available: free.get(v.id) ?? 0,
        }))
        .filter((x) => x.product.status === "active"),
      customers: db.customers.map((c) => ({
        customer: c,
        orders: customerStats(db, c).orders,
      })),
      seesCost: seesCost(user),
    };
  });

export const discardDraft = (ref: string) =>
  request(() => {
    authorize("ecommerce", "create", DEPT);
    const o =
      getDb().orders.find((x) => x.ref === ref) ?? notFound(`Order ${ref}`);
    if (o.status !== "draft")
      throw new ApiError(
        "Only drafts can be discarded. Cancel the order instead.",
        "conflict",
      );
    remove("orders", o.id);
  });

const saleMoves = (
  o: Order,
  user: User,
  sign = -1,
  reason: StockMovement["reason"] = "sale",
): StockMovement[] =>
  o.lines.map((l) => ({
    id: newId("sm"),
    variantId: l.variantId,
    qty: sign * l.qty,
    reason,
    at: nowIso(),
    source: { type: "order", id: o.id },
    byId: user.id,
  }));
function checkStock(db: DB, lines: OrderLine[]) {
  const free = stockByVariant(db);
  for (const l of lines) {
    const left = free.get(l.variantId) ?? 0;
    if (l.qty > left)
      throw new ApiError(
        `Only ${Math.max(0, left)} ${variantInfo(db, l.variantId).product.name} in stock — reduce quantity or turn off Reserve.`,
        "conflict",
      );
  }
}

export type CollectedInput = {
  method: PaymentMethod;
  reference: string;
  phone?: string;
};
/** Issued Finance invoice for an order paid "by invoice"; totals exactly the order total. */
export function orderInvoice(
  db: DB,
  o: Order,
  user: User,
  total = orderTotal(o),
): Invoice {
  const c = db.customers.find((x) => x.id === o.customerId);
  const { net, rounding } = netForGross(total);
  const items = o.lines.reduce((s, l) => s + l.qty, 0);
  const n = db.invoices.filter((i) => i.ebmNumber).length + 1;
  return {
    id: newId("inv"),
    ref: nextRef(db.invoices, "INV"),
    createdAt: nowIso(),
    createdBy: user.id,
    customer: {
      name: c?.name ?? "Customer",
      ...(c?.tin && { tin: c.tin }),
      ...(c?.contact.email && { email: c.contact.email }),
      ...(c?.contact.phone && { phone: c.contact.phone }),
      ...(c?.address && { address: c.address }),
      link: { type: "order", id: o.id },
    },
    departmentId: "ecommerce",
    lines: [
      {
        id: newId("il"),
        description: `Order ${o.ref} · ${items} item${items === 1 ? "" : "s"}${o.deliveryFee ? " incl. delivery" : ""}`,
        quantity: 1,
        unitPrice: net,
        vat: "standard",
      },
      ...(rounding
        ? [
            {
              id: newId("il"),
              description: "Rounding",
              quantity: 1,
              unitPrice: rounding,
              vat: "zero" as const,
            },
          ]
        : []),
    ],
    issueDate: today(),
    dueDate: addDays(today(), ORDER_INVOICE_DAYS),
    status: "issued",
    ebmNumber: `0219-2026-${String(114_000 + n).padStart(6, "0")}`,
  };
}

export type PlaceMode = "pay-now" | "cod" | "invoice" | "pending";
/**
 * Places a draft. Pay now (money already collected) and COD / invoice later confirm it; "pending"
 * keeps it waiting for payment. Reserved orders take stock now; unreserved pending ones on confirm.
 * Staff discounts above 10% keep the order pending until the store manager confirms it.
 */
export const placeOrder = (
  ref: string,
  mode: PlaceMode,
  payment?: CollectedInput,
) =>
  request(() => {
    const user = authorize("ecommerce", "create", DEPT);
    const db = getDb();
    const o = db.orders.find((x) => x.ref === ref) ?? notFound(`Order ${ref}`);
    if (o.status !== "draft")
      throw new ApiError(`${ref} was already placed.`, "conflict");
    if (!o.customerId)
      throw new ApiError("Choose a customer or Walk-in customer.", "invalid");
    if (!o.lines.length)
      throw new ApiError("Add at least one item.", "invalid");
    if (!o.pickup && !o.deliveryArea)
      throw new ApiError("Choose a delivery zone.", "invalid");
    if (!o.pickup && !o.address?.trim())
      throw new ApiError("Enter the delivery address.", "invalid");
    for (const l of o.lines) {
      if (l.discount > l.unitPrice * l.qty)
        throw new ApiError("Discount can't exceed the line total.", "invalid");
      if (
        l.discount > l.unitPrice * l.qty * DISCOUNT_LIMIT &&
        !o.discountReason?.trim()
      )
        throw new ApiError("Discounts over 10% need a reason.", "invalid");
    }
    if (mode === "pay-now" && !payment)
      throw new ApiError(
        "Collect the payment first, or choose cash on delivery.",
        "invalid",
      );
    const bigDiscount =
      o.lines.some((l) => l.discount > l.unitPrice * l.qty * DISCOUNT_LIMIT) &&
      user.role === "department-staff";
    const reserve = o.reserved !== false || mode !== "pending";
    if (reserve) checkStock(db, o.lines);
    const confirmed = mode !== "pending" && !bigDiscount;
    const next: Order = {
      ...o,
      status: confirmed ? "confirmed" : "pending",
      placedAt: nowIso(),
      reserved: reserve,
      ...(o.pickup && {
        deliveryFee: 0,
        deliveryArea: "Pickup – Main store",
        channel: "walk-in" as const,
      }),
      ...(confirmed && { confirmedAt: nowIso() }),
      paymentMethod:
        mode === "cod"
          ? "cod"
          : mode === "invoice"
            ? "invoice"
            : (payment?.method ?? o.paymentMethod),
      ...(payment && {
        paymentStatus: "paid" as const,
        paidAt: nowIso(),
        paymentRef: payment.reference,
        ...(payment.phone && { payerPhone: payment.phone }),
      }),
    };
    const total = orderTotal(next);
    const t = payment
      ? tx(db, user, {
          amount: total,
          direction: "in",
          method: payment.method,
          ledgerCode: LEDGER.sales,
          description: `Order ${o.ref}`,
          counterparty: customerName(db, o.customerId),
          reference: payment.reference,
          source: { type: "order", id: o.id },
        })
      : undefined;
    if (t) next.transactionId = t.id;
    const inv =
      mode === "invoice" && !payment
        ? orderInvoice(db, next, user, total)
        : undefined;
    if (inv) next.invoiceId = inv.id;
    const manager = db.users.find(
      (u) => u.role === "department-manager" && u.department === "ecommerce",
    );
    mutate((d) => ({
      orders: d.orders.map((x) => (x.id === o.id ? next : x)),
      ...(reserve && {
        stockMovements: [...d.stockMovements, ...saleMoves(next, user)],
      }),
      ...(t && { transactions: [...d.transactions, t] }),
      ...(inv && { invoices: [...d.invoices, inv] }),
      ...(bigDiscount &&
        manager && {
          notifications: [
            ...d.notifications,
            {
              id: newId("ntf"),
              createdAt: nowIso(),
              userId: manager.id,
              type: "approval" as const,
              module: "ecommerce" as const,
              title: `Discount on ${o.ref} needs your OK`,
              body: `${user.name} gave more than 10% off (${o.discountReason}). Confirm the order to approve it.`,
              href: `/ecommerce/orders?order=${o.ref}`,
            },
          ],
        }),
    }));
    audit({
      action: "create",
      entity: { type: "order", id: o.id },
      entityRef: o.ref,
      summary: `Order ${o.ref} ${confirmed ? "confirmed" : "saved as pending"} · ${fmt(total)} RWF${inv ? ` · invoiced on ${inv.ref}` : ""}`,
    });
    return {
      order: next,
      total,
      discountApproval: bigDiscount,
      invoiceRef: inv?.ref,
    };
  });

/** Moves an order along Pending → Confirmed → Packed → Dispatched → Delivered (or cancels via cancelOrder). */
export const setOrderStatus = (id: string, status: Order["status"]) =>
  request(() => {
    const user = editor();
    const db = getDb();
    const o = db.orders.find((x) => x.id === id) ?? notFound("Order");
    if (status === "cancelled")
      throw new ApiError(
        "Use Cancel order so the stock and payment are handled.",
        "invalid",
      );
    const block = moveBlocker(o, status);
    if (block) throw new ApiError(block, "conflict");
    const needsStock = o.reserved === false && o.status === "pending";
    if (needsStock) checkStock(db, o.lines);
    const stamps: Partial<Order> = {};
    const order: Order["status"][] = [
      "pending",
      "confirmed",
      "processing",
      "dispatched",
      "delivered",
    ];
    for (const s of order.slice(
      order.indexOf(o.status) + 1,
      order.indexOf(status) + 1,
    )) {
      if (s === "confirmed") stamps.confirmedAt = nowIso();
      if (s === "processing") stamps.packedAt = nowIso();
      if (s === "dispatched") stamps.dispatchedAt = nowIso();
      if (s === "delivered") stamps.deliveredAt = nowIso();
    }
    const next: Order = {
      ...o,
      ...stamps,
      status,
      ...(needsStock && { reserved: true }),
      ...(status === "delivered" && { eta: undefined }),
    };
    mutate((d) => ({
      orders: d.orders.map((x) => (x.id === id ? next : x)),
      ...(needsStock && {
        stockMovements: [...d.stockMovements, ...saleMoves(o, user)],
      }),
    }));
    audit({
      action: "update",
      entity: { type: "order", id },
      entityRef: o.ref,
      summary: `Order ${o.ref} ${status}`,
      diff: { status: [o.status, status] },
    });
    return { before: o, order: next, movedStock: needsStock };
  });

/** Puts an order record back (Undo of a status move, rider change or delivery). */
export const restoreOrder = (before: Order) =>
  request(() => {
    editor();
    const cur =
      getDb().orders.find((x) => x.id === before.id) ?? notFound("Order");
    if (cur.paymentStatus !== before.paymentStatus)
      throw new ApiError(
        "Payment changed since. Undo isn't possible.",
        "conflict",
      );
    update("orders", before.id, before);
    audit({
      action: "update",
      entity: { type: "order", id: before.id },
      entityRef: before.ref,
      summary: `Undid change on ${before.ref}`,
      diff: { status: [cur.status, before.status] },
    });
  });

/** Records payment for an unpaid order (COD collection, MoMo link paid, bank transfer). Posts to Finance. */
export const collectPayment = (
  id: string,
  input: CollectedInput & { amount: number },
) =>
  request(() => {
    const user = editor();
    const db = getDb();
    const o = db.orders.find((x) => x.id === id) ?? notFound("Order");
    if (o.paymentStatus !== "unpaid")
      throw new ApiError("This order is already paid.", "conflict");
    const total = orderTotal(o);
    if (!input.amount)
      throw new ApiError("Enter the amount received.", "invalid");
    if (input.amount !== total)
      throw new ApiError(
        `Amount must equal ${fmt(total)} RWF. Partial payments aren't supported yet.`,
        "invalid",
      );
    if (
      (input.method === "momo" || input.method === "airtel") &&
      !input.reference.trim()
    )
      throw new ApiError("Enter the MoMo transaction ID.", "invalid");
    const t = tx(db, user, {
      amount: total,
      direction: "in",
      method: input.method,
      ledgerCode: LEDGER.sales,
      description: `Order ${o.ref}`,
      counterparty: customerName(db, o.customerId),
      reference: input.reference || "CASH",
      source: { type: "order", id },
    });
    const next: Order = {
      ...o,
      paymentStatus: "paid",
      paidAt: nowIso(),
      paymentRef: input.reference,
      transactionId: t.id,
      ...(o.paymentMethod !== "cod" &&
        o.paymentMethod !== "invoice" && { paymentMethod: input.method }),
    };
    mutate((d) => ({
      orders: d.orders.map((x) => (x.id === id ? next : x)),
      transactions: [...d.transactions, t],
      // The order's Finance invoice is settled by the same receipt.
      ...(o.invoiceId && {
        invoices: d.invoices.map((i) =>
          i.id === o.invoiceId && i.status === "issued"
            ? {
                ...i,
                status: "paid" as const,
                paidAt: today(),
                transactionId: t.id,
              }
            : i,
        ),
      }),
    }));
    audit({
      action: "update",
      entity: { type: "order", id },
      entityRef: o.ref,
      summary: `Payment of ${fmt(total)} RWF recorded for ${o.ref}`,
      diff: { paymentStatus: ["unpaid", "paid"] },
    });
    return { order: next, amount: total };
  });

export const assignRider = (id: string, riderName: string, eta?: string) =>
  request(() => {
    editor();
    const o = getDb().orders.find((x) => x.id === id) ?? notFound("Order");
    if (!riderName.trim()) throw new ApiError("Choose a rider.", "invalid");
    if (eta && !/^\d{2}:\d{2}$/.test(eta))
      throw new ApiError("Enter the ETA as HH:MM.", "invalid");
    update("orders", id, {
      riderName,
      ...(eta && { eta, wasEta: undefined, delayNote: undefined }),
    });
    audit({
      action: "update",
      entity: { type: "order", id },
      entityRef: o.ref,
      summary: `Rider ${riderName} assigned to ${o.ref}`,
    });
    return { before: o };
  });

export const reportDelay = (id: string, minutes: number, note: string) =>
  request(() => {
    editor();
    const o = getDb().orders.find((x) => x.id === id) ?? notFound("Order");
    if (o.status !== "dispatched")
      throw new ApiError(
        "Only orders out for delivery can be late.",
        "conflict",
      );
    if (minutes < 5)
      throw new ApiError("Enter the delay in minutes (5 or more).", "invalid");
    const base = o.eta ?? "12:00";
    const m = Math.min(
      23 * 60 + 59,
      Number(base.slice(0, 2)) * 60 + Number(base.slice(3)) + minutes,
    );
    const eta = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    update("orders", id, {
      eta,
      wasEta: o.wasEta ?? base,
      delayNote: note.trim() || undefined,
    });
    audit({
      action: "update",
      entity: { type: "order", id },
      entityRef: o.ref,
      summary: `Delay of ${minutes} min reported on ${o.ref}`,
    });
    return { before: o, eta };
  });

export const setOrderNote = (id: string, note: string) =>
  request(() => {
    editor();
    if (note.length > 200)
      throw new ApiError("Keep the note under 200 characters.", "invalid");
    const o = getDb().orders.find((x) => x.id === id) ?? notFound("Order");
    update("orders", id, { note: note.trim() || undefined });
    audit({
      action: "update",
      entity: { type: "order", id },
      entityRef: o.ref,
      summary: `Note on ${o.ref}`,
    });
  });

/** Cancels an order that hasn't left: releases reserved stock and refunds what was paid (≤ 200,000). */
export const cancelOrder = (id: string, reason: string) =>
  request(() => {
    const user = editor();
    const db = getDb();
    const o = db.orders.find((x) => x.id === id) ?? notFound("Order");
    const block = moveBlocker(o, "cancelled");
    if (block) throw new ApiError(block, "conflict");
    if (!reason.trim())
      throw new ApiError("Add the reason for cancelling.", "invalid");
    const total = orderTotal(o);
    if (o.paymentStatus === "paid" && total > REFUND_THRESHOLD)
      throw new ApiError(
        `Refunds above ${fmt(REFUND_THRESHOLD)} RWF need Finance approval. Log a return for this order instead.`,
        "conflict",
      );
    const refundMethod: PaymentMethod | undefined =
      o.paymentStatus === "paid"
        ? o.paymentMethod === "cod"
          ? "cash"
          : o.paymentMethod === "invoice"
            ? "bank"
            : o.paymentMethod
        : undefined;
    const t = refundMethod
      ? tx(db, user, {
          amount: total,
          direction: "out",
          method: refundMethod,
          ledgerCode: LEDGER.salesReturns,
          description: `Refund – cancelled ${o.ref}`,
          counterparty: customerName(db, o.customerId),
          reference: o.ref,
          source: { type: "order", id },
        })
      : undefined;
    const released =
      o.reserved !== false ? o.lines.reduce((s, l) => s + l.qty, 0) : 0;
    mutate((d) => ({
      orders: d.orders.map((x) =>
        x.id === id
          ? {
              ...x,
              status: "cancelled" as const,
              note: `Cancelled: ${reason.trim()}`,
              ...(t && { paymentStatus: "refunded" as const }),
            }
          : x,
      ),
      // An unpaid order invoice is voided with the order (no AR left behind).
      ...(o.invoiceId && {
        invoices: d.invoices.map((i) =>
          i.id === o.invoiceId && i.status === "issued"
            ? {
                ...i,
                status: "void" as const,
                voidReason: `Order ${o.ref} cancelled: ${reason.trim()}`,
              }
            : i,
        ),
      }),
      ...(released && {
        stockMovements: [
          ...d.stockMovements,
          ...saleMoves(o, user, 1, "cancel"),
        ],
      }),
      ...(t && { transactions: [...d.transactions, t] }),
    }));
    audit({
      action: "update",
      entity: { type: "order", id },
      entityRef: o.ref,
      summary: `Cancelled ${o.ref}: ${reason.trim()}`,
      diff: { status: [o.status, "cancelled"] },
    });
    return { released, refunded: t ? total : 0 };
  });

export const sendPaymentLink = (id: string, phone: string) =>
  request(() => {
    editor();
    const o = getDb().orders.find((x) => x.id === id) ?? notFound("Order");
    const n = normalizeRwPhone(phone);
    if (!n)
      throw new ApiError(
        "Enter a valid MTN or Airtel number (07X XXX XXXX).",
        "invalid",
      );
    audit({
      action: "update",
      entity: { type: "order", id },
      entityRef: o.ref,
      summary: `Payment link for ${fmt(orderTotal(o))} RWF sent to ${n}`,
    });
    return { phone: n };
  });

// ── Purchases ─────────────────────────────────────────────────────────────

export const listPurchases = () =>
  request(() => {
    const user = authorize("ecommerce", "view");
    const db = getDb();
    const views = db.purchaseOrders.map((p) => poView(db, p));
    const open = views.filter(
      (v) =>
        v.po.status === "sent" ||
        v.po.status === "partially-received" ||
        v.po.status === "pending-approval",
    );
    const month = today().slice(0, 7);
    const receivedMonth = db.stockMovements.filter(
      (m) => m.source?.type === "purchase-order" && m.at.slice(0, 7) === month,
    );
    const poBills = db.bills
      .filter((b) => b.source?.type === "purchase-order")
      .sort((a, b) => b.billDate.localeCompare(a.billDate));
    return {
      orders: views,
      kpis: {
        open: open.length,
        openValue: open.reduce((s, v) => s + v.total - v.receivedValue, 0),
        awaiting: views.filter((v) => v.po.status === "pending-approval")
          .length,
        receivedUnits: receivedMonth.reduce((s, m) => s + m.qty, 0),
        receivedValue: receivedMonth.reduce(
          (s, m) =>
            s +
            m.qty *
              (db.purchaseOrders
                .find((p) => p.id === m.source!.id)
                ?.lines.find((l) => l.variantId === m.variantId)?.unitCost ??
                0),
          0,
        ),
        overdue: views.filter((v) => v.overdue).length,
        overdueValue: views
          .filter((v) => v.overdue)
          .reduce((s, v) => s + v.total - v.receivedValue, 0),
      },
      suppliers: db.suppliers.map((s) => ({
        supplier: s,
        stats: supplierStats(db, s.id),
      })),
      bills: poBills.map((b) => ({
        bill: b,
        po: db.purchaseOrders.find((p) => p.id === b.source!.id),
      })),
      seesCost: seesCost(user),
    };
  });

export const getPurchaseOrder = (ref: string) =>
  request(() => {
    authorize("ecommerce", "view");
    const db = getDb();
    const po =
      db.purchaseOrders.find((p) => p.ref === ref) ??
      notFound(`Purchase order ${ref}`);
    const view = poView(db, po);
    const stock = productStock(db);
    return {
      ...view,
      stock: view.items.map((i) =>
        stock.find((s) => s.product.id === i.product.id)!,
      ),
      approvals: db.approvals.filter(
        (a) => a.subject.type === "purchase-order" && a.subject.id === po.id,
      ),
      approverName: db.users.find((u) => u.id === po.approvedById)?.name,
    };
  });

export type PoInput = {
  supplierId: string;
  lines: { variantId: string; qty: number; unitCost: number }[];
  expectedAt?: string;
  submit?: boolean;
};
/**
 * New purchase order. Submitted POs within the requester's own approval limit go straight to the
 * supplier; larger ones (and anything from shop staff) follow the approval route.
 */
export const createPurchaseOrder = (input: PoInput) =>
  request(() => {
    const user = authorize("ecommerce", "create", DEPT);
    const db = getDb();
    const supplier =
      db.suppliers.find((s) => s.id === input.supplierId) ??
      notFound("Supplier");
    if (!input.lines.length)
      throw new ApiError("Add at least one product.", "invalid");
    for (const l of input.lines) {
      if (!Number.isInteger(l.qty) || l.qty < 1)
        throw new ApiError("Quantities must be 1 or more.", "invalid");
      if (!Number.isInteger(l.unitCost) || l.unitCost < 1)
        throw new ApiError(
          "Enter the unit cost (ex VAT) for every line.",
          "invalid",
        );
    }
    const amount = input.lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
    const expectedAt =
      input.expectedAt ?? addDays(today(), supplier.leadTimeDays ?? 7);
    const direct =
      input.submit !== false &&
      withinLimit(user.role, amount, user.approvalLimit);
    const route =
      input.submit === false || direct
        ? []
        : resolveApprovalRoute({
            subject: "purchase-order",
            amount,
            department: "ecommerce",
            requesterRole: user.role,
          }, getDb().approvalRules);
    const po: PurchaseOrder = {
      id: newId("po"),
      ref: nextRef(db.purchaseOrders, "PO"),
      createdAt: nowIso(),
      createdBy: user.id,
      supplierId: supplier.id,
      lines: input.lines.map((l) => ({ ...l, receivedQty: 0, damagedQty: 0 })),
      status:
        input.submit === false ? "draft" : direct ? "sent" : "pending-approval",
      orderedAt: today(),
      expectedAt,
      ...(direct && {
        approvedAt: nowIso(),
        approvedById: user.id,
        sentAt: nowIso(),
      }),
    };
    const units = input.lines.reduce((s, l) => s + l.qty, 0);
    mutate((d) => ({
      purchaseOrders: [...d.purchaseOrders, po],
      ...(route.length && {
        approvals: [
          ...d.approvals,
          ...approvalSteps(
            user,
            "purchase-order",
            po,
            `Restock – ${units} pcs from ${supplier.name}`,
            amount,
            route,
          ),
        ],
      }),
    }));
    audit({
      action: "create",
      entity: { type: "purchase-order", id: po.id },
      entityRef: po.ref,
      summary: `${po.ref} for ${fmt(amount)} RWF to ${supplier.name}`,
    });
    return { po, amount, route };
  });

export const submitPurchaseOrder = (id: string) =>
  request(() => {
    const user = authorize("ecommerce", "create", DEPT);
    const db = getDb();
    const po =
      db.purchaseOrders.find((p) => p.id === id) ?? notFound("Purchase order");
    if (po.status !== "draft")
      throw new ApiError("Only drafts can be submitted.", "conflict");
    const amount = poTotal(po);
    const direct = withinLimit(user.role, amount, user.approvalLimit);
    const route = direct
      ? []
      : resolveApprovalRoute({
          subject: "purchase-order",
          amount,
          department: "ecommerce",
          requesterRole: user.role,
        }, getDb().approvalRules);
    const supplier = db.suppliers.find((s) => s.id === po.supplierId)!;
    mutate((d) => ({
      purchaseOrders: d.purchaseOrders.map((p) =>
        p.id === id
          ? {
              ...p,
              status: direct
                ? ("sent" as const)
                : ("pending-approval" as const),
              ...(direct && {
                approvedAt: nowIso(),
                approvedById: user.id,
                sentAt: nowIso(),
              }),
            }
          : p,
      ),
      ...(route.length && {
        approvals: [
          ...d.approvals,
          ...approvalSteps(
            user,
            "purchase-order",
            po,
            `Restock – ${po.lines.reduce((s, l) => s + l.qty, 0)} pcs from ${supplier.name}`,
            amount,
            route,
          ),
        ],
      }),
    }));
    audit({
      action: "update",
      entity: { type: "purchase-order", id },
      entityRef: po.ref,
      summary: direct
        ? `Sent ${po.ref} to ${supplier.name}`
        : `Submitted ${po.ref} for approval`,
    });
    return { sent: direct, route };
  });

export const cancelPurchaseOrder = (id: string, reason: string) =>
  request(() => {
    editor();
    const db = getDb();
    const po =
      db.purchaseOrders.find((p) => p.id === id) ?? notFound("Purchase order");
    if (po.lines.some((l) => l.receivedQty > 0))
      throw new ApiError(
        "Goods were already received on this PO. Close it by receiving with back-order off.",
        "conflict",
      );
    if (po.status === "cancelled" || po.status === "received")
      throw new ApiError(`This PO is already ${po.status}.`, "conflict");
    mutate((d) => ({
      purchaseOrders: d.purchaseOrders.map((p) =>
        p.id === id
          ? { ...p, status: "cancelled" as const, cancelledAt: nowIso() }
          : p,
      ),
      approvals: d.approvals.map((a) =>
        a.subject.id === id && a.decision === "pending"
          ? { ...a, decision: "skipped" as const }
          : a,
      ),
    }));
    audit({
      action: "update",
      entity: { type: "purchase-order", id },
      entityRef: po.ref,
      summary: `Cancelled ${po.ref}${reason.trim() ? `: ${reason.trim()}` : ""}`,
    });
  });

export type ReceiveInput = {
  lines: { variantId: string; arrived: number; damaged: number }[];
  backOrder: boolean;
  supplierInvoiceNo: string;
  note?: string;
};
/**
 * Receives goods on a sent PO. Good units (arrived − damaged) go into stock; a supplier bill is
 * created for good units only (VAT 18% on net) so damaged ones are never paid for. With back-order
 * on, short units stay expected and the PO is partially received.
 */
export const receivePurchaseOrder = (id: string, input: ReceiveInput) =>
  request(() => {
    const user = editor();
    const db = getDb();
    const po =
      db.purchaseOrders.find((p) => p.id === id) ?? notFound("Purchase order");
    if (po.status !== "sent" && po.status !== "partially-received")
      throw new ApiError(
        po.status === "pending-approval"
          ? "This PO is still waiting for approval."
          : `A ${po.status} PO can't be received.`,
        "conflict",
      );
    for (const l of input.lines) {
      if (l.arrived < 0 || l.damaged < 0)
        throw new ApiError("Received can't be negative.", "invalid");
      if (l.damaged > l.arrived)
        throw new ApiError("Damaged can't exceed received.", "invalid");
    }
    if (input.lines.every((l) => l.arrived === 0))
      throw new ApiError(
        "Received 0 for all lines — nothing to confirm.",
        "invalid",
      );
    if (!input.supplierInvoiceNo.trim())
      throw new ApiError(
        "Enter the supplier invoice number to create the bill.",
        "invalid",
      );
    const over = input.lines.some((l) => {
      const pl = po.lines.find((x) => x.variantId === l.variantId)!;
      return l.arrived > pl.qty - pl.receivedQty - (pl.damagedQty ?? 0);
    });
    if (over && !input.note?.trim())
      throw new ApiError(
        "More arrived than ordered. Add a note to accept the over-delivery.",
        "invalid",
      );
    const lines = po.lines.map((pl) => {
      const r = input.lines.find((x) => x.variantId === pl.variantId) ?? {
        arrived: 0,
        damaged: 0,
      };
      return {
        ...pl,
        receivedQty: pl.receivedQty + r.arrived - r.damaged,
        damagedQty: (pl.damagedQty ?? 0) + r.damaged,
        good: r.arrived - r.damaged,
      };
    });
    // Damaged units arrived (credit note from the supplier), so they don't count as short.
    const complete = lines.every((l) => l.receivedQty + l.damagedQty >= l.qty);
    const status: PurchaseOrder["status"] =
      complete || !input.backOrder ? "received" : "partially-received";
    const supplier = db.suppliers.find((s) => s.id === po.supplierId)!;
    const amounts = receiptBill(
      lines.map((l) => ({ good: l.good, unitCost: l.unitCost })),
    );
    const added = lines.reduce((s, l) => s + l.good, 0);
    const bill: Bill | undefined =
      amounts.net > 0
        ? {
            id: newId("bill"),
            ref: nextRef(db.bills, "BILL"),
            createdAt: nowIso(),
            createdBy: user.id,
            supplierName: supplier.name,
            supplierId: supplier.id,
            supplierRef: input.supplierInvoiceNo.trim(),
            departmentId: "ecommerce",
            ledgerCode: LEDGER.purchases,
            description: `Stock received on ${po.ref}`,
            net: amounts.net,
            vat: amounts.vat,
            withholding: 0,
            billDate: today(),
            dueDate: addDays(today(), supplier.paymentTermsDays),
            status: "approved",
            source: { type: "purchase-order" as const, id: po.id },
          }
        : undefined;
    const damaged = input.lines.reduce((s, l) => s + l.damaged, 0);
    mutate((d) => ({
      purchaseOrders: d.purchaseOrders.map((p) =>
        p.id === id
          ? {
              ...p,
              status,
              receivedAt: today(),
              backOrder: input.backOrder,
              lines: lines.map((l) => ({ variantId: l.variantId, qty: l.qty, unitCost: l.unitCost, receivedQty: l.receivedQty, damagedQty: l.damagedQty })),
              billId: p.billId ?? bill?.id,
            }
          : p,
      ),
      stockMovements: [
        ...d.stockMovements,
        ...lines
          .filter((l) => l.good > 0)
          .map((l) => ({
            id: newId("sm"),
            variantId: l.variantId,
            qty: l.good,
            reason: "receive" as const,
            at: nowIso(),
            source: { type: "purchase-order" as const, id: po.id },
            byId: user.id,
            ...(input.note?.trim() && { note: input.note.trim() }),
          })),
      ],
      ...(bill && { bills: [...d.bills, bill] }),
    }));
    audit({
      action: "update",
      entity: { type: "purchase-order", id },
      entityRef: po.ref,
      summary: `Received ${added} units on ${po.ref}${damaged ? ` (${damaged} damaged, not billed)` : ""}`,
      diff: { status: [po.status, status] },
    });
    const short = lines.reduce(
      (s, l) => s + Math.max(0, l.qty - l.receivedQty - (l.damagedQty ?? 0)),
      0,
    );
    return { status, added, damaged, short, bill, total: amounts.total };
  });

export const reportSupplierProblem = (id: string, message: string) =>
  request(() => {
    editor();
    const db = getDb();
    const po =
      db.purchaseOrders.find((p) => p.id === id) ?? notFound("Purchase order");
    if (message.trim().length < 5)
      throw new ApiError("Describe the problem for the supplier.", "invalid");
    audit({
      action: "update",
      entity: { type: "purchase-order", id },
      entityRef: po.ref,
      summary: `Problem reported to supplier`,
      diff: { comment: [null, message.trim()] },
    });
    return { supplier: db.suppliers.find((s) => s.id === po.supplierId)!.name };
  });

// ── Suppliers ─────────────────────────────────────────────────────────────

export const listSuppliers = () =>
  request(() => {
    authorize("ecommerce", "view");
    const db = getDb();
    return db.suppliers.map((s) => ({
      supplier: s,
      stats: supplierStats(db, s.id),
    }));
  });
export const getSupplier = (slug: string) =>
  request(() => {
    const user = authorize("ecommerce", "view");
    const db = getDb();
    const s = db.suppliers.find((x) => x.slug === slug) ?? notFound("Supplier");
    return {
      supplier: s,
      stats: supplierStats(db, s.id),
      products: productStock(db).filter((p) => p.product.supplierId === s.id),
      orders: db.purchaseOrders
        .filter((p) => p.supplierId === s.id)
        .sort((a, b) => b.orderedAt.localeCompare(a.orderedAt))
        .map((p) => poView(db, p)),
      bills: db.bills
        .filter((b) => b.supplierId === s.id)
        .sort((a, b) => b.billDate.localeCompare(a.billDate)),
      seesCost: seesCost(user),
    };
  });

// ── Returns ───────────────────────────────────────────────────────────────

export const listReturns = () =>
  request(() => {
    authorize("ecommerce", "view");
    const db = getDb();
    return {
      returns: db.returns.map((r) => returnView(db, r)),
      month: returnsSummary(db, `${today().slice(0, 7)}-01`, today()),
    };
  });

export const getReturn = (ref: string) =>
  request(() => {
    const user = authorize("ecommerce", "view");
    const db = getDb();
    const r =
      db.returns.find((x) => x.ref === ref) ?? notFound(`Return ${ref}`);
    const view = returnView(db, r);
    const stock = productStock(db);
    return {
      ...view,
      stock: view.items.map((i) =>
        stock.find((s) => s.product.id === i.product.id)!,
      ),
      approvals: db.approvals.filter(
        (a) => a.subject.type === "refund" && a.subject.id === r.id,
      ),
      canComplete:
        withinLimit(user.role, REFUND_THRESHOLD) ||
        user.role === "department-manager",
      seesCost: seesCost(user),
    };
  });

/** Returnable lines of a delivered order (minus what earlier returns took). */
export const getReturnable = (orderRef: string) =>
  request(() => {
    authorize("ecommerce", "view");
    const db = getDb();
    const o =
      db.orders.find((x) => x.ref === orderRef) ??
      notFound(`Order ${orderRef}`);
    const taken = new Map<string, number>();
    for (const r of db.returns)
      if (r.orderId === o.id && r.status !== "rejected")
        for (const l of r.lines)
          taken.set(l.orderLineId, (taken.get(l.orderLineId) ?? 0) + l.qty);
    return {
      order: o,
      items: orderItems(db, o).map((i) => ({
        ...i,
        left: i.line.qty - (taken.get(i.line.id) ?? 0),
      })),
    };
  });

export const createReturn = (
  orderId: string,
  lines: { orderLineId: string; qty: number }[],
  reason: Return["reason"],
  note?: string,
) =>
  request(() => {
    const user = authorize("ecommerce", "create", DEPT);
    const db = getDb();
    const o = db.orders.find((x) => x.id === orderId) ?? notFound("Order");
    if (o.status !== "delivered" && o.status !== "returned")
      throw new ApiError(
        "Only delivered orders can be returned. Cancel open orders instead.",
        "conflict",
      );
    const chosen = lines.filter((l) => l.qty > 0);
    if (!chosen.length)
      throw new ApiError("Choose at least one item to return.", "invalid");
    for (const l of chosen) {
      const line =
        o.lines.find((x) => x.id === l.orderLineId) ?? notFound("Order line");
      if (l.qty > line.qty)
        throw new ApiError(`You can return at most ${line.qty}.`, "invalid");
    }
    const value = chosen.reduce((s, l) => {
      const line = o.lines.find((x) => x.id === l.orderLineId)!;
      return s + Math.round((lineTotal(line) * l.qty) / line.qty);
    }, 0);
    const r: Return = {
      id: newId("ret"),
      ref: nextRef(db.returns, "RET"),
      createdAt: nowIso(),
      createdBy: user.id,
      orderId,
      lines: chosen,
      reason,
      status: "requested",
      refundAmount: value,
      restock: reason === "changed-mind" || reason === "wrong-item",
      requestedAt: nowIso(),
      note: note?.trim() || undefined,
    };
    insert("returns", r);
    audit({
      action: "create",
      entity: { type: "return", id: r.id },
      entityRef: r.ref,
      summary: `Return requested for ${o.ref}`,
    });
    return r;
  });

export const approveReturn = (id: string) =>
  request(() => {
    editor();
    const r = getDb().returns.find((x) => x.id === id) ?? notFound("Return");
    if (r.status !== "requested")
      throw new ApiError("This return isn't waiting for approval.", "conflict");
    update("returns", id, { status: "approved", approvedAt: nowIso() });
    audit({
      action: "approve",
      entity: { type: "return", id },
      entityRef: r.ref,
      summary: `Approved return ${r.ref}`,
    });
  });

export const receiveReturn = (id: string, receivedBy: string) =>
  request(() => {
    editor();
    const r = getDb().returns.find((x) => x.id === id) ?? notFound("Return");
    if (r.status !== "approved" && r.status !== "requested")
      throw new ApiError("This return was already received.", "conflict");
    update("returns", id, {
      status: "received",
      receivedAt: nowIso(),
      receivedBy: receivedBy.trim() || undefined,
      ...(r.status === "requested" && { approvedAt: nowIso() }),
    });
    audit({
      action: "update",
      entity: { type: "return", id },
      entityRef: r.ref,
      summary: `Received the items for ${r.ref}`,
    });
  });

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

/** Stock and money effects of an inspected return (also run when a big refund gets approved). */
function finalizeReturn(d: DB, r: Return, user: User): Partial<DB> {
  const o = d.orders.find((x) => x.id === r.orderId)!;
  const moves: StockMovement[] = [];
  const adjustments: StockAdjustment[] = [];
  for (const l of r.lines) {
    const line = o.lines.find((x) => x.id === l.orderLineId)!;
    const variantId = line.variantId;
    moves.push({
      id: newId("sm"),
      variantId,
      qty: l.qty,
      reason: "return",
      at: nowIso(),
      source: { type: "return", id: r.id },
      byId: user.id,
    });
    if (l.action === "write-off") {
      const cost =
        d.products.find(
          (p) => p.id === d.variants.find((v) => v.id === variantId)!.productId,
        )!.cost * l.qty;
      const adj: StockAdjustment = {
        id: newId("adj"),
        ref: nextRef([...d.stockAdjustments, ...adjustments], "ADJ"),
        createdAt: nowIso(),
        createdBy: user.id,
        variantId,
        mode: "remove",
        delta: -l.qty,
        reason: "damaged",
        note: `Written off from ${r.ref}`,
        cost,
        status: "posted",
      };
      adjustments.push(adj);
      moves.push({
        id: newId("sm"),
        variantId,
        qty: -l.qty,
        reason: "write-off",
        at: nowIso(),
        source: { type: "adjustment", id: adj.id },
        byId: user.id,
        note: adj.note,
      });
    }
  }
  const paid = orderTotal(o);
  const refunded =
    d.returns
      .filter(
        (x) => x.orderId === o.id && x.status === "refunded" && x.id !== r.id,
      )
      .reduce((s, x) => s + x.refundAmount, 0) + r.refundAmount;
  const allBack = o.lines.every(
    (ol) =>
      d.returns
        .filter(
          (x) =>
            x.orderId === o.id && (x.status === "refunded" || x.id === r.id),
        )
        .reduce(
          (s, x) =>
            s + (x.lines.find((y) => y.orderLineId === ol.id)?.qty ?? 0),
          0,
        ) >= ol.qty,
  );
  const t =
    r.refundType !== "store-credit" && r.refundAmount > 0
      ? tx(d, user, {
          amount: r.refundAmount,
          direction: "out",
          method: r.refundMethod ?? "cash",
          ledgerCode: LEDGER.salesReturns,
          description: `Refund ${r.ref} for ${o.ref}`,
          counterparty: customerName(d, o.customerId),
          reference: r.ref,
          source: { type: "return", id: r.id },
        })
      : undefined;
  return {
    returns: d.returns.map((x) =>
      x.id === r.id
        ? {
            ...r,
            status: "refunded" as const,
            refundedAt: nowIso(),
            restock: r.lines.some((l) => l.action === "restock"),
          }
        : x,
    ),
    orders: d.orders.map((x) =>
      x.id === o.id
        ? {
            ...x,
            ...(allBack && { status: "returned" as const }),
            paymentStatus:
              refunded >= paid
                ? ("refunded" as const)
                : ("partially-refunded" as const),
          }
        : x,
    ),
    stockMovements: [...d.stockMovements, ...moves],
    stockAdjustments: [...d.stockAdjustments, ...adjustments],
    ...(t && { transactions: [...d.transactions, t] }),
  };
}

/**
 * Inspect & refund: per-line condition and restock / write-off, refund amount and method. Refunds
 * above 200,000 RWF go to approval and nothing moves until approved. MoMo payouts to numbers
 * ending in 0 fail (demo: unregistered recipient).
 */
export const completeReturn = (id: string, input: InspectInput) =>
  request(() => {
    const user = editor();
    const db = getDb();
    const r = db.returns.find((x) => x.id === id) ?? notFound("Return");
    if (r.status !== "received" && r.status !== "approved")
      throw new ApiError(
        r.status === "requested"
          ? "Receive the items before inspecting them."
          : `This return is already ${r.status}.`,
        "conflict",
      );
    const o = db.orders.find((x) => x.id === r.orderId)!;
    if (
      input.lines.length !== r.lines.length ||
      input.lines.some((l) => !l.condition)
    )
      throw new ApiError("Choose a condition for every item.", "invalid");
    const paid = orderTotal(o);
    if (input.amount < 0 || !Number.isInteger(input.amount))
      throw new ApiError("Enter the refund in whole RWF.", "invalid");
    if (input.amount > paid)
      throw new ApiError(
        `Refund can't exceed ${fmt(paid)} RWF paid on this order.`,
        "invalid",
      );
    if (input.refundType === "partial" && !input.reason?.trim())
      throw new ApiError("Enter a reason for a partial refund.", "invalid");
    if (input.refundType !== "store-credit" && !input.method)
      throw new ApiError("Choose how to refund.", "invalid");
    if (input.method === "momo" || input.method === "airtel") {
      const n = normalizeRwPhone(input.to ?? "");
      if (!n) throw new ApiError("Enter a valid MoMo number.", "invalid");
      if (n.replace(/\D/g, "").endsWith("0"))
        throw new ApiError(
          "MoMo payout failed: recipient number not registered. Try bank or cash.",
          "network",
        );
    }
    const next: Return = {
      ...r,
      lines: r.lines.map((l) => {
        const i = input.lines.find((x) => x.orderLineId === l.orderLineId)!;
        return {
          ...l,
          condition: i.condition,
          action: i.action,
          refund: i.refund,
        };
      }),
      refundAmount: input.amount,
      refundType: input.refundType,
      refundMethod: input.method,
      refundTo: input.to,
      refundDelivery: input.refundDelivery,
    };
    const needsApproval = input.amount > REFUND_THRESHOLD;
    if (needsApproval) {
      mutate((d) => ({
        returns: d.returns.map((x) =>
          x.id === id ? { ...next, status: "awaiting-approval" as const } : x,
        ),
        approvals: [
          ...d.approvals,
          ...approvalSteps(
            user,
            "refund",
            r,
            `Customer refund – ${o.ref}`,
            input.amount,
          ),
        ],
      }));
      audit({
        action: "update",
        entity: { type: "return", id },
        entityRef: r.ref,
        summary: `Refund of ${fmt(input.amount)} RWF sent for approval`,
      });
      return { pending: true as const, amount: input.amount };
    }
    mutate(
      (d) => finalizeReturn(d, next, user) as Partial<Pick<DB, "returns">>,
    );
    const restocked = next.lines
      .filter((l) => l.action === "restock")
      .reduce((s, l) => s + l.qty, 0);
    const writtenOff = next.lines
      .filter((l) => l.action === "write-off")
      .reduce((s, l) => s + l.qty, 0);
    audit({
      action: "update",
      entity: { type: "return", id },
      entityRef: r.ref,
      summary: `Refunded ${fmt(input.amount)} RWF on ${r.ref} · restocked ${restocked}, wrote off ${writtenOff}`,
    });
    return {
      pending: false as const,
      amount: input.amount,
      restocked,
      writtenOff,
    };
  });

export const rejectReturn = (id: string, reason: string) =>
  request(() => {
    editor();
    const r = getDb().returns.find((x) => x.id === id) ?? notFound("Return");
    if (r.status === "refunded" || r.status === "rejected")
      throw new ApiError(`This return is already ${r.status}.`, "conflict");
    if (!reason.trim())
      throw new ApiError("Rejection reason is required.", "invalid");
    mutate((d) => ({
      returns: d.returns.map((x) =>
        x.id === id
          ? { ...x, status: "rejected" as const, rejectReason: reason.trim() }
          : x,
      ),
      approvals: d.approvals.map((a) =>
        a.subject.id === id && a.decision === "pending"
          ? { ...a, decision: "skipped" as const }
          : a,
      ),
    }));
    audit({
      action: "reject",
      entity: { type: "return", id },
      entityRef: r.ref,
      summary: `Rejected return ${r.ref}: ${reason.trim()}`,
    });
  });

// ── Approval effects ──────────────────────────────────────────────────────

/**
 * Runs inside operationsApi.decideApproval once the last step is decided: applies approved
 * write-offs (stock moves now), big refunds (stock + money), staff price changes and PO approvals.
 */
export function applyEcommerceApproval(
  a: Approval,
  outcome: "approved" | "rejected" | "changes-requested",
) {
  const user = actor();
  const id = a.subject.id;
  if (a.subject.type === "stock-write-off") {
    const adj = getDb().stockAdjustments.find((x) => x.id === id);
    if (!adj || adj.status !== "pending-approval") return;
    mutate((d) => ({
      stockAdjustments: d.stockAdjustments.map((x) =>
        x.id === id
          ? {
              ...x,
              status:
                outcome === "approved"
                  ? ("posted" as const)
                  : ("rejected" as const),
            }
          : x,
      ),
      ...(outcome === "approved" && {
        stockMovements: [
          ...d.stockMovements,
          {
            id: newId("sm"),
            variantId: adj.variantId,
            qty: adj.delta,
            reason: "write-off" as const,
            at: nowIso(),
            source: { type: "adjustment", id },
            byId: adj.createdBy,
            note: adj.note,
          },
        ],
      }),
    }));
  }
  if (a.subject.type === "refund") {
    const r = getDb().returns.find((x) => x.id === id);
    if (!r || r.status !== "awaiting-approval") return;
    if (outcome === "approved")
      mutate((d) => finalizeReturn(d, r, user) as Partial<Pick<DB, "returns">>);
    else update("returns", id, { status: "received" });
  }
  if (a.subject.type === "price-change") {
    const p = getDb().products.find((x) => x.id === id);
    if (!p?.pendingPrice) return;
    update("products", id, {
      ...(outcome === "approved" && { price: p.pendingPrice }),
      pendingPrice: undefined,
    });
  }
  if (a.subject.type === "purchase-order" && outcome === "approved")
    update("purchaseOrders", id, {
      approvedAt: nowIso(),
      approvedById: user.id,
      sentAt: nowIso(),
    });
}


// ── Server-style list pages (filter, sort, cursor), as `/orders`, `/products`… answer in api mode ──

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
export const pageOrders = async (p: ListQuery) => {
  const all = await listOrders();
  const base = all.filter(
    (v) =>
      picked(p.payment, v.order.paymentStatus === "paid" ? "paid" : v.order.paymentMethod === "cod" ? "cod" : "unpaid") &&
      picked(p.area, v.order.deliveryArea) &&
      picked(p.rider, v.order.riderName ?? "") &&
      matches(p.q, v.order.ref, v.customer?.name ?? "", v.customer?.contact.phone ?? "", v.order.deliveryArea),
  );
  const rows = base.filter(
    (v) =>
      (!p.status || v.order.status === p.status || (p.status === "cancelled" && v.order.status === "returned")) &&
      (!p.board || (v.order.status !== "cancelled" && v.order.status !== "returned" && (v.order.status !== "delivered" || v.order.deliveredAt?.slice(0, 10) === today()))),
  );
  return {
    ...paged(rows, p, { ref: (v) => v.order.ref, customer: (v) => v.customer?.name ?? "", items: (v) => v.units, total: (v) => v.total }, "-ref"),
    counts: tally(base, (v) => v.order.status),
    areas: [...new Set(all.map((v) => v.order.deliveryArea).filter(Boolean))].sort(),
    summary: {
      all: all.length,
      pending: all.filter((v) => v.order.status === "pending").length,
      dispatched: all.filter((v) => v.order.status === "dispatched").length,
      delayed: all.filter((v) => v.delayed).length,
    },
  };
};

export const pageSuppliers = async (p: ListQuery) => {
  const rows = (await listSuppliers()).filter((r) => matches(p.q, r.supplier.name, r.supplier.tin));
  return paged(rows, p, { name: (r) => r.supplier.name, terms: (r) => r.supplier.paymentTermsDays, leadTime: (r) => r.supplier.leadTimeDays ?? 0 }, "name");
};
export const pageCustomers = async (p: ListQuery) => {
  const all = await listCustomers();
  const rows = all.filter((r) => matches(p.q, r.customer.name, r.customer.contact.phone ?? "", r.customer.address));
  return {
    ...paged(rows, p, { name: (r) => r.customer.name, orders: (r) => r.stats.orders, spent: (r) => r.stats.spent, unpaid: (r) => r.stats.unpaid, last: (r) => r.stats.lastOrder ?? "" }, "-spent"),
    summary: { all: all.length, returning: all.filter((r) => r.stats.orders > 1).length, spent: all.reduce((s, r) => s + r.stats.spent, 0) },
  };
};

export const pageProducts = async (p: ListQuery) => {
  const all = await listProducts();
  const base = all.filter(
    (r) => matches(p.q, r.product.name, r.product.sku, r.product.barcode ?? "") && picked(p.stock, r.state) && picked(p.supplier, r.product.supplierId),
  );
  const active = all.filter((r) => r.product.status !== "archived");
  const live = base.filter((r) => r.product.status !== "archived");
  const rows = p.category === "archived" ? base.filter((r) => r.product.status === "archived") : live.filter((r) => !p.category || r.product.category === p.category);
  const seen = all.some((r) => r.cost !== undefined);
  return {
    ...paged(rows, p, { name: (r) => r.product.name, price: (r) => r.product.price, margin: (r) => marginOf(r.product).pct, stock: (r) => r.available, sold: (r) => r.sold }, "-sold"),
    counts: { ...tally(live, (r) => r.product.category), archived: base.length - live.length } as Record<string, number>,
    summary: {
      active: active.length,
      low: active.filter((r) => r.state === "low").length,
      out: active.filter((r) => r.state === "out").length,
      categories: new Set(active.map((r) => r.product.category)).size,
    },
    seesCost: seen,
  };
};

export const pageReturns = async (p: ListQuery) => {
  const d = await listReturns();
  const base = d.returns.filter((v) => matches(p.q, v.ret.ref, v.order.ref, v.customer?.name ?? "", ...v.items.map((i) => i.product.name)));
  const review = (s: string) => s === "received" || s === "approved";
  const rows = base.filter((v) => !p.status || (p.status === "review" ? review(v.ret.status) : v.ret.status === p.status));
  const counts = tally(base, (v) => v.ret.status);
  counts.review = base.filter((v) => review(v.ret.status)).length;
  return {
    ...paged(rows, p, { ref: (v) => v.ret.ref, order: (v) => v.order.ref, customer: (v) => v.customer?.name ?? "", value: (v) => v.value, status: (v) => v.ret.status }, "-ref"),
    counts,
    waiting: d.returns.filter((v) => review(v.ret.status)).length,
    month: d.month,
  };
};

export const pagePurchases = async (p: ListQuery) => {
  const d = await listPurchases();
  const base = d.orders.filter(
    (v) => picked(p.supplier, v.po.supplierId) && matches(p.q, v.po.ref, v.supplier?.name ?? "", ...v.items.map((i) => i.product.name)),
  );
  const rows = base.filter((v) => !p.status || v.po.status === p.status);
  return {
    ...paged(rows, p, { ref: (v) => v.po.ref, supplier: (v) => v.supplier?.name ?? "", total: (v) => v.total, expected: (v) => v.po.expectedAt, status: (v) => v.po.status }, "-ref"),
    counts: tally(base, (v) => v.po.status),
    kpis: d.kpis,
    suppliers: d.suppliers.map(({ supplier }) => ({ supplier })),
    bills: d.bills.filter((b) => picked(p.supplier, b.po?.supplierId ?? "")),
    seesCost: d.seesCost,
  };
};

export const pageInventory = async (p: { tab?: string; q?: string; category?: string; supplier?: string; sort?: string; cursor?: string; limit?: number }) => {
  const d = await getInventory();
  const active = d.rows.filter((r) => r.product.status === "active");
  const base = active.filter(
    (r) => matches(p.q, r.product.name, r.product.sku, r.product.barcode ?? "") && picked(p.category, r.product.category) && picked(p.supplier, r.product.supplierId),
  );
  const inTab = (r: (typeof active)[number], t: string) =>
    t === "low" ? r.state === "low" : t === "out" ? r.state === "out" : t === "overstock" ? r.onHand > (r.product.maxStock ?? r.product.lowStockAt * 4) : true;
  const page = paged(
    base.filter((r) => inTab(r, p.tab ?? "all")),
    p,
    { gap: (r) => r.available - r.product.lowStockAt, name: (r) => r.product.name, onHand: (r) => r.onHand, reserved: (r) => r.reserved, stock: (r) => r.available, incoming: (r) => r.incoming, value: (r) => r.value ?? 0 },
    "gap",
  );
  return {
    ...page,
    counts: Object.fromEntries(["all", "low", "out", "overstock"].map((t) => [t, base.filter((r) => inTab(r, t)).length])),
    active: active.length,
    kpis: d.kpis,
    recent: d.recent,
    pending: d.pending,
    seesCost: d.seesCost,
  };
};
