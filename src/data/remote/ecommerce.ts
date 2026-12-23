/** Server implementation of `data/contracts/ecommerce.ts`. See docs/integration-B0.md. */
import type { Customer, Product, StockMovement, Supplier } from "../../domain/index.ts";
import type * as contract from "../contracts/ecommerce.ts";
import { http, newKey } from "../http/client.ts";
import { ifMatch as ifSeen } from "../http/versions.ts";
import { movementLabel } from "../selectors/ecommerce.ts";
import { getInvoice } from "./finance.ts";
import { wire } from "./finance-wire.ts";
import { all, allowed } from "./pages.ts";

// Constants and synchronous helpers.
export { seesCost, ORDER_INVOICE_DAYS } from "../rules/ecommerce.ts";

// Server rows before mapping to the app's shapes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = any;

const MONEY = new Set(
  (
    "price cost pendingPrice unitPrice unitCost discount deliveryFee total vat value net withholding amount refundAmount refund " +
    "sales cogs gross spend average refunds refunded spent unpaid owed openValue overdueValue receivedValue writeOffs reorderValue revenue revenue30 lastCost"
  ).split(" "),
);
const read = (v: unknown): Row => wire(v, "", MONEY);
const enc = encodeURIComponent;
const get = async (url: string, params?: object) => read((await http.get(url, { params })).data);
/** Commands: one Idempotency-Key per user action (ignored by routes that don't need it). */
const post = async (url: string, body: object = {}, config?: { headers?: Record<string, string> }) => read((await http.post(url, body, { idempotencyKey: newKey(), ...config })).data);
const rows = async (url: string, params: Record<string, unknown> = {}) => (await all<Row>(url, params)).map(read);
/** Money goes out as digit strings. */
const str = (n: number | undefined) => (n === undefined ? undefined : String(n));

// The screens pass record ids; the server's routes take refs and SKUs, learnt from what was read.
const refs = new Map<string, string>();
const remember = <T extends { id: string }>(row: T, ref: string) => (refs.set(row.id, ref), row);
const refOf = (id: string) => enc(refs.get(id) ?? id);
/** Draft versions by ref, for If-Match. */
const versions = new Map<string, number>();
const ifMatch = (version: number | undefined) => (version === undefined ? {} : { headers: { "If-Match": String(version) } });

/* ───────────── Mappers ───────────── */

const toProduct = (p: Row): Product => remember({ image: "", ...p }, p.sku);
const toCustomer = ({ phone, email, ...c }: Row): Customer => ({ address: "", ...c, contact: { ...(phone && { phone }), ...(email && { email }) } });
const toSupplier = (s: Row): Supplier => ({ ...s, contact: s.contact ?? {} });
const toStock = (s: Row) => ({ ...s, product: toProduct(s.product) });
/** Just what thumbnails and links read off a product on an order, PO or return line. */
const lineProduct = (i: Row) => ({ id: i.productId, name: i.productName, category: i.category, image: i.image ?? "", sku: i.sku, cost: i.cost }) as unknown as Product;

function toOrder(order: Row, items: Row[] = []) {
  remember(order, order.ref);
  return { ...order, customerId: order.customerId ?? "", lines: items.map((i) => i.line) };
}
const toOrderView = (v: Row) => ({ ...v, order: toOrder(v.order, v.items), customer: v.customer && toCustomer(v.customer), returns: v.returns ?? [] });
const orderItems = (items: Row[]) => items.map((i) => ({ ...i, product: lineProduct(i), variantLabel: i.variantLabel ?? "" }));

function toPo(v: Row) {
  remember(v.po, v.po.ref);
  return {
    ...v,
    po: { ...v.po, lines: v.items.map((i: Row) => i.line) },
    supplier: v.supplier && toSupplier(v.supplier),
    items: v.items.map((i: Row) => ({ line: i.line, product: lineProduct(i), sku: i.sku })),
    bills: v.bills ?? [],
    lastReceived: v.po.receivedAt as string | undefined,
  };
}

