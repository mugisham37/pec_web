import { test } from "node:test";
import assert from "node:assert/strict";

// Minimal browser globals so the demo store and session work under node.
const mem = new Map<string, string>();
Object.assign(globalThis, {
  window: globalThis,
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
    key: () => null,
    get length() {
      return mem.size;
    },
  },
});
const signIn = async (name: string) => {
  const { userId } = await import("../seed/people.ts");
  mem.set(
    "pec:session",
    JSON.stringify({ userId: userId(name), expiresAt: Date.now() + 3_600_000 }),
  );
};

test("VAT, margin and bill maths follow rules.ts", async () => {
  const { orderSummary, marginOf, receiptBill, moveBlocker, reorderQty } =
    await import("../selectors/ecommerce.ts");
  // S28: 18,000 + 24,000 − 10% (2,400) + delivery 2,000 = 41,600; VAT per line, half-up = 6,346.
  const s = orderSummary({
    lines: [
      { id: "a", variantId: "v", qty: 2, unitPrice: 9_000, discount: 0 },
      { id: "b", variantId: "w", qty: 1, unitPrice: 24_000, discount: 2_400 },
    ],
    discount: 0,
    deliveryFee: 2_000,
  });
  assert.equal(s.total, 41_600);
  assert.equal(s.vat, 6_346);
  assert.equal(s.units, 3);
  // S27: 129,000 VAT-inclusive → 19,678 VAT.
  assert.equal(
    orderSummary({
      lines: [
        { id: "a", variantId: "v", qty: 1, unitPrice: 125_000, discount: 0 },
      ],
      discount: 0,
      deliveryFee: 4_000,
    }).vat,
    19_678,
  );
  // S29: margin on the net-of-VAT price.
  const m = marginOf({ price: 35_000, cost: 22_000 });
  assert.equal(m.net, 29_661);
  assert.equal(m.margin, 7_661);
  assert.equal(Math.round(m.pct * 100), 26);
  // S31: 35 × 22,000 + 60 × 10,000 = 1,370,000 + VAT 246,600 = 1,616,600.
  assert.deepEqual(
    receiptBill([
      { good: 35, unitCost: 22_000 },
      { good: 60, unitCost: 10_000 },
    ]),
    { net: 1_370_000, vat: 246_600, total: 1_616_600 },
  );
  assert.match(
    moveBlocker(
      {
        status: "dispatched",
        paymentStatus: "unpaid",
        paymentMethod: "cod",
        riderName: "x",
      },
      "delivered",
    )!,
    /payment not collected \(COD\)/,
  );
  assert.equal(
    moveBlocker(
      {
        status: "dispatched",
        paymentStatus: "paid",
        paymentMethod: "cod",
        riderName: "x",
      },
      "delivered",
    ),
    undefined,
  );
  assert.equal(
    reorderQty({
      available: 3,
      incoming: 0,
      product: { lowStockAt: 15, maxStock: 50 },
    }),
    47,
  );
});

test("seed settles the design numbers", async () => {
  const { buildSeed } = await import("../seed/index.ts");
  const db = buildSeed();
  const earbuds = db.products.find((p) => p.sku === "EL-EB-PRO")!;
  assert.equal(earbuds.cost, 22_000);
  const mugs = db.products.find((p) => p.sku === "HK-MG-4")!;
  assert.deepEqual([mugs.price, mugs.cost], [24_000, 12_000]);
  assert.equal(db.orders.at(-1)!.ref, "ORD-2026-01033");
  const late = db.orders.find((o) => o.delayNote)!;
  assert.equal(
    db.customers.find((c) => c.id === late.customerId)!.name,
    "Patrick Habyarimana",
  );
  assert.equal(late.paymentMethod, "cod");
  assert.equal(db.returns.filter((r) => r.status === "received").length, 2);
});

