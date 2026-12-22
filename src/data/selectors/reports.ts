import type { Module } from "../../domain/permissions.ts";

export type ReportCategory = "finance" | "real-estate" | "events" | "ecommerce" | "tax" | "operations";
export const REPORT_CATEGORIES: { value: ReportCategory; label: string; module: Module }[] = [
  { value: "finance", label: "Finance", module: "reports" },
  { value: "real-estate", label: "Real Estate", module: "real-estate" },
  { value: "events", label: "Events & Ticketing", module: "events" },
  { value: "ecommerce", label: "E-commerce", module: "ecommerce" },
  { value: "tax", label: "Tax (RRA)", module: "taxes" },
  { value: "operations", label: "Operations", module: "requisitions" },
];
export type Thumb = "bars" | "line" | "stacked" | "hbars" | "gauge" | "table" | "doc";
export type Report = { slug: string; title: string; description: string; category: ReportCategory; thumb: Thumb; refresh: "daily" | "live"; /** Built viewer (`/reports/...`) or the closest live list. */ href: string };

const r = (category: ReportCategory, slug: string, title: string, description: string, thumb: Thumb, href: string, refresh: Report["refresh"] = "daily"): Report => ({ slug, title, description, category, thumb, refresh, href });
/** The 36 standard reports. P&L, balance sheet and trial balance have viewers (`/reports/...`); the rest open the live list that already shows the figures. */
export const REPORTS: Report[] = [
  r("finance", "profit-loss", "Profit & loss", "Monthly performance and margins by department", "bars", "/reports/profit-loss"),
  r("finance", "balance-sheet", "Balance sheet", "Assets, liabilities and equity", "stacked", "/reports/balance-sheet"),
  r("finance", "cash-flow", "Cash flow", "Cash in and out by account", "line", "/finance/accounts"),
  r("finance", "aged-receivables", "Aged receivables", "Outstanding customer invoices by age", "bars", "/finance/invoices?status=overdue"),
  r("finance", "aged-payables", "Aged payables", "Supplier bills still to pay", "bars", "/finance/bills"),
  r("finance", "budget-vs-actual", "Budget vs actual", "Budget performance by department", "hbars", "/finance/budgets"),
  r("finance", "general-ledger", "General ledger", "Every transaction by account", "table", "/finance/transactions"),
  r("finance", "trial-balance", "Trial balance", "Ledger balances at period end", "table", "/reports/trial-balance"),
  r("finance", "expense-by-category", "Expense by category", "Where the money went", "hbars", "/finance/transactions?view=expense"),
  r("finance", "department-pnl", "Department P&L", "Profit per business unit", "stacked", "/reports/profit-loss?split=department"),
  r("real-estate", "rent-roll", "Rent roll", "Occupancy and rent by property", "table", "/real-estate/rent"),
  r("real-estate", "occupancy", "Occupancy by property", "Portfolio occupancy rate", "gauge", "/real-estate/properties"),
  r("real-estate", "landlord-statements", "Landlord statements", "Statements for all landlords", "doc", "/real-estate/landlords"),
  r("real-estate", "arrears", "Arrears", "Tenants behind on rent", "bars", "/real-estate/rent?tab=overdue"),
  r("real-estate", "lease-expiries", "Lease expiries", "Leases ending in the next 90 days", "table", "/real-estate/tenants"),
  r("real-estate", "maintenance-costs", "Maintenance costs", "Repair spend by property", "hbars", "/real-estate/maintenance?view=list"),
  r("real-estate", "service-charges", "Service charges", "Charges billed and collected", "table", "/real-estate/rent"),
  r("events", "event-pnl", "Event profit & loss", "Event financial performance", "bars", "/events/list"),
  r("events", "ticket-sales", "Ticket sales by type", "Sales by ticket category", "stacked", "/events/list"),
  r("events", "check-in-rate", "Check-in rate", "Attendance against tickets sold", "gauge", "/events/list"),
  r("events", "sponsor-revenue", "Sponsor revenue", "Sponsorship income by event", "hbars", "/finance/transactions?category=4300"),
  r("ecommerce", "sales-by-product", "Sales by product", "Top products by sales", "hbars", "/ecommerce/products"),
  r("ecommerce", "inventory-valuation", "Inventory valuation", "Stock value over time", "line", "/ecommerce/inventory"),
  r("ecommerce", "low-stock", "Low stock", "Products below reorder point", "table", "/ecommerce/inventory"),
  r("ecommerce", "orders-by-channel", "Orders by channel", "Shop, WhatsApp and phone orders", "stacked", "/ecommerce/orders"),
  r("ecommerce", "returns", "Returns", "Returns and refunds by reason", "bars", "/ecommerce/returns"),
  r("ecommerce", "customer-ltv", "Customer lifetime value", "Spend per customer", "hbars", "/ecommerce/customers"),
  r("ecommerce", "delivery-performance", "Delivery performance", "On-time deliveries by zone", "line", "/ecommerce/orders"),
  r("tax", "vat-summary", "VAT summary", "Output and input VAT per month", "line", "/taxes"),
  r("tax", "paye", "PAYE", "Employee tax per month", "bars", "/taxes?type=paye"),
  r("tax", "wht", "Withholding tax", "Tax withheld on rent and services", "bars", "/taxes?type=wht"),
  r("tax", "ebm-receipts", "EBM receipts", "Receipts issued through EBM", "table", "/finance/invoices"),
  r("operations", "requisitions-by-dept", "Requisitions by department", "Requests and spend by team", "hbars", "/requisitions?scope=all"),
  r("operations", "approval-times", "Approval times", "How long approvals take", "line", "/approvals"),
  r("operations", "spend-by-supplier", "Spend by supplier", "Top suppliers by amount paid", "hbars", "/ecommerce/suppliers"),
  r("operations", "audit-activity", "Audit activity", "Who changed what", "table", "/audit-log"),
];
/** "Report" = a viewer under /reports; "Live list" = a filtered page elsewhere (flow-audit D8). */
export const isViewer = (r: Pick<Report, "href">) => r.href.startsWith("/reports/");
export const reportBySlug = (slug: string) => REPORTS.find((x) => x.slug === slug);