function toReturn(v: Row) {
  remember(v.ret, v.ret.ref);
  return {
    ...v,
    ret: { ...v.ret, lines: v.items.map((i: Row) => i.line) },
    order: toOrder(v.order),
    customer: v.customer && toCustomer(v.customer),
    items: v.items.map((i: Row) => ({ rl: i.line, line: i.line, product: lineProduct(i), sku: i.sku, value: i.value })),
  };
}

function toMovement({ movement: { sourceType, sourceId, ...m }, ref, adjustReason, ...rest }: Row) {
  const movement: StockMovement = { ...m, source: sourceType && { type: sourceType, id: sourceId } };
  // The label rules live in the selector; hand it the one source record the server already resolved.
  const source = [{ id: sourceId, ref, reason: adjustReason }] as Row;
  return { ...rest, movement, ...movementLabel({ orders: source, purchaseOrders: source, returns: source, stockAdjustments: ref ? source : [] }, movement) };
}

/* ───────────── Overview and list pages ───────────── */

export const getOverview: typeof contract.getOverview = async (from, to) => {
  const d = await get("/shop/overview", { from, to });
  return {
    ...d,
    deliveries: d.deliveries.map(toOrderView).sort((a: Row, b: Row) => b.order.placedAt.localeCompare(a.order.placedAt)),
    best: d.best.map((b: Row) => ({ ...b, product: toProduct(b.product) })),
    alerts: d.alerts.map((a: Row) => ({ ...toStock(a), variantId: a.variants[0]?.id })),
    returns: { ...d.returns, pending: d.returns.pending.map((r: Row) => remember(r, r.ref)) },
  };
};

export const pageOrders: typeof contract.pageOrders = async (p) => {
  const d = await get("/orders", p);
  return { ...d, nextCursor: d.nextCursor ?? null, items: d.items.map(toOrderView) };
};
const toCustomerRow = (r: Row) => ({ ...r, customer: toCustomer(r.customer) });
export const pageCustomers: typeof contract.pageCustomers = async (p) => {
  const d = await get("/customers", p);
  return { ...d, nextCursor: d.nextCursor ?? null, items: d.items.map(toCustomerRow) };
};
const toProductRow = (r: Row) => ({ ...toStock(r), cost: r.product.cost });
export const pageProducts: typeof contract.pageProducts = async (p) => {
  const d = await get("/products", p);
  return { ...d, nextCursor: d.nextCursor ?? null, items: d.items.map(toProductRow) };
};
export const pageReturns: typeof contract.pageReturns = async (p) => {
  const { summary, ...d } = await get("/returns", p);
  return { ...d, nextCursor: d.nextCursor ?? null, items: d.items.map(toReturn), month: { ...summary, pending: [] } };
};
export const pagePurchases: typeof contract.pagePurchases = async (p) => {
  const d = await get("/purchase-orders", p);
  return {
    ...d,
    nextCursor: d.nextCursor ?? null,
    items: d.items.map(toPo),
    suppliers: d.suppliers.map((s: Row) => ({ supplier: toSupplier(s) })),
    bills: d.bills,
  };
};

/* ───────────── Catalogue and stock ───────────── */

export const listProducts: typeof contract.listProducts = async () =>
  (await Promise.all([rows("/products", { status: "active" }), rows("/products", { status: "archived" })])).flat().map(toProductRow);

export const getProduct: typeof contract.getProduct = async (sku) => {
  const d = await get(`/products/${enc(sku)}`);
  const product = toProduct(d.product);
  return {
    ...d,
    product,
    stock: { ...d, product },
    variants: d.variants.map(({ available, ...variant }: Row) => ({ variant, available })),
    movements: d.movements.map(toMovement),
    supplier: d.supplierRecord && toSupplier(d.supplierRecord),
  };
};

const productBody = ({ price, cost, ...rest }: Partial<contract.ProductInput>) => ({ ...rest, price: price ? String(price) : undefined, cost: cost ? String(cost) : undefined });

export const createProduct: typeof contract.createProduct = async (input) => toProduct(await post("/products", productBody(input)));

