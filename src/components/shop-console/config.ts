/** The retail console screens (plan §10.3). Each is `GET /retail/{slug}`, a form, and per-row commands. */
import type { FieldSpec } from "@/components/blocks/auto-form";

export type Column = { key: string; label: string; kind?: "money" | "date" | "status" };
/** `if` limits a command to rows whose server `actions` list it; `global` commands always show. */
export type Action = { verb: string; label: string; fields?: FieldSpec[]; always?: boolean };
export type Screen = { title: string; hint?: string; columns: Column[]; empty: string; create?: { label: string; fields: FieldSpec[] }; actions?: Action[] };

const col = (key: string, label: string, kind?: Column["kind"]): Column => ({ key, label, kind });
const f = (name: string, label: string, extra: Partial<FieldSpec> = {}): FieldSpec => ({ name, label, required: true, ...extra });
const opt = (name: string, label: string, extra: Partial<FieldSpec> = {}): FieldSpec => ({ name, label, ...extra });
const lines = (hint = "One line per item: SKU or barcode, quantity") => f("lines", "Items", { type: "textarea", hint });
const status = col("status", "Status", "status");
const created = col("createdAt", "Date", "date");
const act = (verb: string, label: string, fields?: FieldSpec[]): Action => ({ verb, label, fields });
const RESOLUTION = [f("resolution", "What was done", { type: "textarea" })];