test("order → MoMo → fulfil → COD guard → deliver → return → inspect → refund + restock / write-off", async () => {
  await signIn("Claudine Kamikazi");
  const api = await import("./ecommerce.ts");
  const { getDb } = await import("../db.ts");
  const { stockByVariant } = await import("../selectors/ecommerce.ts");

  const draft = await api.createDraftOrder();
  assert.equal(draft.status, "draft");
  const db0 = getDb();
  const ange = db0.customers.find((c) => c.name === "Ange Uwase")!;
  const sellable = (await api.listSellable()).items.filter(
    (i) => i.available >= 5,
  );
  const [a, b] = [sellable[0]!, sellable[1]!];
  const before = stockByVariant(db0);
  await api.saveDraft(draft.ref, {
    customerId: ange.id,
    deliveryArea: "Kimihurura",
    address: "KG 9 Ave",
    deliveryFee: 2_000,
    lines: [
      {
        id: "l1",
        variantId: a.variant.id,
        qty: 2,
        unitPrice: a.product.price,
        discount: 0,
      },
      {
        id: "l2",
        variantId: b.variant.id,
        qty: 1,
        unitPrice: b.product.price,
        discount: Math.round(b.product.price * 0.1),
      },
    ],
  });
  await assert.rejects(
    api.placeOrder(draft.ref, "pay-now"),
    /Collect the payment/,
  );
  const placed = await api.placeOrder(draft.ref, "pay-now", {
    method: "momo",
    reference: "MP261221.0930.A17",
    phone: "0788451206",
  });
  assert.equal(placed.order.status, "confirmed");
  assert.equal(placed.order.paymentStatus, "paid");
  const db1 = getDb();
  assert.equal(
    stockByVariant(db1).get(a.variant.id),
    before.get(a.variant.id)! - 2,
    "stock reserved at confirm",
  );
  const sale = db1.transactions.find(
    (t) => t.id === placed.order.transactionId,
  )!;
  assert.equal(sale.amount, placed.total);
  assert.equal(sale.ledgerCode, "4200");

  // Staff can't skip ahead without a rider; then pack → dispatch → deliver.
  await api.setOrderStatus(placed.order.id, "processing");
  await assert.rejects(
    api.setOrderStatus(placed.order.id, "dispatched"),
    /Assign a rider/,
  );
  await api.assignRider(placed.order.id, "Fabrice Niyonzima", "14:30");
  await api.setOrderStatus(placed.order.id, "dispatched");
  const delivered = await api.setOrderStatus(placed.order.id, "delivered");
  assert.equal(delivered.order.status, "delivered");

  // COD guard: an unpaid COD order can't be delivered until the cash is collected.
  const cod = getDb().orders.find((o) => o.delayNote)!;
  await assert.rejects(
    api.setOrderStatus(cod.id, "delivered"),
    /payment not collected/,
  );
  await assert.rejects(
    api.collectPayment(cod.id, {
      method: "cash",
      reference: "CASH",
      amount: 1,
    }),
    /Amount must equal/,
  );
  const paid = await api.collectPayment(cod.id, {
    method: "cash",
    reference: "CASH",
    amount: (await api.getOrder(cod.ref)).total,
  });
  assert.equal(paid.order.paymentStatus, "paid");
  await api.setOrderStatus(cod.id, "delivered");

  // Return both lines: line 1 like new → restock, line 2 damaged → write-off.
  const ret = await api.createReturn(
    placed.order.id,
    [
      { orderLineId: "l1", qty: 2 },
      { orderLineId: "l2", qty: 1 },
    ],
    "damaged",
    "Box was crushed",
  );
  await assert.rejects(
    api.completeReturn(ret.id, {
      lines: [],
      refundType: "full",
      amount: 0,
      refundDelivery: false,
    }),
    /Receive the items/,
  );
  await api.approveReturn(ret.id);
  await api.receiveReturn(ret.id, "Fabrice N.");
  const refundable = ret.refundAmount;
  await assert.rejects(
    api.completeReturn(ret.id, {
      lines: [
        {
          orderLineId: "l1",
          condition: "like-new",
          action: "restock",
          refund: 1,
        },
        {
          orderLineId: "l2",
          condition: "damaged",
          action: "write-off",
          refund: 1,
        },
      ],
      refundType: "full",
      amount: refundable,
      method: "momo",
      to: "0788000000",
      refundDelivery: false,
    }),
    /payout failed/,
  );
  const lineRefund = (l: "l1" | "l2") => {
    const line = getDb()
      .orders.find((o) => o.id === placed.order.id)!
      .lines.find((x) => x.id === l)!;
    return line.unitPrice * line.qty - line.discount;
  };
  const stockBefore = stockByVariant(getDb());
  const done = await api.completeReturn(ret.id, {
    lines: [
      {
        orderLineId: "l1",
        condition: "like-new",
        action: "restock",
        refund: lineRefund("l1"),
      },
      {
        orderLineId: "l2",
        condition: "damaged",
        action: "write-off",
        refund: lineRefund("l2"),
      },
    ],
    refundType: "full",
    amount: refundable,
    method: "momo",
    to: "0788451206",
    refundDelivery: false,
  });
  if (refundable > 200_000) {
    assert.equal(done.pending, true);
    return;
  }
  assert.equal(done.pending, false);
  const db2 = getDb();
  assert.equal(
    stockByVariant(db2).get(a.variant.id),
    stockBefore.get(a.variant.id)! + 2,
    "restocked",
  );
  assert.equal(
    stockByVariant(db2).get(b.variant.id),
    stockBefore.get(b.variant.id),
    "written off never re-enters stock",
  );
  assert.ok(
    db2.stockAdjustments.some(
      (x) => x.note?.includes(ret.ref) && x.cost === b.product.cost,
    ),
  );
  assert.equal(db2.returns.find((r) => r.id === ret.id)!.status, "refunded");
  assert.equal(
    db2.orders.find((o) => o.id === placed.order.id)!.status,
    "returned",
  );
  assert.ok(
    db2.transactions.some(
      (t) =>
        t.source?.id === ret.id &&
        t.ledgerCode === "4290" &&
        t.amount === refundable,
    ),
  );
});

