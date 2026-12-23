/** What each account screen (S99–S127) reads and can do. API paths are under /api/account/v1. */
import type { FieldSpec } from "@/components/blocks/auto-form";

export type Column = { key: string; label: string; kind?: "money" | "date" | "status" | "link" };
export type Action = {
  label: string;
  /** Appended to the record path: POST /{section}/{id}/{verb}. */
  verb: string;
  fields?: FieldSpec[];
  /** Constant values sent with the form. */
  extra?: Record<string, string>;
};
export type Section = {
  slug: string;
  /** API path when it differs from the page slug. */
  api?: string;
  /** The server has no GET /{id}: the detail screen picks the record out of the list. */
  noDetail?: boolean;
  title: string;
  /** First column is the row's title. */
  columns: Column[];
  empty: string;
  /** POST /{section} from the list screen. */
  create?: { label: string; fields: FieldSpec[] };
  actions?: Action[];
};
export type Area = { slug: string; title: string; roles: string[]; sections: Section[] };

const col = (key: string, label: string, kind?: Column["kind"]): Column => ({ key, label, kind });
const status = col("status", "Status", "status");
const amount = col("amount", "Amount (RWF)", "money");
const date = col("date", "Date", "date");
const file = col("url", "Document", "link");
const ref = col("ref", "Reference");

const PAY: Action = {
  label: "Pay now",
  verb: "pay",
  fields: [
    { name: "method", label: "Pay with", type: "select", required: true, defaultValue: "momo", options: [{ value: "momo", label: "MTN MoMo" }, { value: "airtel", label: "Airtel Money" }, { value: "card", label: "Card" }] },
    { name: "phone", label: "Phone to charge", type: "tel", hint: "Leave empty to use your own number." },
  ],
};
const SIGN: Action = { label: "Sign", verb: "sign", fields: [{ name: "signature", label: "Type your full name to sign", required: true }, { name: "agree", label: "I have read the document and agree to it.", type: "checkbox", required: true }] };
const NOTE: FieldSpec = { name: "note", label: "Note", type: "textarea" };
const REASON: FieldSpec = { name: "reason", label: "Reason", type: "textarea", required: true };

export const GENERAL: Section[] = [
  { slug: "messages", title: "Messages", columns: [col("subject", "Subject"), col("channel", "Channel"), col("body", "Message"), date], empty: "No messages yet." },
  {
    slug: "support",
    api: "support-tickets",
    title: "Support",
    columns: [col("subject", "Subject"), status, col("createdAt", "Opened", "date"), col("ref", "Reference"), col("body", "Message")],
    empty: "No support requests.",
    create: { label: "Ask for help", fields: [{ name: "subject", label: "Subject", required: true }, { name: "body", label: "What happened?", type: "textarea", required: true }] },
    actions: [
      { label: "Reply", verb: "reply", fields: [{ name: "body", label: "Your reply", type: "textarea", required: true }] },
      { label: "Rate the help", verb: "rate", fields: [{ name: "rating", label: "Rating", type: "select", required: true, options: [{ value: "5", label: "5 - very good" }, { value: "4", label: "4 - good" }, { value: "3", label: "3 - okay" }, { value: "2", label: "2 - poor" }, { value: "1", label: "1 - very poor" }] }, { name: "comment", label: "Comment", type: "textarea" }] },
    ],
  },
  {
    slug: "payments",
    title: "Payments",
    columns: [col("label", "For"), col("amount", "Amount (RWF)", "money"), status, col("method", "Method"), col("createdAt", "Date", "date")],
    empty: "No payments yet.",
    actions: [{ label: "Pay now", verb: "pay", fields: [{ name: "method", label: "Pay with", type: "select", required: true, defaultValue: "momo", options: [{ value: "momo", label: "MTN MoMo" }, { value: "airtel", label: "Airtel Money" }, { value: "card", label: "Card" }] }, { name: "phone", label: "Phone to charge", type: "tel", hint: "Not needed with a saved number." }] }],
  },
  {
    slug: "documents",
    api: "signatures",
    noDetail: true,
    title: "Documents to sign",
    columns: [col("name", "Document"), col("signedAt", "Signed", "date"), col("createdAt", "Sent", "date")],
    empty: "Nothing to sign.",
    actions: [{ label: "Sign", verb: "sign", extra: { method: "typed" }, fields: [{ name: "name", label: "Type your full name to sign", required: true }, { name: "agree", label: "I have read the document and agree to it.", type: "checkbox", required: true }] }],
  },
  {
    slug: "privacy",
    api: "data-requests",
    title: "Your data",
    columns: [col("kind", "Request"), status, col("createdAt", "Asked", "date"), col("url", "Download", "link")],
    empty: "You have not asked for anything.",
    create: { label: "Ask about my data", fields: [{ name: "kind", label: "I want", type: "select", required: true, options: [{ value: "export", label: "A copy of my data" }, { value: "erasure", label: "My data erased" }] }, REASON] },
  },
];