export const SCREENS: Record<string, Screen> = {
  categories: {
    title: "Categories",
    columns: [col("name", "Name"), col("parent", "Under"), col("slug", "Web address")],
    empty: "No categories yet.",
    create: { label: "Add category", fields: [f("name", "Name"), opt("parent", "Under (category name)")] },
    actions: [act("remove", "Remove")],
  },
  catalogue: {
    title: "Catalogue details",
    hint: "Description, photos, options, barcodes and where each product is sold. Only the fields you fill in change.",
    columns: [col("sku", "SKU"), col("name", "Product"), col("brand", "Brand"), col("category", "Category"), col("images", "Photos"), col("channels", "Sold on"), status],
    empty: "Add products first.",
    actions: [
      {
        ...act("details", "Edit details", [
          opt("description", "Description", { type: "textarea" }), opt("brand", "Brand"), opt("category", "Category name"), opt("tags", "Tags", { hint: "Comma separated" }),
          opt("specs", "Specifications", { type: "textarea", hint: "One per line, Name: value" }), opt("unit", "Unit", { placeholder: "piece" }), opt("packSize", "Pack size", { type: "number" }),
          opt("barcode", "Barcode"), opt("channels", "Sold on", { placeholder: "web, pos, whatsapp" }), opt("seoTitle", "Search title"), opt("seoDescription", "Search description"),
          opt("imageUrl", "Add photo by https link"), opt("removeImages", "Remove the current photos first", { type: "checkbox" }),
        ]),
        always: true,
      },
      { ...act("variants", "Add options", [f("options", "Options", { placeholder: "Size: S, M; Colour: Red, Blue" })]), always: true },
      { ...act("barcode", "Variant barcode", [f("variantSku", "Variant SKU"), f("barcode", "Barcode")]), always: true },
    ],
  },
  reviews: {
    title: "Reviews",
    columns: [col("product", "Product"), col("name", "By"), col("rating", "Stars"), col("body", "Review"), status],
    empty: "No reviews yet.",
    actions: [act("approve", "Publish"), act("reject", "Hide")],
  },
  "price-lists": {
    title: "Price lists",
    columns: [col("name", "Name"), col("lines", "Prices"), col("startsAt", "From", "date"), col("endsAt", "Until", "date"), status],
    empty: "Everyone pays the product price.",
    create: { label: "Add price list", fields: [f("name", "Name"), lines("One line per item: SKU, minimum quantity, price"), opt("customer", "Only for customer (their short name)"), opt("startsOn", "Starts", { type: "date" }), opt("endsOn", "Ends", { type: "date" })] },
  },
  promotions: {
    title: "Promotions",
    columns: [col("name", "Name"), col("code", "Code"), col("kind", "Type"), col("value", "Value"), col("endsAt", "Until", "date"), status],
    empty: "No promotions running.",
    create: {
      label: "Add promotion",
      fields: [
        f("name", "Name"), f("kind", "Type", { type: "select", options: [{ value: "percent", label: "Percent off" }, { value: "amount", label: "Amount off" }, { value: "bxgy", label: "Buy X get Y" }, { value: "bundle", label: "Bundle price" }, { value: "free-delivery", label: "Free delivery" }] }),
        opt("value", "Value", { type: "number", hint: "Percent, or RWF" }), opt("code", "Coupon code", { hint: "Empty applies it automatically" }), opt("category", "Only this category"),
        opt("buyQty", "Buy", { type: "number" }), opt("getQty", "Get free", { type: "number" }), opt("minSpend", "Minimum spend", { type: "number" }),
        opt("limitPerParty", "Uses per customer", { type: "number" }), opt("limitTotal", "Uses in total", { type: "number" }), opt("startsOn", "Starts", { type: "date" }), opt("endsOn", "Ends", { type: "date" }),
      ],
    },
    actions: [act("toggle", "Turn on/off")],
  },
  "till-sales": {
    title: "Till sales",
    columns: [col("ref", "Order"), col("total", "Total", "money"), col("ebmNumber", "EBM receipt"), created],
    empty: "No till sales yet.",
    actions: [{ ...act("ebm", "Get EBM receipt"), always: true }],
  },
  "till-shifts": {
    title: "Shifts and cash-up",
    columns: [status, col("openingFloat", "Float", "money"), col("expected", "Expected", "money"), col("counted", "Counted", "money"), col("variance", "Over/short", "money"), created],
    empty: "No shifts yet.",
  },
  "till-discounts": {
    title: "Till discounts to approve",
    columns: [col("reason", "Reason"), col("amount", "Amount", "money"), status, created],
    empty: "Nothing to approve.",
    actions: [{ ...act("approve", "Approve"), always: true }, { ...act("reject", "Reject"), always: true }],
  },
  "business-accounts": {
    title: "Business customers",
    columns: [col("name", "Customer"), col("creditLimit", "Credit limit", "money"), col("outstanding", "Owes", "money"), col("termsDays", "Terms (days)")],
    empty: "No credit accounts yet.",
    create: { label: "Set credit terms", fields: [f("customer", "Customer (short name from their page address)"), f("creditLimit", "Credit limit (RWF)", { type: "number" }), opt("termsDays", "Payment terms in days", { type: "number" })] },
  },
  quotes: {
    title: "Sales quotes",
    columns: [col("ref", "Quote"), col("customer", "Customer"), col("total", "Total", "money"), col("validUntil", "Valid until", "date"), status, col("orderRef", "Order")],
    empty: "No quotes yet.",
    create: { label: "New quote", fields: [f("customer", "Customer (short name)"), lines("SKU, quantity, price (price optional)"), f("validUntil", "Valid until", { type: "date" })] },
    actions: [act("accept", "Mark accepted"), act("decline", "Mark declined"), act("convert", "Make order on credit")],
  },
  "gift-cards": {
    title: "Gift cards and store credit",
    columns: [col("code", "Code"), col("kind", "Type"), col("initial", "Issued", "money"), col("balance", "Left", "money"), col("expiresOn", "Expires", "date")],
    empty: "No cards issued.",
    create: {
      label: "Issue card",
      fields: [f("amount", "Amount (RWF)", { type: "number" }), opt("kind", "Type", { type: "select", options: [{ value: "gift", label: "Gift card (paid for)" }, { value: "credit", label: "Store credit (given)" }] }), opt("phone", "Customer phone", { type: "tel" }), opt("method", "Paid with", { type: "select", options: ["cash", "momo", "airtel", "card", "bank"] }), opt("expiresOn", "Expires", { type: "date" })],
    },
  },
  fulfilment: {
    title: "Pick, pack and ship",
    columns: [col("ref", "Order"), col("customer", "Customer"), col("area", "Area"), col("slot", "Slot"), col("rider", "Rider"), status],
    empty: "No orders waiting.",
    actions: [
      act("pack", "Packed"), act("assign", "Assign rider", [f("riderId", "Rider", { type: "select" })]), act("courier", "Book courier"), act("dispatch", "Dispatch"),
      act("collect", "Customer collected", [f("code", "Pickup code")]), act("delivered", "Delivered"),
    ],
  },
  "cod-cash": {
    title: "Cash on delivery to receive",
    columns: [col("rider", "Rider"), col("orders", "Orders"), col("expected", "Cash held", "money")],
    empty: "Riders hold no cash.",
    actions: [{ ...act("handover", "Receive cash", [f("received", "Amount counted (RWF)", { type: "number" })]), always: true }],
  },
  zones: {
    title: "Delivery zones",
    columns: [col("name", "Zone"), col("fee", "Fee", "money"), col("slotList", "Slots"), status],
    empty: "No zones yet: delivery costs the default fee.",
    create: { label: "Add zone", fields: [f("name", "Zone"), f("fee", "Fee (RWF)", { type: "number" }), opt("slots", "Time slots", { placeholder: "Morning, Afternoon" })] },
    actions: [{ ...act("toggle", "Turn on/off"), always: true }],
  },
  claims: {
    title: "Exchanges, warranty and repairs",
    columns: [col("ref", "Claim"), col("orderRef", "Order"), col("kind", "Type"), col("note", "Problem"), status, col("resolution", "Outcome")],
    empty: "No claims.",
    create: { label: "Open claim", fields: [f("orderRef", "Order number"), f("kind", "Type", { type: "select", options: ["exchange", "warranty", "repair"] }), f("note", "Problem", { type: "textarea" }), opt("serial", "Serial number")] },
    actions: [
      act("start", "Start"),
      act("replace", "Send replacement", [
        lines("Replacement items: SKU or barcode, quantity"), opt("returns", "Items coming back", { type: "textarea", hint: "SKU, quantity. Empty means the whole order." }),
        opt("condition", "Returned goods", { type: "select", options: [{ value: "restock", label: "Back to stock" }, { value: "write-off", label: "Write off" }] }),
        opt("method", "Difference paid or refunded by", { type: "select", options: ["momo", "airtel", "bank", "cash"] }),
      ]),
      act("resolve", "Resolve", RESOLUTION), act("reject", "Reject", RESOLUTION)],
  },
  settings: {
    title: "Shop settings",
    hint: "Stock counts worth more than the limit go to Finance or the CEO. Without a courier API the courier is simulated.",
    columns: [col("countVarianceLimit", "Count variance limit", "money"), col("courier", "Courier"), col("courierUrl", "Courier address")],
    empty: "",
    actions: [{
      ...act("edit", "Change", [
        opt("countVarianceLimit", "Count variance the store manager can post (RWF)", { type: "number", hint: "At least 100,000" }),
        opt("courierUrl", "Courier API address (https)"), opt("courierKey", "Courier API key", { type: "password", hint: "Empty keeps the current key" }),
        opt("useSimulator", "Remove the courier API", { type: "checkbox" }),
      ]),
      always: true,
    }],
  },
  channels: { title: "Sales channels", hint: "Give the address and signing secret to your WhatsApp provider; incoming orders arrive as drafts.", columns: [col("channel", "Channel"), col("address", "Address"), col("secret", "Signing secret")], empty: "" },
  transfers: {
    title: "Stock transfers",
    columns: [col("ref", "Transfer"), col("from", "From"), col("to", "To"), status, created],
    empty: "No transfers.",
    create: { label: "Request transfer", fields: [f("from", "From location"), f("to", "To location"), lines(), opt("note", "Note")] },
    actions: [act("dispatch", "Dispatch"), act("receive", "Receive"), act("cancel", "Cancel")],
  },
  counts: {
    title: "Stock counts",
    hint: "Count on a phone under Field, then approve here.",
    columns: [col("ref", "Count"), col("location", "Location"), status, created],
    empty: "No counts.",
    create: { label: "Plan a count", fields: [f("location", "Location name")] },
    actions: [act("start", "Start"), act("submit", "Submit"), act("approve", "Approve and post"), act("cancel", "Cancel")],
  },
  batches: { title: "Batches and expiry", columns: [col("product", "Product"), col("code", "Batch"), col("location", "Location"), col("qty", "Units"), col("expiresOn", "Expires", "date")], empty: "No batches. Enter a batch when receiving goods." },
  serials: { title: "Serial numbers", columns: [col("serial", "Serial"), col("product", "Product"), col("sku", "SKU"), status], empty: "No serial numbers. Enter them when receiving goods." },
  reorder: {
    title: "Reorder suggestions",
    columns: [col("name", "Product"), col("sku", "SKU"), col("available", "Available"), col("reorderPoint", "Reorder at"), col("suggestedQty", "Suggested")],
    empty: "Nothing needs reordering.",
    actions: [{ ...act("draft", "Draft purchase order"), always: true }],
  },
  ageing: { title: "Ageing and dead stock", columns: [col("name", "Product"), col("sku", "SKU"), col("onHand", "On hand"), col("value", "Value", "money"), col("idleDays", "Days idle"), col("lastSold", "Last sold", "date"), status], empty: "No stock on hand." },
  rfqs: {
    title: "Requests for quotation",
    columns: [col("ref", "Request"), col("asked", "Suppliers"), col("quotes", "Quotes, cheapest first"), col("closesOn", "Closes", "date"), status, col("poRef", "Order")],
    empty: "No requests.",
    create: { label: "Ask for quotes", fields: [lines(), f("suppliers", "Suppliers", { hint: "Names, comma separated" }), f("closesOn", "Closes", { type: "date" })] },
    actions: [
      act("quote", "Record a quote", [f("supplier", "Supplier"), f("total", "Total price (RWF)", { type: "number" }), f("leadDays", "Delivery in days", { type: "number" }), opt("note", "Note")]),
      act("award", "Award", [f("supplier", "Winning supplier")]), act("cancel", "Cancel"),
    ],
  },
  "supplier-invoices": {
    title: "Three-way match",
    hint: "The invoice is compared with the order and what was actually received.",
    columns: [col("number", "Invoice"), col("poRef", "Order"), col("ordered", "Ordered", "money"), col("received", "Received", "money"), col("net", "Invoiced", "money"), status],
    empty: "No supplier invoices yet.",
    create: { label: "Match an invoice", fields: [f("poRef", "Purchase order number"), f("number", "Invoice number"), f("net", "Amount before VAT (RWF)", { type: "number" }), opt("date", "Invoice date", { type: "date" })] },
    actions: [act("rematch", "Match again"), act("accept", "Accept difference")],
  },
  "landed-costs": {
    title: "Landed cost",
    columns: [col("poRef", "Order"), col("kind", "Type"), col("amount", "Amount", "money"), col("basis", "Spread by"), created],
    empty: "No freight or duty recorded.",
    create: { label: "Add cost", fields: [f("poRef", "Purchase order number"), f("kind", "Type", { type: "select", options: ["freight", "insurance", "duty", "clearing", "other"] }), f("amount", "Amount (RWF)", { type: "number" }), f("payee", "Paid to"), f("invoiceNo", "Their invoice number"), opt("basis", "Spread by", { type: "select", options: ["value", "quantity"] })] },
  },
  "supplier-returns": {
    title: "Returns to suppliers",
    columns: [col("supplier", "Supplier"), col("qty", "Units"), col("amount", "Credit expected", "money"), col("reason", "Reason"), col("creditNote", "Credit note"), created],
    empty: "Nothing sent back.",
    create: { label: "Return goods", fields: [f("poRef", "Purchase order number"), f("sku", "SKU"), f("qty", "Units", { type: "number" }), f("reason", "Reason"), opt("creditNote", "Credit note number")] },
  },
  "supplier-performance": { title: "Supplier performance", columns: [col("name", "Supplier"), col("orders", "Orders"), col("leadDays", "Lead time (days)"), col("onTimePct", "On time %"), col("fillPct", "Filled %"), col("defectPct", "Damaged %")], empty: "No purchases yet." },
};
