import type { Bill, Customer, Order, OrderLine, PaymentMethod, Product, PurchaseOrder, Return, StockAdjustment, StockMovement, Supplier, Variant } from "../../domain/index.ts";
import { orderTotal, vatOnNet } from "../../domain/rules.ts";
import { addDays, at, daysBetween, today } from "../clock.ts";
import { ACCOUNT, accountForMethod, LEDGER, type Ledger } from "./ledger.ts";
import { createRng, pad, personName, phone, slugify, tin, type Rng } from "./rng.ts";
import { userId } from "./people.ts";

const T0 = "2025-03-01T09:00:00+02:00";
const EC_MGR = userId("Olivier Mugenzi");
const SUPPLIERS = ["Nyota Electronics Wholesale", "Simba Home Supplies", "Kivu Beauty Distributors", "Inganzo Fashion House", "Akabanga Foods Ltd", "Dubai Gadgets Import", "Rwanda Packaging Co", "Muhabura Textiles", "Ubuzima Natural Care", "Kigali Kitchenware"];
type C = Product["category"];
const CATALOG: [C, number, [string, number][]][] = [
  ["electronics", 0, [["Wireless earbuds Pro", 35_000], ["Phone charger 25W USB-C", 12_000], ["Power bank 20,000 mAh", 28_000], ["Bluetooth speaker mini", 24_000], ["Smart watch fitness band", 45_000], ["USB-C cable 2 m", 5_000], ["Laptop stand aluminium", 32_000], ["Wireless mouse", 15_000], ["Phone case shockproof", 8_000], ["Ring light 10\"", 22_000], ["Earphones wired", 6_000], ["Extension socket 4-way", 14_000]]],
  ["home-kitchen", 1, [["Stainless steel water bottle 1L", 15_000], ["Non-stick frying pan 28 cm", 21_000], ["Ceramic mug set (4)", 18_000], ["Electric kettle 1.7L", 26_000], ["Thermos flask 1.5L", 17_000], ["Kitchen knife set", 29_000], ["Glass food containers (5)", 23_000], ["Cooking pot set", 55_000], ["Bath towel set", 25_000], ["Bedsheet set queen", 38_000], ["Table lamp", 19_000], ["Storage baskets (3)", 16_000]]],
  ["beauty", 2, [["Shea butter body cream 250 ml", 9_000], ["Coconut hair oil 200 ml", 7_000], ["Aloe vera gel 150 ml", 6_500], ["Black soap 200 g", 4_000], ["Lip balm trio", 5_500], ["Sunscreen SPF50", 14_000], ["Beard oil 50 ml", 8_500], ["Face wash 150 ml", 9_500], ["Body lotion 400 ml", 11_000], ["Perfume oil 10 ml", 12_000], ["Hair shampoo 500 ml", 10_000], ["Nail care kit", 7_500]]],
  ["fashion", 3, [["Kitenge shirt", 25_000], ["Imigongo print tote bag", 18_000], ["Leather sandals", 30_000], ["Agaseke earrings", 12_000], ["Cotton T-shirt PEC", 9_000], ["Denim jacket", 42_000], ["Sports cap", 8_000], ["Ankara dress", 38_000], ["Canvas sneakers", 35_000], ["Beaded bracelet", 6_000], ["Wool scarf", 15_000], ["Backpack 25L", 33_000]]],
  ["groceries", 4, [["Rwanda coffee beans 500 g", 9_000], ["Akabanga chili oil", 3_500], ["Honey 500 g", 8_000], ["Rwandan tea 250 g", 4_500], ["Macadamia nuts 250 g", 7_000], ["Dried pineapple 200 g", 5_000], ["Peanut butter 400 g", 4_500], ["Cassava flour 2 kg", 3_000], ["Sorghum porridge 1 kg", 3_200], ["Avocado oil 250 ml", 9_500], ["Banana chips 150 g", 2_500], ["Passion juice concentrate 1L", 6_000]]],
];
const AREAS = ["Kimihurura", "Kicukiro", "Nyarugenge", "Remera", "Gisozi", "Kacyiru", "Nyarutarama", "Kanombe", "Gikondo", "Kibagabaga", "Rebero", "Nyamirambo"];
const RIDERS = ["Fabrice Niyonzima", "Eric K.", "Jean Claude M.", "Didier H."];
/** Ref of the first order, chosen so the latest (live queue included) is ORD-2026-01033 as in S26/S27. */
const ORD_BASE = 712;
/** Today's live queue (design S26 pipeline: 4 pending, 4 confirmed, 4 processing, 6 dispatched, 4 delivered this morning). */
const LIVE: [Order["status"], "momo" | "cod" | "bank" | "card" | "airtel", number][] = [
  ["delivered", "momo", 3], ["delivered", "cod", 0], ["dispatched", "card", 5], ["delivered", "momo", 2], ["dispatched", "bank", 4], ["dispatched", "momo", 2],
  ["processing", "momo", 6], ["delivered", "airtel", -1], ["dispatched", "cod", 6], ["processing", "card", -1], ["confirmed", "momo", -1], ["processing", "bank", 4],
  ["dispatched", "cod", 1], ["confirmed", "cod", 3], ["processing", "momo", -1], ["confirmed", "airtel", -1], ["pending", "momo", -1], ["dispatched", "momo", 0],
  ["confirmed", "card", -1], ["pending", "cod", 2], ["pending", "momo", 3], ["pending", "momo", -1],
];
const CODE: Record<C, string> = { electronics: "EL", "home-kitchen": "HK", beauty: "BT", fashion: "FA", groceries: "GR" };
/** SKUs and prices the designs show (S26–S32); settled where the designs disagree (docs/decisions.md P4). */
const DESIGN: Record<string, { sku?: string; cost?: number; price?: number; maxStock?: number }> = {
  "wireless-earbuds-pro": { sku: "EL-EB-PRO", cost: 22_000, maxStock: 50 },
  "phone-charger-25w-usb-c": { sku: "EL-CH-25" },
  "stainless-steel-water-bottle-1l": { sku: "HK-WB-1L" },
  "non-stick-frying-pan-28-cm": { sku: "HK-FP-28" },
  "ceramic-mug-set-4": { sku: "HK-MG-4", price: 24_000, cost: 12_000, maxStock: 40 },
  "shea-butter-body-cream-250-ml": { sku: "BT-SB-250" },
};
const ARCHIVED = new Set(["cassava-flour-2-kg", "sorghum-porridge-1-kg"]);
/** Customers the designs name; the RNG still draws their generated name so later draws don't shift. */
const NAMED: Record<number, [string, string]> = { 0: ["Ange Uwase", "Kimihurura"], 1: ["Patrick Habyarimana", "Kicukiro"], 2: ["Grace Mukamana", "Remera"], 3: ["Yves Ntwari", "Gisozi"], 4: ["Kigali Hub Ltd", "Nyarugenge"], 5: ["Jean Bosco Niyonsaba", "Kacyiru"], 6: ["Aline Uwimana", "Gisozi"] };
const PREFERS: PaymentMethod[] = ["momo", "momo", "cash", "card", "momo", "airtel", "bank"];
const REASON_NOTE: Record<Return["reason"], string> = {
  damaged: "Box was crushed, the item inside is broken.",
  "wrong-item": "I ordered a different size/colour than what arrived.",
  "changed-mind": "Changed my mind, still sealed.",
  "late-delivery": "It arrived after the event I needed it for.",
  defective: "Stopped working after two days.",
};
const hhmm = (iso: string, addMin: number) => {
  const m = Math.min(23 * 60 + 59, Number(iso.slice(11, 13)) * 60 + Number(iso.slice(14, 16)) + Math.round(addMin));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};