export const AREAS: Area[] = [
  {
    slug: "tenant",
    title: "Your rent",
    roles: ["tenant"],
    sections: [
      { slug: "rent", title: "My rent", columns: [ref, amount, col("balance", "Balance (RWF)", "money"), col("dueDate", "Due", "date"), status], empty: "Nothing to pay.", actions: [PAY, { label: "Ask for a payment plan", verb: "payment-plan", fields: [{ name: "instalments", label: "Number of instalments", type: "number", required: true }, REASON] }] },
      { slug: "receipts", title: "Receipts", columns: [ref, amount, date, file], empty: "No receipts yet." },
      { slug: "lease", title: "My lease", columns: [col("unit", "Unit"), col("startDate", "Starts", "date"), col("endDate", "Ends", "date"), col("rent", "Rent (RWF)", "money"), status, file], empty: "No lease on file.", actions: [SIGN, { label: "Ask to renew", verb: "renew", fields: [NOTE] }] },
      {
        slug: "maintenance",
        title: "Maintenance",
        columns: [col("title", "Request"), col("priority", "Priority"), status, date],
        empty: "No requests.",
        create: { label: "New request", fields: [{ name: "title", label: "What is wrong?", required: true }, { name: "description", label: "Details", type: "textarea", required: true }, { name: "priority", label: "How urgent?", type: "select", required: true, options: ["low", "normal", "urgent"] }, { name: "photo", label: "Photo", type: "file" }] },
        actions: [{ label: "Confirm the work is done", verb: "sign-off", fields: [NOTE] }],
      },
      { slug: "move-out", title: "Move-out", columns: [col("moveOutDate", "Move-out date", "date"), status, col("deposit", "Deposit (RWF)", "money"), col("deductions", "Deductions (RWF)", "money"), col("refund", "Refund (RWF)", "money")], empty: "You have not given notice.", create: { label: "Give notice", fields: [{ name: "moveOutDate", label: "Move-out date", type: "date", required: true }, REASON] }, actions: [{ label: "Book the exit inspection", verb: "inspection", fields: [{ name: "date", label: "Date", type: "date", required: true }] }] },
      { slug: "utilities", title: "Utilities and service charges", columns: [col("description", "Charge"), col("period", "Period"), amount, status], empty: "No charges yet." },
    ],
  },
  {
    slug: "landlord",
    title: "Your properties",
    roles: ["landlord"],
    sections: [
      { slug: "portfolio", title: "Portfolio", columns: [col("name", "Property"), col("units", "Units"), col("occupied", "Occupied"), col("income", "Income (RWF)", "money"), col("arrears", "Arrears (RWF)", "money")], empty: "No properties yet." },
      { slug: "statements", title: "Statements and payouts", columns: [col("period", "Period"), col("gross", "Collected (RWF)", "money"), col("fees", "Fees (RWF)", "money"), col("net", "Paid to you (RWF)", "money"), status, file], empty: "No statements yet.", actions: [{ label: "Approve", verb: "approve" }, { label: "Query", verb: "query", fields: [REASON] }] },
      { slug: "approvals", title: "Approvals", columns: [col("title", "Request"), col("property", "Property"), amount, status, date], empty: "Nothing waits for you.", actions: [{ label: "Approve", verb: "approve", fields: [NOTE] }, { label: "Reject", verb: "reject", fields: [REASON] }] },
      { slug: "documents", title: "Documents and expenses", columns: [col("name", "Document"), col("property", "Property"), date, file], empty: "No documents yet." },
      { slug: "tax", title: "Tax summary", columns: [col("year", "Year"), col("income", "Rental income (RWF)", "money"), col("withholding", "Withholding (RWF)", "money"), file], empty: "No tax summaries yet." },
    ],
  },
  {
    slug: "buyer",
    title: "Your tickets",
    roles: ["buyer"],
    sections: [
      {
        slug: "tickets",
        title: "My tickets",
        columns: [col("eventName", "Event"), col("type", "Ticket"), col("startsAt", "When", "date"), status, col("holder", "Name on ticket"), col("url", "Ticket and wallet pass", "link")],
        empty: "No tickets yet.",
        actions: [
          { label: "Transfer", verb: "transfer", fields: [{ name: "phone", label: "Their phone", type: "tel", required: true }, { name: "name", label: "Their name", required: true }] },
          { label: "Change the name", verb: "name-change", fields: [{ name: "name", label: "New name", required: true }] },
          { label: "Upgrade", verb: "upgrade", fields: [{ name: "ticketTypeId", label: "Upgrade to", type: "select", required: true }] },
          { label: "Exchange for another event", verb: "exchange", fields: [{ name: "exchangeTo", label: "Exchange for", type: "select", required: true }, { name: "reason", label: "Reason", type: "textarea" }] },
          { label: "Ask for a refund", verb: "refund", fields: [REASON] },
        ],
      },
      { slug: "transfers", noDetail: true, title: "Transfers and refunds", columns: [col("eventName", "Event"), col("kind", "Request"), status, date], empty: "No requests." },
      { slug: "waitlist", noDetail: true, title: "Waitlist and alerts", columns: [col("eventName", "Event"), status, date], empty: "You are not on any waitlist.", actions: [{ label: "Remove me", verb: "cancel" }] },
    ],
  },
  {
    slug: "agent",
    title: "Ticket agent",
    roles: ["agent"],
    sections: [
      { slug: "allocations", title: "Sell tickets", columns: [col("eventName", "Event"), col("type", "Ticket"), col("startsAt", "When", "date"), col("price", "Price (RWF)", "money"), col("left", "Left to sell"), col("sold", "Sold"), status], empty: "No tickets allocated to you.", actions: [{ label: "Sell", verb: "sell", fields: [{ name: "buyerName", label: "Buyer name", required: true }, { name: "phone", label: "Buyer phone", type: "tel", required: true }, { name: "qty", label: "Tickets", type: "number", required: true, defaultValue: "1" }] }] },
      { slug: "sales", title: "My sales", noDetail: true, columns: [col("ref", "Reference"), col("eventName", "Event"), col("buyer", "Buyer"), col("qty", "Tickets"), amount, date, status], empty: "No sales yet." },
      { slug: "float", title: "Float and commission", noDetail: true, columns: [col("name", "Account"), col("float", "Float left (RWF)", "money"), col("sold", "Sold (RWF)", "money"), col("commission", "Your commission (RWF)", "money"), col("commissionPercent", "Commission %"), status], empty: "No agent account yet." },
    ],
  },
  {
    slug: "customer",
    title: "Your orders",
    roles: ["customer", "business-customer"],
    sections: [
      { slug: "orders", title: "My orders", columns: [ref, col("total", "Total (RWF)", "money"), status, date, col("invoiceRef", "Invoice"), col("trackingUrl", "Tracking", "link")], empty: "No orders yet.", actions: [{ label: "Return or exchange", verb: "return", fields: [{ name: "resolution", label: "I want", type: "select", required: true, options: ["refund", "exchange"] }, REASON] }, { label: "Warranty or repair", verb: "warranty", fields: [{ name: "note", label: "What is wrong?", type: "textarea", required: true }, { name: "serial", label: "Serial number" }] }] },
      { slug: "returns", title: "Returns and exchanges", columns: [ref, col("order", "Order"), status, date], empty: "No returns." },
      { slug: "loyalty", title: "Loyalty and gift cards", columns: [col("description", "Item"), col("points", "Points"), col("balance", "Balance (RWF)", "money"), date], empty: "No points or gift cards yet." },
      { slug: "addresses", title: "Addresses", columns: [col("label", "Name"), col("address", "Address"), col("zone", "Zone")], empty: "No saved addresses.", create: { label: "Add address", fields: [{ name: "label", label: "Name", required: true, placeholder: "Home" }, { name: "address", label: "Address and landmarks", type: "textarea", required: true }] }, actions: [{ label: "Remove", verb: "remove" }] },
      { slug: "reviews", title: "My reviews", columns: [col("product", "Product"), col("rating", "Stars"), col("body", "Review"), status], empty: "No reviews yet.", create: { label: "Write a review", fields: [{ name: "product", label: "Product (from its web address)", required: true }, { name: "rating", label: "Stars", type: "select", required: true, options: ["5", "4", "3", "2", "1"] }, { name: "body", label: "Your review", type: "textarea" }] } },
      { slug: "business", title: "Business account", columns: [ref, col("kind", "Type"), col("total", "Total (RWF)", "money"), status, date, file], empty: "No quotes or statements yet.", actions: [{ label: "Accept quote", verb: "accept" }] },
    ],
  },
  {
    slug: "owner",
    title: "Your association",
    roles: ["unit-owner"],
    sections: [
      { slug: "contributions", title: "Contributions", columns: [col("association", "Association"), amount, col("dueDate", "Due", "date"), status, col("unit", "Unit"), col("period", "Month")], empty: "Nothing billed yet.", actions: [PAY] },
      { slug: "statements", title: "Fund statement", columns: [col("association", "Association"), col("collected", "Collected (RWF)", "money"), col("spent", "Spent (RWF)", "money"), col("balance", "Reserve fund (RWF)", "money"), col("paid", "You paid (RWF)", "money"), col("due", "You owe (RWF)", "money"), col("expenses", "Recent spending")], empty: "No statement yet." },
    ],
  },
  {
    slug: "contractor",
    title: "Your jobs",
    roles: ["contractor"],
    sections: [
      { slug: "work-orders", title: "Work orders", columns: [col("title", "Job"), ref, amount, status, date], empty: "No work orders.", actions: [{ label: "Start work", verb: "start" }, { label: "Mark done", verb: "done", fields: [{ name: "notes", label: "What was done", type: "textarea", required: true }, { name: "materials", label: "Materials used" }, { name: "minutes", label: "Time spent (minutes)", type: "number" }] }] },
      { slug: "quote-requests", title: "Quote requests", columns: [col("title", "Job"), ref, amount, status, date], empty: "No quote requests.", actions: [{ label: "Send quote", verb: "submit", fields: [{ name: "amount", label: "Total price (RWF)", type: "number", required: true }, { name: "leadDays", label: "Days to do it", type: "number", required: true }, NOTE] }] },
    ],
  },
  {
    slug: "supplier",
    title: "Your supply orders",
    roles: ["supplier", "contractor"],
    sections: [
      { slug: "purchase-orders", title: "Purchase orders", columns: [ref, col("total", "Total (RWF)", "money"), col("expectedDate", "Expected", "date"), status, file], empty: "No purchase orders.", actions: [{ label: "Confirm", verb: "confirm", fields: [{ name: "deliveryDate", label: "Delivery date", type: "date", required: true }, NOTE] }] },
      { slug: "deliveries", title: "Deliveries and invoices", columns: [ref, col("purchaseOrder", "Order"), amount, status, date], empty: "Nothing delivered yet.", create: { label: "Add invoice", fields: [{ name: "purchaseOrder", label: "Purchase order number", required: true }, { name: "ref", label: "Invoice number", required: true }, { name: "amount", label: "Amount (RWF)", type: "number", required: true }, { name: "date", label: "Delivery date", type: "date", required: true }] } },
      { slug: "quotes", title: "Quotes", columns: [ref, col("title", "Request"), col("closesAt", "Closes", "date"), status], empty: "No requests for quotation.", actions: [{ label: "Send quote", verb: "submit", fields: [{ name: "amount", label: "Total price (RWF)", type: "number", required: true }, { name: "leadDays", label: "Delivery in days", type: "number", required: true }, NOTE] }] },
    ],
  },
  {
    slug: "partner",
    title: "Your events",
    roles: ["artist", "promoter", "sponsor", "vendor"],
    sections: [
      {
        slug: "contracts",
        noDetail: true,
        title: "Events and contracts",
        columns: [col("eventName", "Event"), col("role", "Your role"), col("fee", "Fee (RWF)", "money"), status, file],
        empty: "No contracts yet.",
        actions: [
          { label: "Send me a signing code", verb: "send-code" },
          { label: "Sign", verb: "sign", fields: [{ name: "name", label: "Type your full name to sign", required: true }, { name: "code", label: "Code from SMS or email (if a document is attached)" }, { name: "agree", label: "I have read the offer and agree to it.", type: "checkbox", required: true }] },
          { label: "Decline", verb: "decline" },
        ],
      },
      { slug: "settlements", noDetail: true, title: "Settlements and payments", columns: [col("eventName", "Event"), amount, status, date, file], empty: "No settlements yet.", actions: [{ label: "Approve", verb: "approve" }, { label: "Query", verb: "query", fields: [REASON] }] },
      { slug: "deliverables", noDetail: true, title: "Deliverables and booths", columns: [col("title", "Item"), col("eventName", "Event"), col("dueDate", "Due", "date"), status], empty: "Nothing to deliver.", actions: [{ label: "Mark delivered", verb: "complete", fields: [NOTE] }] },
    ],
  },
];