test("big refund waits for approval, then the approver's decision moves stock and money", async () => {
  await signIn("Olivier Mugenzi");
  const api = await import("./ecommerce.ts");
  const ops = await import("./operations.ts");
  const { getDb } = await import("../db.ts");
  const db = getDb();
  const order = db.orders.find(
    (o) =>
      o.status === "delivered" && o.lines.length === 1 && o.lines[0]!.qty === 1,
  )!;
  const ret = await api.createReturn(
    order.id,
    [{ orderLineId: order.lines[0]!.id, qty: 1 }],
    "defective",
  );
  await api.receiveReturn(ret.id, "Shop");
  // Pretend it was a big-ticket item: refund above 200,000 can't exceed the order total, so lift the price.
  const { update } = await import("../db.ts");
  update("orders", order.id, {
    lines: [{ ...order.lines[0]!, unitPrice: 250_000 }],
  });
  const r = await api.completeReturn(ret.id, {
    lines: [
      {
        orderLineId: order.lines[0]!.id,
        condition: "like-new",
        action: "restock",
        refund: 250_000,
      },
    ],
    refundType: "full",
    amount: 250_000,
    method: "cash",
    refundDelivery: false,
  });
  assert.equal(r.pending, true);
  assert.equal(
    getDb().returns.find((x) => x.id === ret.id)!.status,
    "awaiting-approval",
  );
  const steps = getDb().approvals.filter((a) => a.subject.id === ret.id);
  assert.deepEqual(
    steps.map((s) => s.approverRole),
    ["finance-manager"],
  );
  await signIn("Diane Kamanzi");
  await ops.decideApproval(steps[0]!.id, "approved");
  assert.equal(
    getDb().returns.find((x) => x.id === ret.id)!.status,
    "refunded",
  );
  assert.ok(
    getDb().transactions.some(
      (t) => t.source?.id === ret.id && t.amount === 250_000,
    ),
  );
});

test("adjustments: small write-off posts with Undo, big one waits for Finance", async () => {
  await signIn("Yvonne Umutoni");
  const api = await import("./ecommerce.ts");
  const ops = await import("./operations.ts");
  const { getDb } = await import("../db.ts");
  const { stockByVariant } = await import("../selectors/ecommerce.ts");
  const inv = await api.getInventory();
  const row = inv.rows.find(
    (r) =>
      r.available >= 10 &&
      r.product.cost * 2 <= 100_000 &&
      r.product.cost * 10 > 100_000,
  )!;
  const small = await api.adjustStock({
    variantId: row.variantId,
    mode: "remove",
    qty: 2,
    reason: "damaged",
    note: "Dropped",
    expectedAvailable: stockByVariant(getDb()).get(row.variantId),
  });
  assert.equal(small.applied, true);
  assert.equal(small.after, small.before - 2);
  await assert.rejects(
    api.adjustStock({
      variantId: row.variantId,
      mode: "remove",
      qty: 1,
      reason: "damaged",
      expectedAvailable: 999,
    }),
    /Stock changed/,
  );
  await api.undoAdjustment(small.adjustment.id);
  assert.equal(
    stockByVariant(getDb()).get(row.variantId),
    small.before - (row.onHand - row.available),
  );
  const big = await api.adjustStock({
    variantId: row.variantId,
    mode: "remove",
    qty: 10,
    reason: "expired",
  });
  assert.equal(big.applied, false);
  const freeBefore = stockByVariant(getDb()).get(row.variantId)!;
  const step = getDb().approvals.find(
    (a) => a.subject.id === big.adjustment.id,
  )!;
  assert.equal(step.approverRole, "department-manager");
  await signIn("Olivier Mugenzi");
  await ops.decideApproval(step.id, "approved");
  assert.equal(stockByVariant(getDb()).get(row.variantId), freeBefore - 10);
  assert.equal(
    getDb().stockAdjustments.find((a) => a.id === big.adjustment.id)!.status,
    "posted",
  );
});