export const updateProduct: typeof contract.updateProduct = async (id, patch, version) => {
  const d = read((await http.patch(`/products/${refOf(id)}`, productBody(patch), ifMatch(version))).data);
  return { pendingPrice: d.pendingApproval, before: toProduct(d.product) };
};

export const restoreProduct: typeof contract.restoreProduct = async (before) => {
  await post(`/products/${enc(before.sku)}/undo`);
};
export const setProductArchived: typeof contract.setProductArchived = async (id, archived) => toProduct(await post(`/products/${refOf(id)}/archive`, { archived }));
export const duplicateProduct: typeof contract.duplicateProduct = async (id) => toProduct(await post(`/products/${refOf(id)}/duplicate`));

export const getInventory: typeof contract.getInventory = async () => {
  // shortcut: KPIs and tabs need the whole catalogue, so every page is read; page the table past a few thousand products.
  const first = await get("/inventory", { limit: 100 });
  const items: Row[] = first.items;
  for (let cursor = first.nextCursor; cursor; ) {
    const next = await get("/inventory", { limit: 100, cursor });
    items.push(...next.items);
    cursor = next.nextCursor;
  }
  return {
    rows: items.map((s) => ({ ...toStock(s), variantId: s.variants[0]?.id })),
    kpis: first.kpis,
    recent: first.recent.map(toMovement),
    pending: first.pending,
    seesCost: first.seesCost,
  };
};

export const pageInventory: typeof contract.pageInventory = async (p) => {
  const d = await get("/inventory", p);
  return {
    ...d,
    nextCursor: d.nextCursor ?? null,
    items: d.items.map((s: Row) => ({ ...toStock(s), variantId: s.variants[0]?.id })),
    recent: d.recent.map(toMovement),
  };
};

export const adjustStock: typeof contract.adjustStock = async (input) => {
  const d = await post("/stock-adjustments", input);
  remember(d.adjustment, d.adjustment.ref);
  return d;
};
export const undoAdjustment: typeof contract.undoAdjustment = async (id) => {
  await post(`/stock-adjustments/${refOf(id)}/reverse`);
};

/* ───────────── Customers ───────────── */

export const listCustomers: typeof contract.listCustomers = async () => (await rows("/customers", { sort: "name" })).map(toCustomerRow);

export const getCustomer: typeof contract.getCustomer = async (slug) => {
  const d = await get(`/customers/${enc(slug)}`);
  return {
    ...d,
    customer: toCustomer(d.customer),
    orders: d.orders.map(toOrderView),
    returns: d.returns.map((r: Row) => ({ ret: r, value: r.refundAmount })),
  };
};

export const createCustomer: typeof contract.createCustomer = async ({ name, phone, area, tin, prefers }) =>
  toCustomer(await post("/customers", { name, phone: phone || undefined, area: area || undefined, tin: tin || undefined, prefers }));

/* ───────────── Orders ───────────── */

export const listOrders: typeof contract.listOrders = async () => (await rows("/orders")).map(toOrderView);

export const getOrder: typeof contract.getOrder = async (ref) => {
  const d = await get(`/orders/${enc(ref)}`);
  // The printable invoice needs Finance's lines; a role without Finance access prints the receipt.
  const invoice = d.invoice ? await allowed(getInvoice(d.invoice.ref).then((r) => r.invoice), undefined) : undefined;
  return { ...toOrderView(d), items: orderItems(d.items), invoice };
};

export const createDraftOrder: typeof contract.createDraftOrder = async () => toOrder(await post("/orders"));

let saving: Promise<unknown> = Promise.resolve();
export const saveDraft: typeof contract.saveDraft = (ref, patch) => {
  const { customerId, lines, deliveryFee, discount, ...rest } = patch;
  const body = {
    ...rest,
    ...(customerId !== undefined && { customerId: customerId || null }),
    lines: lines?.map((l) => ({ variantId: l.variantId, qty: l.qty, discount: String(l.discount) })),
    deliveryFee: str(deliveryFee),
    discount: str(discount),
  };
  // One autosave at a time, so each sends the version the last one produced.
  const next = saving.then(async () => {
    const { data } = await http.patch(`/orders/${enc(ref)}/draft`, body, ifMatch(versions.get(ref)));
    versions.set(ref, data.order.version);
    return { savedAt: new Date().toISOString() };
  });
  saving = next.catch(() => {});
  return next;
};

