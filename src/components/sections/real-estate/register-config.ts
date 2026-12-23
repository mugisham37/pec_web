/** The real-estate registers (plan §6.1): what each console page lists, adds and does. API: /rentals/{slug}. */
import type { FieldSpec } from "../../blocks/auto-form";

export type Field = FieldSpec & { from?: string };
export type Act = { verb: string; label: string; when?: string[]; fields?: Field[]; /** Another API path for this row. */ path?: (row: Record<string, unknown>) => string | undefined };
export type Column = [key: string, label: string, kind?: "money" | "date" | "weekday" | "agent"];
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export type Register = { title: string; lead: string; columns: Column[]; create?: Field[]; actions?: Act[] };

const text = (name: string, label: string, required = true): Field => ({ name, label, required });
const area = (name: string, label: string, required = false, hint?: string): Field => ({ name, label, type: "textarea", required, hint });
const num = (name: string, label: string, required = true): Field => ({ name, label, type: "number", required });
const date = (name: string, label: string, required = true): Field => ({ name, label, type: "date", required });
const tick = (name: string, label: string): Field => ({ name, label, type: "checkbox" });
const phone: Field = { name: "phone", label: "Phone", type: "tel", required: true };
const pick = (name: string, label: string, from: string, required = true): Field => ({ name, label, type: "select", from, required });
const choose = (name: string, label: string, options: string[]): Field => ({ name, label, type: "select", options, defaultValue: options[0], required: true });
const act = (verb: string, label: string, when?: string[], fields?: Field[]): Act => ({ verb, label, when, fields });
const PAY = [choose("method", "Pay with", ["bank", "cash", "momo"])];
const lease = pick("leaseId", "Lease", "leases");