test("low stock → PO → receive with damage → bill for good units only appears in Finance bills", async () => {
  await signIn("Olivier Mugenzi");
  const api = await import("./ecommerce.ts");
  const finance = await import("./finance.ts");
  const { getDb } = await import("../db.ts");
  const { stockAlerts, stockByVariant } =
    await import("../selectors/ecommerce.ts");
  const alert = stockAlerts(getDb())[0]!;
  const variantId = getDb().variants.find(
    (v) => v.productId === alert.product.id,
  )!.id;
  const { po } = await api.createPurchaseOrder({
    supplierId: alert.product.supplierId,
    lines: [{ variantId, qty: 40, unitCost: alert.product.cost }],
  });
  assert.equal(
    po.status,
    "sent",
    "within the manager's own limit it goes straight out",
  );
  await assert.rejects(
    api.receivePurchaseOrder(po.id, {
      lines: [{ variantId, arrived: 36, damaged: 1 }],
      backOrder: true,
      supplierInvoiceNo: "",
    }),
    /invoice number/,
  );
  await assert.rejects(
    api.receivePurchaseOrder(po.id, {
      lines: [{ variantId, arrived: 3, damaged: 4 }],
      backOrder: true,
      supplierInvoiceNo: "X",
    }),
    /Damaged can't exceed/,
  );
  const before = stockByVariant(getDb()).get(variantId) ?? 0;
  const r = await api.receivePurchaseOrder(po.id, {
    lines: [{ variantId, arrived: 36, damaged: 1 }],
    backOrder: true,
    supplierInvoiceNo: "INV-TS-8841",
  });
  assert.equal(r.status, "partially-received");
  assert.equal(r.added, 35);
  assert.equal(r.short, 4);
  assert.equal(stockByVariant(getDb()).get(variantId), before + 35);
  assert.equal(r.bill!.net, 35 * alert.product.cost);
  await signIn("Diane Kamanzi");
  const bills = await finance.listBills();
  const b = bills.find((x) => x.bill.id === r.bill!.id)!;
  assert.equal(b.bill.supplierRef, "INV-TS-8841");
  assert.equal(b.total, r.total);
  await signIn("Olivier Mugenzi");
  const rest = await api.receivePurchaseOrder(po.id, {
    lines: [{ variantId, arrived: 4, damaged: 0 }],
    backOrder: true,
    supplierInvoiceNo: "INV-TS-8850",
  });
  assert.equal(rest.status, "received");
  // A staff price edit waits for the manager.
  await signIn("Claudine Kamikazi");
  const pr = await api.updateProduct(alert.product.id, {
    price: alert.product.price + 1_000,
  });
  assert.equal(pr.pendingPrice, true);
  assert.equal(
    getDb().products.find((p) => p.id === alert.product.id)!.price,
    alert.product.price,
  );
});

test("netForGross splits any VAT-inclusive total exactly", async () => {
  const { netForGross, vatOnNet } = await import("../../domain/rules.ts");
  for (const gross of [1, 118, 119, 41_600, 129_000, 999_999]) {
    const { net, rounding } = netForGross(gross);
    assert.equal(net + vatOnNet(net) + rounding, gross);
    assert.ok(rounding >= 0 && rounding <= 1, `rounding ${rounding}`);
  }
});

test("order paid by invoice → Finance invoice (AR) → paid in Finance settles the order", async () => {
  await signIn("Claudine Kamikazi");
  const api = await import("./ecommerce.ts");
  const fin = await import("./finance.ts");
  const { getDb } = await import("../db.ts");
  const { invoiceTotals } = await import("../../domain/rules.ts");
  const draft = await api.createDraftOrder();
  const db0 = getDb();
  const ange = db0.customers.find((c) => c.name === "Ange Uwase")!;
  const a = (await api.listSellable()).items.find((i) => i.available >= 2)!;
  await api.saveDraft(draft.ref, {
    customerId: ange.id,
    deliveryArea: "Kimihurura",
    address: "KG 9 Ave",
    deliveryFee: 2_000,
    lines: [
      {
        id: "l1",
        variantId: a.variant.id,
        qty: 1,
        unitPrice: a.product.price,
        discount: 0,
      },
    ],
  });
  const placed = await api.placeOrder(draft.ref, "invoice");
  assert.ok(placed.invoiceRef);
  const inv = getDb().invoices.find((i) => i.ref === placed.invoiceRef)!;
  assert.equal(inv.status, "issued");
  assert.equal(invoiceTotals(inv.lines).total, placed.total);
  assert.deepEqual(inv.customer.link, { type: "order", id: placed.order.id });
  assert.equal(placed.order.invoiceId, inv.id);

  await signIn("Jeanne Uwamahoro");
  await fin.recordInvoicePayment(inv.id, "acc-bk-main");
  const db1 = getDb();
  const order = db1.orders.find((o) => o.id === placed.order.id)!;
  assert.equal(order.paymentStatus, "paid");
  const t = db1.transactions.find((x) => x.id === order.transactionId)!;
  assert.equal(t.amount, placed.total);
  assert.equal(db1.invoices.find((i) => i.id === inv.id)!.status, "paid");
});