export const getDraft: typeof contract.getDraft = async (ref) => {
  const d = await get(`/orders/${enc(ref)}/draft`);
  versions.set(ref, d.order.version);
  const v = toOrderView(d);
  return { order: v.order, customer: v.customer, stats: d.stats, seesCost: d.seesCost };
};

export const listSellable: typeof contract.listSellable = async () => {
  const [d, customers] = await Promise.all([get("/orders/sellable"), rows("/customers", { sort: "name" })]);
  return {
    items: d.items.map((i: Row) => ({ ...i, product: toProduct(i.product) })),
    customers: customers.map((r) => ({ customer: toCustomer(r.customer), orders: r.stats.orders })),
    seesCost: d.seesCost,
  };
};

export const discardDraft: typeof contract.discardDraft = async (ref) => {
  await http.delete(`/orders/${enc(ref)}`);
};

export const placeOrder: typeof contract.placeOrder = async (ref, mode, payment) => {
  await saving;
  const d = await post(`/orders/${enc(ref)}/place`, {
    mode,
    payment: mode === "pay-now" && payment ? { method: payment.method, reference: payment.reference, payerPhone: payment.phone } : undefined,
  });
  return { ...d, order: toOrder(d.order) };
};

export const setOrderStatus: typeof contract.setOrderStatus = async (id, status) => {
  const d = await post(`/orders/${refOf(id)}/status`, { status }, ifSeen(id));
  const order = toOrder(d.order);
  // `before` only names the order: the server keeps what Undo restores.
  return { before: order, order, movedStock: d.movedStock };
};

export const restoreOrder: typeof contract.restoreOrder = async (before) => {
  await post(`/orders/${enc(before.ref)}/undo`);
};

export const collectPayment: typeof contract.collectPayment = async (id, input) => {
  const d = await post(`/orders/${refOf(id)}/payments`, { method: input.method, reference: input.reference, payerPhone: input.phone, amount: String(input.amount) });
  return { order: toOrder(d.order), amount: d.amount };
};

export const assignRider: typeof contract.assignRider = async (id, riderName, eta) => ({
  before: toOrder(await post(`/orders/${refOf(id)}/rider`, { riderName, eta: eta || undefined }, ifSeen(id))),
});

export const reportDelay: typeof contract.reportDelay = async (id, minutes, note) => {
  const order = toOrder(await post(`/orders/${refOf(id)}/delay`, { minutes, note }, ifSeen(id)));
  return { before: order, eta: order.eta };
};

export const setOrderNote: typeof contract.setOrderNote = async (id, note) => {
  await http.put(`/orders/${refOf(id)}/note`, { note }, ifSeen(id));
};
export const cancelOrder: typeof contract.cancelOrder = async (id, reason) => post(`/orders/${refOf(id)}/cancel`, { reason });
export const sendPaymentLink: typeof contract.sendPaymentLink = async (id, phone) => post(`/orders/${refOf(id)}/payment-link`, { phone });

/* ───────────── Purchases and suppliers ───────────── */

export const listPurchases: typeof contract.listPurchases = async () => {
  // shortcut: newest 100; the screen uses pagePurchases.
  const d = await pagePurchases({ limit: 100 });
  return { orders: d.items, kpis: d.kpis, suppliers: d.suppliers as Row, bills: d.bills, seesCost: d.seesCost };
};

export const getPurchaseOrder: typeof contract.getPurchaseOrder = async (ref) => {
  const d = await get(`/purchase-orders/${enc(ref)}`);
  return { ...toPo(d), stock: d.items.map((i: Row) => toStock(d.stock.find((s: Row) => s.product.id === i.productId))), approvals: d.approvals, approverName: d.approverName };
};