export const REGISTERS: Record<string, Register> = {
  listings: {
    title: "Listings",
    lead: "Publish vacant units and properties for sale on the public site.",
    columns: [["title", "Title"], ["kind", "For"], ["amount", "Price", "money"], ["district", "District"]],
    create: [choose("kind", "For", ["rent", "sale"]), pick("unitId", "Unit", "units", false), pick("propertyId", "Or whole property", "properties", false), text("title", "Title"), num("price", "Price (RWF, blank = unit rent)", false), area("description", "Description"), date("availableFrom", "Available from", false), num("bedrooms", "Bedrooms", false), num("bathrooms", "Bathrooms", false), text("features", "Features, comma separated", false), tick("furnished", "Furnished"), tick("parking", "Parking"), tick("featured", "Featured")],
    actions: [act("publish", "Publish", ["draft", "unpublished", "let"]), act("unpublish", "Unpublish", ["published"]), act("let", "Mark let", ["published"]), act("photo", "Add photo", undefined, [{ name: "uploadKey", label: "Photo", type: "file", required: true }])],
  },
  leads: {
    title: "Leads",
    lead: "Enquiries from the website, phone and walk-ins.",
    columns: [["name", "Name"], ["phone", "Phone"], ["interest", "Interest"], ["source", "Source"], ["district", "District"]],
    create: [text("name", "Name"), { ...phone, required: false }, choose("source", "Source", ["phone", "walk-in", "referral", "listing-site", "website"]), choose("interest", "Looking to", ["rent", "sale", "landlord"]), area("note", "Note")],
    actions: [act("contact", "Contacted", ["new"]), act("qualify", "Qualify", ["new", "contacted"]), act("convert", "Converted", ["contacted", "qualified"]), act("lose", "Lost", undefined, [text("reason", "Reason")])],
  },
  viewings: {
    title: "Viewings",
    lead: "Booked viewings by agent. One agent cannot be in two places at once.",
    columns: [["at", "When", "date"], ["name", "Visitor"], ["phone", "Phone"], ["outcome", "Outcome"]],
    create: [pick("unitId", "Unit", "units"), pick("assigneeId", "Agent", "agents"), { ...date("at", "Date and time"), type: "text", placeholder: "2027-01-15T10:00" }, text("name", "Visitor"), phone],
    actions: [act("done", "Done", ["booked"], [text("outcome", "Outcome")]), act("no-show", "No show", ["booked"]), act("cancel", "Cancel", ["booked"])],
  },
  availability: {
    title: "Viewing hours",
    lead: "When each agent takes viewings: weekly hours, plus exceptions for a date. Without hours an agent offers 10:00, 14:00 and 16:00, Monday to Saturday.",
    columns: [["assigneeId", "Agent", "agent"], ["weekday", "Weekday", "weekday"], ["date", "Exception on", "date"], ["from", "From"], ["to", "To"], ["off", "Day off"]],
    create: [
      pick("assigneeId", "Agent", "agents"),
      { name: "weekday", label: "Every week on", type: "select", options: WEEKDAYS.map((label, i) => ({ value: String(i), label })) },
      date("date", "Or only on this date", false),
      { name: "from", label: "From", defaultValue: "09:00", required: true },
      { name: "to", label: "To", defaultValue: "17:00", required: true },
      tick("off", "Not available (day off)"),
    ],
    actions: [act("remove", "Remove", ["active"])],
  },
  applications: {
    title: "Applications",
    lead: "Screen, decide, take the holding deposit, then draft and sign the lease.",
    columns: [["ref", "Ref"], ["name", "Applicant"], ["monthlyIncome", "Monthly income", "money"], ["employer", "Employer"], ["holdingDeposit", "Holding deposit", "money"], ["leaseRef", "Lease"]],
    actions: [
      act("screen", "Screen", ["submitted", "screening"], [tick("idVerified", "ID verified"), tick("incomeVerified", "Income verified"), tick("referencesChecked", "References checked"), area("note", "Note")]),
      act("approve", "Approve", ["screening"], [num("holdingDeposit", "Holding deposit (RWF, blank = one month)", false), text("reason", "Note", false)]),
      act("decline", "Decline", ["submitted", "screening", "approved"], [area("reason", "Reason", true)]),
      act("lease", "Draft lease", ["approved", "deposit-paid"], [date("start", "Starts"), num("months", "Months"), num("rent", "Monthly rent (RWF)"), num("deposit", "Deposit (RWF)"), num("dueDay", "Due day (1-28)")]),
      { verb: "send", label: "Send lease to sign", when: ["leased"], path: (r) => (r.leaseRef ? `/leases/${r.leaseRef}/send-for-signature` : undefined) },
      { verb: "activate", label: "Activate signed lease", when: ["leased"], path: (r) => (r.leaseRef ? `/leases/${r.leaseRef}/activate` : undefined) },
    ],
  },
  "condition-reports": {
    title: "Condition reports",
    lead: "Room by room at move-in and move-out.",
    columns: [["ref", "Ref"], ["type", "Type"], ["keys", "Keys"], ["electricity", "Electricity"], ["water", "Water"]],
    create: [lease, choose("type", "Type", ["move-in", "move-out"]), area("rooms", "Rooms", true, "One per line: Kitchen: good"), text("electricity", "Electricity reading", false), text("water", "Water reading", false), num("keys", "Keys handed", false)],
    actions: [act("sign", "Sign", ["draft"], [text("tenantName", "Tenant's full name")])],
  },
  "move-outs": {
    title: "Move-outs",
    lead: "Notices from tenants, exit inspections and unit turnaround.",
    columns: [["ref", "Ref"], ["dueOn", "Moves out", "date"], ["reason", "Reason"], ["requestedInspection", "Asked inspection", "date"], ["inspectionRef", "Inspection"], ["earlyExit", "Early, no break clause"]],
    create: [lease, date("moveOutDate", "Move-out date"), text("reason", "Reason")],
    actions: [act("acknowledge", "Acknowledge", ["requested"]), act("inspection", "Book exit inspection", undefined, [date("date", "Date")]), act("turned-around", "Unit ready, list again", ["acknowledged"])],
  },
  settlements: {
    title: "Deposit settlements",
    lead: "Deductions, Finance approval and the refund.",
    columns: [["ref", "Ref"], ["held", "Held", "money"], ["unpaid", "Unpaid charges", "money"], ["amount", "Refund", "money"]],
    create: [lease, area("deductions", "Deductions", false, "One per line: Broken window: 20000")],
    actions: [act("submit", "Submit", ["draft"]), act("approve", "Approve", ["pending-approval"]), act("pay", "Pay refund", ["approved"], PAY)],
  },
  notices: {
    title: "Notices",
    lead: "Legal periods are checked when a notice is sent.",
    columns: [["ref", "Ref"], ["type", "Type"], ["dueOn", "Effective", "date"], ["body", "Text"], ["proof", "Proof"]],
    create: [lease, choose("type", "Type", ["vacate", "rent-change", "inspection", "entry", "general"]), area("body", "Text", true), date("effectiveOn", "Takes effect")],
    actions: [act("send", "Send", ["draft"]), act("acknowledge", "Record proof", ["sent"], [text("proof", "Delivery proof or signed copy")])],
  },
  sublets: {
    title: "Sub-let requests",
    lead: "Approve or refuse sub-letting.",
    columns: [["ref", "Ref"], ["subtenant", "Sub-tenant"], ["phone", "Phone"], ["reason", "Reason"]],
    create: [lease, text("subtenant", "Sub-tenant"), { ...phone, required: false }, text("reason", "Reason")],
    actions: [act("approve", "Approve", ["requested"]), act("reject", "Reject", ["requested"])],
  },
  "charge-pools": {
    title: "Service charges",
    lead: "Shared costs split over a property, billed monthly and trued up yearly.",
    columns: [["name", "Pool"], ["monthly", "Monthly", "money"], ["split", "Split"], ["lastBilled", "Last billed"]],
    create: [pick("propertyId", "Property", "properties"), text("name", "Name"), num("monthly", "Monthly budget (RWF)"), choose("split", "Split by", ["size", "equal"])],
    actions: [act("bill", "Bill this month", ["active"]), act("true-up", "Year true-up", undefined, [num("year", "Year"), num("actual", "Actual cost (RWF)")]), act("stop", "Stop", ["active"])],
  },
  meters: {
    title: "Meters",
    lead: "REG and WASAC meters and the rate re-billed to tenants.",
    columns: [["number", "Meter"], ["type", "Type"], ["rate", "Rate per unit", "money"]],
    create: [pick("unitId", "Unit", "units"), choose("type", "Type", ["electricity", "water"]), text("number", "Meter number"), num("rate", "Rate per unit (RWF)"), num("initial", "Reading today", false)],
    actions: [act("retire", "Retire", ["active"])],
  },
  readings: {
    title: "Meter readings",
    lead: "Each reading bills the units used to the current tenant.",
    columns: [["date", "Date", "date"], ["value", "Reading"], ["used", "Used"], ["amount", "Billed", "money"]],
    create: [pick("meterId", "Meter", "meters"), num("value", "Reading"), date("date", "Date", false)],
  },
  tokens: {
    title: "Prepaid tokens",
    lead: "Tokens bought for prepaid meters.",
    columns: [["createdAt", "Date", "date"], ["token", "Token"], ["amount", "Amount", "money"]],
    create: [pick("meterId", "Meter", "meters"), text("token", "Token"), num("amount", "Amount (RWF)")],
  },
  "fx-rates": {
    title: "USD rates",
    lead: "The latest rate prices this month's USD rent and is kept on each invoice.",
    columns: [["date", "Date", "date"], ["rate", "RWF per USD"], ["source", "Source"]],
    create: [date("date", "Date"), num("rate", "RWF per USD"), text("source", "Source", false)],
  },
  "payment-plans": {
    title: "Payment plans",
    lead: "Instalment agreements for arrears. An active plan pauses collections.",
    columns: [["ref", "Ref"], ["amount", "Owed", "money"], ["instalments", "Instalments"], ["reason", "Reason"]],
    create: [lease, num("instalments", "Instalments"), text("reason", "Note", false)],
    actions: [act("approve", "Approve", ["requested"]), act("reject", "Reject", ["requested"]), act("complete", "Completed", ["active"]), act("broken", "Broken", ["active"])],
  },
  collections: {
    title: "Collections",
    lead: "Reminder, demand, final notice, legal. Advances by itself each day.",
    columns: [["ref", "Ref"], ["createdAt", "Opened", "date"], ["updatedAt", "Last step", "date"]],
    create: [lease],
    actions: [act("advance", "Next stage", ["reminder", "demand", "final-notice"]), act("note", "Log contact", undefined, [area("note", "Call, visit or SMS", true)]), act("close", "Close")],
  },
  quotes: {
    title: "Contractor quotes",
    lead: "Over the owner's limit, accepting a quote asks the landlord first.",
    columns: [["ref", "Ref"], ["title", "Repair"], ["contractor", "Contractor"], ["amount", "Price", "money"]],
    create: [pick("ticketRef", "Repair", "tickets"), pick("contractorId", "Contractor", "contractors"), num("amount", "Price if already quoted (RWF)", false)],
    actions: [act("submit", "Record price", ["requested", "submitted"], [num("amount", "Price (RWF)")]), act("accept", "Accept", ["submitted"]), act("reject", "Reject", ["requested", "submitted"])],
  },
  "work-orders": {
    title: "Contractor jobs",
    lead: "Issued work, completion, tenant sign-off and the bill.",
    columns: [["ref", "Ref"], ["title", "Job"], ["contractor", "Contractor"], ["amount", "Approved", "money"], ["signedBy", "Signed off by"]],
    actions: [act("done", "Mark done", ["issued"], [area("notes", "What was done", true)]), act("sign-off", "Sign off", ["done"], [text("signedBy", "Signed by")]), act("bill", "Match bill", ["done", "signed-off"], [num("cost", "Bill (RWF)"), choose("chargeTo", "Charge to", ["landlord", "tenant", "pec"])])],
  },
  inspections: {
    title: "Inspections",
    lead: "Scheduled checks; findings become repair requests.",
    columns: [["ref", "Ref"], ["type", "Type"], ["dueOn", "Date", "date"]],
    create: [pick("unitId", "Unit", "units", false), pick("leaseId", "Or lease (tenant is told)", "leases", false), choose("type", "Type", ["periodic", "move-in", "move-out"]), date("date", "Date"), pick("assigneeId", "Who", "agents", false), area("checklist", "Checklist, one per line")],
    actions: [act("complete", "Complete", ["scheduled"], [num("score", "Score (1-5)"), area("notes", "Notes"), area("findings", "Follow-up jobs, one per line")]), act("cancel", "Cancel", ["scheduled"])],
  },
  preventive: {
    title: "Preventive schedules",
    lead: "Lifts, generators, pumps and fire equipment. Due work becomes a repair request.",
    columns: [["title", "Task"], ["everyMonths", "Every (months)"], ["dueOn", "Next", "date"]],
    create: [pick("propertyId", "Property", "properties"), text("title", "Task"), num("everyMonths", "Every how many months"), date("nextDue", "Next due")],
    actions: [act("stop", "Stop", ["active"])],
  },
  contractors: {
    title: "Contractors",
    lead: "Trades, rates and expiry dates. They see their jobs in their account.",
    columns: [["name", "Name"], ["trades", "Trades"], ["phone", "Phone"], ["insuranceExpiry", "Insurance ends", "date"], ["licenceExpiry", "Licence ends", "date"]],
    create: [text("name", "Name"), phone, text("trades", "Trades"), num("rate", "Day rate (RWF)", false), date("insuranceExpiry", "Insurance expires", false), date("licenceExpiry", "Licence expires", false)],
    actions: [act("rate", "Rate", undefined, [num("stars", "Stars (1-5)")]), act("suspend", "Suspend", ["active"]), act("reinstate", "Reinstate", ["suspended"])],
  },
  assets: {
    title: "Assets",
    lead: "Equipment, warranty and service history per property.",
    columns: [["name", "Asset"], ["serial", "Serial"], ["supplier", "Supplier"], ["warrantyUntil", "Warranty", "date"]],
    create: [pick("propertyId", "Property", "properties"), text("name", "Name"), text("serial", "Serial", false), text("supplier", "Supplier", false), date("warrantyUntil", "Warranty until", false)],
    actions: [act("service", "Log service", undefined, [date("date", "Date"), text("note", "What was done")]), act("retire", "Retire", ["in-service"])],
  },
  agreements: {
    title: "Management agreements",
    lead: "Fee, services, repair approval limit and term.",
    columns: [["landlord", "Landlord"], ["feePct", "Fee %"], ["approvalLimit", "Approval limit", "money"], ["end", "Ends", "date"]],
    create: [pick("landlordId", "Landlord", "landlords"), num("feePct", "Fee %"), text("services", "Services", false), num("approvalLimit", "Repairs without asking, up to (RWF)"), date("start", "Starts"), date("end", "Ends")],
    actions: [act("sign", "Record signature", ["draft"], [text("signedBy", "Signed by")]), act("end", "End", ["signed"])],
  },
  approvals: {
    title: "Owner approvals",
    lead: "Repairs waiting for the landlord. Record their answer here if they call.",
    columns: [["title", "Repair"], ["property", "Property"], ["amount", "Amount", "money"]],
    actions: [act("approve", "Approve", ["pending"], [text("note", "Note", false)]), act("reject", "Reject", ["pending"], [text("reason", "Reason")])],
  },
  expenses: {
    title: "Expenses for landlords",
    lead: "Paid by PEC and taken from the next payout.",
    columns: [["date", "Date", "date"], ["description", "What"], ["amount", "Amount", "money"]],
    create: [pick("propertyId", "Property", "properties"), text("description", "What was paid"), num("amount", "Amount (RWF)"), choose("method", "Paid by", ["bank", "cash", "momo"])],
  },
  offers: {
    title: "Offers",
    lead: "Offers on sales. Accepting one opens the due diligence list.",
    columns: [["dealRef", "Sale"], ["buyerName", "Buyer"], ["phone", "Phone"], ["amount", "Offer", "money"]],
    create: [pick("dealRef", "Sale", "deals"), text("buyerName", "Buyer"), phone, num("amount", "Offer (RWF)")],
    actions: [act("accept", "Accept", ["made"], [text("agreementDocument", "Signed sale agreement (name or reference)")]), act("reject", "Reject", ["made"])],
  },
  checklist: {
    title: "Due diligence",
    lead: "Title search, mortgage, notary and land transfer.",
    columns: [["dealRef", "Sale"], ["item", "Step"], ["note", "Note"]],
    create: [pick("dealRef", "Sale", "deals"), choose("item", "Step", ["title-search", "mortgage", "notary", "land-transfer"])],
    actions: [act("done", "Done", ["open"], [text("note", "Note", false)])],
  },
  "co-agents": {
    title: "Co-agents",
    lead: "Commission split on shared sales.",
    columns: [["dealRef", "Sale"], ["name", "Agent"], ["sharePct", "Share %"], ["amount", "Owed", "money"], ["billRef", "Bill"]],
    create: [pick("dealRef", "Sale", "deals"), text("name", "Agent"), num("sharePct", "Share of commission %")],
  },
  instalments: {
    title: "Buyer instalments",
    lead: "Schedules for sales and off-plan reservations.",
    columns: [["ref", "Ref"], ["dueOn", "Due", "date"], ["amount", "Amount", "money"], ["dealRef", "Sale"], ["reservationRef", "Reservation"]],
    create: [pick("dealRef", "Sale", "deals", false), pick("reservationId", "Or reservation", "reservations", false), num("amount", "Amount (RWF)"), date("dueOn", "Due")],
    actions: [act("pay", "Record payment", ["due"], PAY)],
  },
  projects: {
    title: "Developments",
    lead: "Off-plan projects.",
    columns: [["name", "Project"], ["district", "District"], ["description", "Description"]],
    create: [text("name", "Name"), text("district", "District"), area("description", "Description"), area("blocks", "Blocks, one per line")],
    actions: [act("complete", "Complete", ["selling"])],
  },
  "project-units": {
    title: "Development units",
    lead: "Units for sale off-plan.",
    columns: [["label", "Unit"], ["block", "Block"], ["price", "Price", "money"]],
    create: [pick("projectId", "Project", "projects"), text("label", "Unit label"), text("block", "Block", false), num("price", "Price (RWF)")],
  },
  reservations: {
    title: "Reservations",
    lead: "A reservation holds the unit and lays out the instalments.",
    columns: [["ref", "Ref"], ["name", "Buyer"], ["amount", "Price", "money"], ["deposit", "Deposit", "money"]],
    create: [pick("projectUnitId", "Unit", "projectUnits"), text("name", "Buyer"), phone, num("deposit", "Deposit (RWF)"), num("instalments", "Monthly instalments")],
    actions: [act("handover", "Hand over", ["reserved"])],
  },
  associations: {
    title: "Owners' associations",
    lead: "One per building. Spend from the reserve fund here.",
    columns: [["ref", "Ref"], ["name", "Name"], ["lastSpent", "Last spent on"]],
    create: [pick("propertyId", "Property", "properties"), text("name", "Name")],
    actions: [act("spend", "Spend from reserve", ["active"], [pick("accountId", "Paid from", "moneyAccounts"), num("amount", "Amount (RWF)"), text("description", "What for"), date("date", "Date", false)])],
  },
  members: {
    title: "Unit owners",
    lead: "Who owns each unit. Owners see their contributions and the fund statement in their account.",
    columns: [["name", "Owner"], ["phone", "Phone"], ["unit", "Unit"], ["association", "Association"]],
    create: [pick("associationId", "Association", "associations"), pick("unitId", "Unit", "units"), text("name", "Owner"), phone, { name: "email", label: "Email", type: "email" }],
    actions: [act("remove", "No longer owner", ["active"])],
  },
  "association-budgets": {
    title: "Association budgets",
    lead: "The year's amount, billed monthly to unit owners by floor area.",
    columns: [["association", "Association"], ["year", "Year"], ["amount", "Year total", "money"], ["billed", "Last billed (units)"]],
    create: [pick("associationId", "Association", "associations"), num("year", "Year"), num("amount", "Amount for the year (RWF)")],
    actions: [act("approve", "Approve", ["draft"]), act("bill", "Bill this month", ["approved"])],
  },
  contributions: {
    title: "Contributions",
    lead: "Monthly contributions billed to unit owners.",
    columns: [["ref", "Ref"], ["owner", "Owner"], ["unit", "Unit"], ["period", "Month"], ["amount", "Amount", "money"]],
  },
  "fund-expenses": {
    title: "Reserve fund spending",
    lead: "What was paid out of each association's reserve fund.",
    columns: [["date", "Date", "date"], ["association", "Association"], ["description", "What"], ["amount", "Amount", "money"]],
  },
  compliance: {
    title: "Property compliance",
    lead: "Titles (UPI), permits, insurance, claims, valuations and property tax with due dates.",
    columns: [["type", "Type"], ["number", "Number"], ["district", "District"], ["dueOn", "Due", "date"], ["amount", "Amount", "money"]],
    create: [pick("propertyId", "Property", "properties"), choose("type", "Type", ["title", "permit", "insurance", "claim", "valuation", "property-tax"]), text("number", "Number or UPI", false), text("district", "District", false), date("dueOn", "Due or expires", false), num("amount", "Amount (RWF)", false), area("note", "Note")],
    actions: [act("done", "Done", ["open"]), act("reopen", "Reopen", ["done"])],
  },
};