export function seedEcommerce(rng: Rng, ledger: Ledger) {
  const suppliers: Supplier[] = SUPPLIERS.map((name, i) => ({ id: `sup-${slugify(name)}`, slug: slugify(name), createdAt: T0, name, contact: { phone: phone(rng), email: `sales@${slugify(name).split("-")[0]}.rw` }, tin: tin(rng), paymentTermsDays: [0, 14, 30][i % 3], leadTimeDays: [4, 5, 7][i % 3] }));
  const products: Product[] = [];
  const variants: Variant[] = [];
  for (const [category, si, items] of CATALOG) {
    for (const [name, price] of items) {
      const slug = slugify(name);
      const d = DESIGN[slug] ?? {};
      const words = name.replace(/[^A-Za-z ]/g, "").split(" ").filter(Boolean);
      const lowStockAt = price > 20_000 ? 15 : 20;
      const p: Product = {
        id: `prd-${slug}`, slug, createdAt: T0, createdBy: EC_MGR, name, sku: d.sku ?? `${CODE[category]}-${(words[0]![0]! + (words[1]?.[0] ?? "X")).toUpperCase()}-${pad(products.length + 101, 3)}`, category,
        supplierId: suppliers[si === 0 && products.length % 2 ? 5 : si].id, cost: d.cost ?? Math.round((price / 1.18) * 0.62 / 100) * 100, price: d.price ?? price, image: `/images/products/${slug}.jpg`, lowStockAt,
        maxStock: d.maxStock ?? lowStockAt * 4, barcode: `6001234${pad(567_890 + products.length * 7, 6)}`, status: ARCHIVED.has(slug) ? "archived" : "active",
      };
      products.push(p);
      const opts: Record<string, string>[] =
        category === "fashion" && !name.includes("bracelet") ? [{ size: "M" }, { size: "L" }, { size: "XL" }]
        : category === "electronics" && rng.chance(0.4) ? [{ colour: "Black" }, { colour: "White" }]
        : [{}];
      opts.forEach((o, vi) => variants.push({ id: `var-${slug}-${vi + 1}`, productId: p.id, sku: opts.length > 1 ? `${p.sku}-${Object.values(o)[0].toUpperCase()}` : p.sku, options: o }));
    }
  }
  const productOf = new Map(variants.map((v) => [v.id, products.find((p) => p.id === v.productId)!]));

  const stock = new Map<string, number>();
  const stockMovements: StockMovement[] = [];
  const move = (m: Omit<StockMovement, "id">) => {
    stockMovements.push({ id: `sm-${pad(stockMovements.length + 1, 5)}`, ...m });
    stock.set(m.variantId, (stock.get(m.variantId) ?? 0) + m.qty);
  };
  // Products the designs show as low or out of stock start small and aren't on restock POs.
  const SCARCE: Record<string, number> = { "prd-wireless-earbuds-pro": 9, "prd-shea-butter-body-cream-250-ml": 14, "prd-phone-charger-25w-usb-c": 4, "prd-ceramic-mug-set-4": 11 };
  const scarce = (variantId: string) => productOf.get(variantId)!.id in SCARCE;
  variants.forEach((v) => move({ variantId: v.id, qty: SCARCE[productOf.get(v.id)!.id] ?? rng.int(25, 90), reason: "opening", at: "2026-06-30T18:00:00+02:00", byId: userId("Yvonne Umutoni"), note: "Opening count" }));

  const customers: Customer[] = Array.from({ length: 80 }, (_, i) => {
    const company = i % 13 === 4;
    const drawn = i === 0 || i === 4 ? "" : company ? `${rng.pick(["Isoko", "Umuco", "Inyange", "Ikirezi", "Amahoro"])} ${rng.pick(["Traders", "Office Supplies", "Hotel", "Ventures"])}` : personName(rng);
    const name = NAMED[i]?.[0] ?? drawn;
    const contact = { phone: phone(rng), email: `${slugify(name).replace(/-/g, ".")}@gmail.com` };
    const t = company ? (i === 4 ? "102345678" : tin(rng)) : undefined;
    const area = rng.pick(AREAS);
    return { id: `cus-${pad(i + 1, 3)}`, slug: slugify(name), createdAt: at(addDays("2025-06-01", i * 5)), name, kind: company ? "company" : "person", contact, ...(t && { tin: t }), address: `${NAMED[i]?.[1] ?? area}, Kigali`, prefers: PREFERS[i % PREFERS.length] };
  });
  const seen = new Map<string, number>();
  for (const c of customers) {
    const n = (seen.get(c.slug) ?? 0) + 1;
    seen.set(c.slug, n);
    if (n > 1) c.slug = `${c.slug}-${n}`;
  }

  // Purchase orders first (restocks roughly monthly), applied in date order with sales.
  const purchaseOrders: PurchaseOrder[] = [];
  const bills: Bill[] = [];
  const poDates = ["2026-07-20", "2026-08-05", "2026-08-25", "2026-09-10", "2026-09-28", "2026-10-12", "2026-10-30", "2026-11-14", "2026-11-28", "2026-12-08", "2026-12-15", "2026-12-18", "2026-12-19", "2026-12-20"];
  type Ev = { at: string; kind: "po"; po: PurchaseOrder } | { at: string; kind: "order"; i: number };
  const timeline: Ev[] = [];
  poDates.forEach((d, i) => {
    const sup = suppliers[i % suppliers.length];
    const supplied = variants.filter((v) => productOf.get(v.id)!.supplierId === sup.id && !scarce(v.id));
    const lines = supplied.slice(0, rng.int(2, Math.min(5, supplied.length))).map((v) => ({ variantId: v.id, qty: rng.int(2, 6) * 10, unitCost: productOf.get(v.id)!.cost, receivedQty: 0 }));
    const status: PurchaseOrder["status"] = i < poDates.length - 4 ? "received" : i === poDates.length - 4 ? "partially-received" : i === poDates.length - 1 ? "draft" : "sent";
    const po: PurchaseOrder = { id: `po-${pad(i + 1, 3)}`, ref: `PO-2026-${pad(25 + i)}`, createdAt: at(d), createdBy: EC_MGR, supplierId: sup.id, lines: lines.length ? lines : [{ variantId: variants[i].id, qty: 20, unitCost: productOf.get(variants[i].id)!.cost, receivedQty: 0 }], status, orderedAt: d, expectedAt: addDays(d, 7),
      ...(status !== "draft" && { approvedAt: at(d, "11:20"), approvedById: userId("Diane Kamanzi"), sentAt: at(d, "12:05") }) };
    purchaseOrders.push(po);
    if (status === "received" || status === "partially-received") timeline.push({ at: at(addDays(d, 6), "11:00"), kind: "po", po });
  });
  // The design's pending restock: 120 earbuds × 22,000 = 2,640,000, needs Finance after the manager.
  const earbuds = variants.find((v) => v.productId === "prd-wireless-earbuds-pro")!;
  purchaseOrders.push({ id: "po-earbuds", ref: "PO-2026-0039", createdAt: at("2026-12-19", "15:20"), createdBy: EC_MGR, supplierId: suppliers[5].id, lines: [{ variantId: earbuds.id, qty: 120, unitCost: 22_000, receivedQty: 0 }], status: "pending-approval", orderedAt: "2026-12-19", expectedAt: "2026-12-30" });
  // Design S29/S31: 40 earbuds already on order from the electronics wholesaler, due 24 Dec.
  purchaseOrders.push({ id: "po-earbuds-40", ref: "PO-2026-0040", createdAt: at("2026-12-17", "10:05"), createdBy: EC_MGR, supplierId: suppliers[0].id, lines: [{ variantId: earbuds.id, qty: 40, unitCost: 22_000, receivedQty: 0, damagedQty: 0 }], status: "sent", orderedAt: "2026-12-17", expectedAt: "2026-12-24", approvedAt: at("2026-12-17", "11:20"), approvedById: userId("Diane Kamanzi"), sentAt: at("2026-12-17", "12:05") });

  // Orders: ~300 from Jul to today, more in December.
  const ORDERS = 300;
  const span = daysBetween("2026-07-01", today());
  for (let i = 0; i < ORDERS; i++) {
    const day = addDays("2026-07-01", Math.min(span, Math.floor(span * Math.pow(rng.next(), 0.8))));
    timeline.push({ at: at(day, `${String(rng.int(7, 21)).padStart(2, "0")}:${rng.int(10, 59)}`), kind: "order", i });
  }
  timeline.sort((a, b) => a.at.localeCompare(b.at));

  const orders: Order[] = [];
  for (const ev of timeline) {
    if (ev.kind === "po") {
      const po = ev.po;
      const partial = po.status === "partially-received";
      po.lines.forEach((l, li) => {
        l.receivedQty = partial && li > 0 ? 0 : l.qty;
        if (l.receivedQty) move({ variantId: l.variantId, qty: l.receivedQty, reason: "receive", at: ev.at, source: { type: "purchase-order", id: po.id }, byId: userId("Yvonne Umutoni") });
      });
      po.receivedAt = ev.at.slice(0, 10);
      const net = po.lines.reduce((s, l) => s + l.receivedQty * l.unitCost, 0);
      const sup = suppliers.find((s) => s.id === po.supplierId)!;
      const billDate = po.receivedAt;
      const due = addDays(billDate, sup.paymentTermsDays);
      const bill: Bill = { id: `bill-${po.id}`, supplierRef: `INV-${sup.name.split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase()}-${pad(8_700 + bills.length * 13, 4)}`, ref: `BILL-2026-${pad(500 + bills.length)}`, createdAt: ev.at, createdBy: EC_MGR, supplierName: sup.name, supplierId: sup.id, departmentId: "ecommerce", ledgerCode: LEDGER.purchases, description: `Stock received on ${po.ref}`, net, vat: vatOnNet(net), withholding: 0, billDate, dueDate: due, status: due < today() ? "paid" : "approved", source: { type: "purchase-order", id: po.id } };
      if (bill.status === "paid") {
        bill.paidAt = due;
        bill.transactionId = ledger.add({ date: due, amount: net + bill.vat, direction: "out", accountId: ACCOUNT.equity, ledgerCode: LEDGER.purchases, departmentId: "ecommerce", method: "bank", description: bill.description, counterparty: sup.name, source: { type: "bill", id: bill.id } });
      }
      po.billId = bill.id;
      bills.push(bill);
      continue;
    }
    const day = ev.at.slice(0, 10);
    const lines: OrderLine[] = [];
    const n = rng.weighted([[1, 5], [2, 3], [3, 2]] as const);
    for (let k = 0, tries = 0; lines.length < n && tries < 12; k++, tries++) {
      const v = rng.pick(variants);
      const qty = rng.weighted([[1, 6], [2, 3], [3, 1]] as const);
      if ((stock.get(v.id) ?? 0) < qty || lines.some((l) => l.variantId === v.id)) continue;
      lines.push({ id: `ol-${orders.length + 1}-${k + 1}`, variantId: v.id, qty, unitPrice: v.price ?? productOf.get(v.id)!.price, discount: 0 });
    }
    if (!lines.length) throw new Error("seed: no stock left for an order");
    const age = daysBetween(day, today());
    const status: Order["status"] = age > 4 ? rng.weighted([["delivered", 95], ["cancelled", 5]] as const) : rng.weighted([["pending", 3], ["confirmed", 2], ["processing", 2], ["dispatched", 3], ["delivered", 2]] as const);
    const method = rng.weighted([["momo", 50], ["airtel", 10], ["card", 12], ["bank", 6], ["cod", 22]] as const);
    const paid = status === "delivered" || (status !== "cancelled" && method !== "cod" && (status !== "pending" || rng.chance(0.5)));
    const customer = rng.next() < 0.3 ? customers[rng.int(0, 9)] : rng.pick(customers);
    const o: Order = {
      id: `ord-${pad(orders.length + 1, 4)}`, ref: `ORD-2026-${pad(ORD_BASE + orders.length, 5)}`, createdAt: ev.at, customerId: customer.id, lines,
      deliveryFee: rng.pick([1_000, 1_500, 2_000]), discount: rng.chance(0.1) ? 1_000 : 0, status, paymentStatus: paid ? "paid" : "unpaid", paymentMethod: method,
      channel: rng.weighted([["web", 5], ["whatsapp", 3], ["instagram", 2], ["phone", 2], ["walk-in", 1]] as const), deliveryArea: customer.address.split(",")[0], placedAt: ev.at,
      address: `KK ${(orders.length % 40) + 3} Ave, ${customer.address.split(",")[0]}`,
      ...(status === "dispatched" || status === "delivered" ? { riderName: rng.pick(RIDERS) } : {}),
      ...(status === "delivered" && { deliveredAt: at(addDays(day, rng.int(0, 2)) > today() ? today() : addDays(day, rng.int(0, 2)), "14:30") }),
    };
    // Tracker stamps derive from the order time (no RNG draws), Confirmed → Packed → Dispatched.
    if (status !== "pending" && status !== "cancelled") o.confirmedAt = at(day, hhmm(ev.at, 25));
    if (["processing", "dispatched", "delivered"].includes(status)) o.packedAt = at(day, hhmm(ev.at, 90));
    if (status === "dispatched" || status === "delivered") o.dispatchedAt = at(day, hhmm(ev.at, 160));
    if (status === "dispatched") o.eta = day < today() ? "12:00" : hhmm(ev.at, 230);
    if (status !== "cancelled") lines.forEach((l) => move({ variantId: l.variantId, qty: -l.qty, reason: "sale", at: ev.at, source: { type: "order", id: o.id } }));
    if (paid) {
      const payDay = method === "cod" ? o.deliveredAt!.slice(0, 10) : day;
      const pm: PaymentMethod = method === "cod" ? "cash" : method;
      o.paidAt = at(payDay, method === "cod" ? "14:30" : ev.at.slice(11, 16));
      // COD cash is deposited into Equity with the card takings.
      o.transactionId = ledger.add({ date: payDay, amount: orderTotal(o), direction: "in", accountId: method === "cod" ? ACCOUNT.equity : accountForMethod(pm), ledgerCode: LEDGER.sales, departmentId: "ecommerce", method: pm, description: `Order ${o.ref}`, counterparty: customer.name, source: { type: "order", id: o.id } });
    }
    orders.push(o);
  }

  // Live queue from a separate stream so the main RNG sequence (and every other module's data) stays put.
  const lr = createRng(20261222);
  const liveStart = Date.parse("2026-12-20T17:40:00+02:00");
  LIVE.forEach(([status, method, ci], i) => {
    // Evening of the 20th, then this morning from 07:00 up to now (09:30).
    const t = new Date(i < 10 ? liveStart + i * 22 * 60_000 : Date.parse("2026-12-21T07:00:00+02:00") + (i - 10) * 11 * 60_000);
    const iso = `${t.toLocaleString("sv-SE", { timeZone: "Africa/Kigali" }).replace(" ", "T").slice(0, 16)}:00+02:00`;
    const day = iso.slice(0, 10);
    const customer = ci >= 0 ? customers[ci]! : customers[lr.int(7, customers.length - 1)]!;
    const lines: OrderLine[] = [];
    const n = ci === 4 ? 3 : lr.int(1, 3);
    for (let k = 0, tries = 0; lines.length < n && tries < 30; k++, tries++) {
      const v = lr.pick(variants);
      const qty = ci === 4 ? 4 : lr.int(1, 2);
      if (productOf.get(v.id)!.status === "archived" || (stock.get(v.id) ?? 0) - qty < 5 || lines.some((l) => l.variantId === v.id)) continue;
      lines.push({ id: `ol-${orders.length + 1}-${k + 1}`, variantId: v.id, qty, unitPrice: v.price ?? productOf.get(v.id)!.price, discount: 0 });
    }
    const paid = status === "delivered" || (method !== "cod" && (status !== "pending" || i % 2 === 0));
    const area = customer.address.split(",")[0]!;
    const k = day === today() ? 0.25 : 1; // this morning's orders move faster so no stamp is after 09:30
    const o: Order = {
      id: `ord-${pad(orders.length + 1, 4)}`, ref: `ORD-2026-${pad(ORD_BASE + orders.length, 5)}`, createdAt: iso, customerId: customer.id, lines, deliveryFee: [2_000, 3_000, 4_000][i % 3]!, discount: 0, status,
      paymentStatus: paid ? "paid" : "unpaid", paymentMethod: method, channel: ci === 1 ? "phone" : lr.pick(["web", "whatsapp", "instagram", "phone"] as const), deliveryArea: area, placedAt: iso,
      address: ci === 1 ? `KK 15 Rd, ${area}, near ${area} Centre` : `KG ${(i * 7) % 60 + 2} Ave, ${area}`,
      ...(status !== "pending" && { confirmedAt: at(day, hhmm(iso, 20 * k)) }),
      ...(["processing", "dispatched", "delivered"].includes(status) && { packedAt: at(day, hhmm(iso, 75 * k)) }),
      ...((status === "dispatched" || status === "delivered") && { dispatchedAt: at(day, hhmm(iso, 140 * k)), riderName: RIDERS[i % 2]! }),
      ...(status === "dispatched" && { eta: day === today() ? hhmm(iso, 300) : ["11:40", "12:15", "13:50", "14:30", "15:10", "16:00"][i % 6]! }),
      ...(status === "delivered" && { deliveredAt: at(day, hhmm(iso, 200 * k)) }),
    };
    if (ci === 1 && status === "dispatched") Object.assign(o, { wasEta: "14:30", eta: "15:15", delayNote: "Rider reported traffic at Sonatubes", riderName: RIDERS[0] });
    lines.forEach((l) => move({ variantId: l.variantId, qty: -l.qty, reason: "sale", at: iso, source: { type: "order", id: o.id } }));
    if (paid) {
      const pm: PaymentMethod = method === "cod" ? "cash" : method;
      const payDay = (status === "delivered" && method === "cod" ? o.deliveredAt! : iso).slice(0, 10);
      o.paidAt = method === "cod" ? o.deliveredAt : iso;
      o.paymentRef = method === "momo" ? `MP${day.replace(/-/g, "").slice(2)}.${hhmm(iso, 0).replace(":", "")}` : undefined;
      o.transactionId = ledger.add({ date: payDay, amount: orderTotal(o), direction: "in", accountId: method === "cod" ? ACCOUNT.equity : accountForMethod(pm), ledgerCode: LEDGER.sales, departmentId: "ecommerce", method: pm, description: `Order ${o.ref}`, counterparty: customer.name, source: { type: "order", id: o.id } });
    }
    orders.push(o);
  });

  // Returns from delivered orders.
  const returns: Return[] = [];
  const delivered = orders.filter((o) => o.status === "delivered" && o.deliveredAt! < "2026-12-19");
  for (let i = 0; i < 12; i++) {
    const o = delivered[Math.floor((i + 0.5) * (delivered.length / 12))];
    const line = o.lines[0];
    const refundAmount = line.unitPrice * line.qty - line.discount;
    const requested = addDays(o.deliveredAt!.slice(0, 10), rng.int(1, 4));
    // Two received returns wait for inspection (design S32: "2 waiting for review"), one is newly requested.
    const status: Return["status"] = i >= 10 ? "received" : i === 9 ? "requested" : "refunded";
    const reason = rng.pick(["damaged", "wrong-item", "changed-mind", "defective"] as const);
    const restock = reason === "changed-mind" || reason === "wrong-item";
    const waiting = status === "received";
    const rLines: Return["lines"] = (waiting ? o.lines : [line]).map((l) => ({ orderLineId: l.id, qty: l.qty, ...(status === "refunded" && { condition: restock ? ("like-new" as const) : ("damaged" as const), action: restock ? ("restock" as const) : ("write-off" as const), refund: l.unitPrice * l.qty - l.discount }) }));
    const r: Return = { id: `ret-${pad(i + 1, 3)}`, ref: `RET-2026-${pad(31 + i)}`, createdAt: at(requested, "10:00"), createdBy: userId("Claudine Kamikazi"), orderId: o.id, lines: rLines, reason, status, refundAmount: waiting ? o.lines.reduce((s2, l) => s2 + l.unitPrice * l.qty - l.discount, 0) : refundAmount, restock, requestedAt: at(requested, "10:00"), note: REASON_NOTE[reason],
      ...(status !== "requested" && { approvedAt: at(requested, "11:30"), receivedAt: at(addDays(requested, 1), "12:00"), receivedBy: "Fabrice N." }) };
    if (status === "refunded") {
      // Stock comes back at inspection: restocked lines return to shelf; written-off lines never re-enter stock.
      if (restock) move({ variantId: line.variantId, qty: line.qty, reason: "return", at: at(addDays(requested, 1), "12:00"), source: { type: "return", id: r.id } });
      r.refundType = "full";
      r.refundMethod = o.paymentMethod === "cod" || o.paymentMethod === "invoice" ? "momo" : o.paymentMethod;
      r.refundedAt = at(addDays(requested, 2), "15:00");
      const full = o.lines.length === 1;
      o.status = "returned";
      o.paymentStatus = full ? "refunded" : "partially-refunded";
      const pm: PaymentMethod = r.refundMethod;
      ledger.add({ date: addDays(requested, 2), amount: refundAmount, direction: "out", accountId: accountForMethod(pm), ledgerCode: LEDGER.salesReturns, departmentId: "ecommerce", method: pm, description: `Refund ${r.ref} for ${o.ref}`, counterparty: customers.find((c) => c.id === o.customerId)!.name, source: { type: "return", id: r.id } });
    }
    returns.push(r);
  }
  const stockAdjustments: StockAdjustment[] = [];
  // A damaged-stock write-off under the 100,000 approval threshold.
  const mugs = variants.find((v) => v.productId === "prd-ceramic-mug-set-4")!;
  move({ variantId: mugs.id, qty: -3, reason: "write-off", at: "2026-12-02T16:00:00+02:00", source: { type: "adjustment", id: "adj-001" }, byId: userId("Yvonne Umutoni"), note: "Broken in storage" });
  stockAdjustments.push({ id: "adj-001", ref: "ADJ-2026-0110", createdAt: "2026-12-02T16:00:00+02:00", createdBy: userId("Yvonne Umutoni"), variantId: mugs.id, mode: "remove", delta: -3, reason: "damaged", note: "Broken in storage", cost: 3 * productOf.get(mugs.id)!.cost, status: "posted" });

  // The last chargers were a faulty batch, so the product shows as out of stock (design S26).
  for (const v of variants.filter((x) => x.productId === "prd-phone-charger-25w-usb-c")) {
    const left = stock.get(v.id) ?? 0;
    if (left > 0) {
      move({ variantId: v.id, qty: -left, reason: "write-off", at: "2026-12-18T17:00:00+02:00", source: { type: "adjustment", id: "adj-002" }, byId: userId("Yvonne Umutoni"), note: "Faulty batch returned to supplier" });
      stockAdjustments.push({ id: "adj-002", ref: "ADJ-2026-0111", createdAt: "2026-12-18T17:00:00+02:00", createdBy: userId("Yvonne Umutoni"), variantId: v.id, mode: "remove", delta: -left, reason: "returned-to-supplier", note: "Faulty batch returned to supplier", cost: left * productOf.get(v.id)!.cost, status: "posted" });
    }
  }

  return { suppliers, products, variants, stockMovements, customers, orders, returns, purchaseOrders, bills, stockAdjustments };
}