export const createPurchaseOrder: typeof contract.createPurchaseOrder = async (input) => {
  const d = await post("/purchase-orders", { ...input, lines: input.lines.map((l) => ({ ...l, unitCost: String(l.unitCost) })), expectedAt: input.expectedAt || undefined });
  return { ...d, po: remember(d.po, d.po.ref) };
};
export const submitPurchaseOrder: typeof contract.submitPurchaseOrder = async (id) => post(`/purchase-orders/${refOf(id)}/submit`);
export const cancelPurchaseOrder: typeof contract.cancelPurchaseOrder = async (id, reason) => {
  await post(`/purchase-orders/${refOf(id)}/cancel`, { reason: reason.trim() || "No reason given" });
};
export const receivePurchaseOrder: typeof contract.receivePurchaseOrder = async (id, input) => {
  const d = await post(`/purchase-orders/${refOf(id)}/receipts`, { ...input, note: input.note?.trim() || undefined });
  return { ...d, total: d.bill ? d.bill.net + d.bill.vat : 0 };
};
export const reportSupplierProblem: typeof contract.reportSupplierProblem = async (id, message) => post(`/purchase-orders/${refOf(id)}/problems`, { message });

const toSupplierRow = (r: Row) => ({ ...r, supplier: toSupplier(r.supplier) });
export const listSuppliers: typeof contract.listSuppliers = async () => (await rows("/suppliers")).map(toSupplierRow);
export const pageSuppliers: typeof contract.pageSuppliers = async (p) => {
  const d = await get("/suppliers", p);
  return { ...d, nextCursor: d.nextCursor ?? null, items: d.items.map(toSupplierRow) };
};

export const getSupplier: typeof contract.getSupplier = async (slug) => {
  const d = await get(`/suppliers/${enc(slug)}`);
  return {
    ...d,
    supplier: toSupplier(d.supplier),
    products: d.products.map(toStock),
    orders: d.orders.map((o: Row) => ({ ...o, po: remember(o.po, o.po.ref) })),
  };
};

/* ───────────── Returns ───────────── */

export const listReturns: typeof contract.listReturns = async () => {
  const first = await get("/returns", { limit: 100 });
  // shortcut: newest 100; the screen uses pageReturns.
  return { returns: first.items.map(toReturn), month: { ...first.summary, pending: [] } };
};

export const getReturn: typeof contract.getReturn = async (ref) => {
  const d = await get(`/returns/${enc(ref)}`);
  return {
    ...toReturn(d),
    stock: d.items.map((i: Row) => toStock(d.stock.find((s: Row) => s.product.id === i.productId))),
    approvals: d.approvals,
    canComplete: true,
    seesCost: d.seesCost,
  };
};

export const getReturnable: typeof contract.getReturnable = async (orderRef) => {
  const d = await get(`/orders/${enc(orderRef)}/returnable`);
  return { order: toOrder(d.order), items: orderItems(d.items).map((i, n) => ({ ...i, left: d.items[n].left })) };
};

export const createReturn: typeof contract.createReturn = async (orderId, lines, reason, note) => {
  const r = await post("/returns", { orderRef: refs.get(orderId) ?? orderId, lines, reason, note: note?.trim() || undefined });
  return remember(r, r.ref);
};
export const approveReturn: typeof contract.approveReturn = async (id) => {
  await post(`/returns/${refOf(id)}/approve`);
};
export const receiveReturn: typeof contract.receiveReturn = async (id, receivedBy) => {
  await post(`/returns/${refOf(id)}/receive`, { receivedBy });
};
export const completeReturn: typeof contract.completeReturn = async (id, input) =>
  post(`/returns/${refOf(id)}/complete`, { ...input, amount: String(input.amount), lines: input.lines.map((l) => ({ ...l, refund: String(l.refund) })) });
export const rejectReturn: typeof contract.rejectReturn = async (id, reason) => {
  await post(`/returns/${refOf(id)}/reject`, { reason });
};
