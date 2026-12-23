import type { Approval,Requisition,User } from "../../domain/index.ts";

/** Scope of the My work KPIs ("Today" ▾). */
export type HomeRange = "today" | "week" | "month";
export type Range = {
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  vs: string;
};

/** Relative change; undefined when there's no base to compare with. */
export const change = (now: number, before: number) =>
  before ? (now - before) / before : undefined;

export type HomeKpi = {
  id: string;
  label: string;
  value: number;
  money?: boolean;
  delta?: number;
  vs?: string;
  sub?: string;
  /** "1 needs your action" style badge. */
  flag?: string;
  href: string;
  trend?: number[];
};
/** My requisitions that need me: changes asked, or paid and still without receipts. */
export const needsMyAction = (r: Requisition) =>
  r.status === "changes-requested" || r.status === "paid";

export type PanelId =
  | "decisions"
  | "tasks"
  | "events"
  | "requests"
  | "activity"
  | "leases"
  | "stock"
  | "deadlines"
  | "people";
export type QuickActionId =
  | "sell"
  | "check-in"
  | "request-funds"
  | "log-task"
  | "new-event"
  | "approvals"
  | "record-rent"
  | "report-issue"
  | "new-lease"
  | "add-property"
  | "new-order"
  | "products"
  | "receive-stock"
  | "dashboard"
  | "reports"
  | "accounts"
  | "new-invoice"
  | "bills"
  | "reconcile"
  | "taxes"
  | "transactions"
  | "invite"
  | "roles"
  | "approval-rules"
  | "audit-log"
  | "contracts";

/** What My work shows for this person: quick actions, KPIs and panels by role and department. */
export function myWorkPlan(user: Pick<User, "role" | "department">): {
  actions: QuickActionId[];
  kpis: string[];
  panels: PanelId[];
} {
  const d = user.department;
  switch (user.role) {
    case "ceo":
      return {
        actions: ["dashboard", "approvals", "reports", "accounts"],
        kpis: ["approvals", "cash", "receivables", "bills-due"],
        panels: ["decisions", "tasks", "deadlines", "events", "activity"],
      };
    case "finance-manager":
      return {
        actions: ["new-invoice", "bills", "reconcile", "approvals"],
        kpis: ["approvals", "cash", "receivables", "bills-due"],
        panels: ["decisions", "tasks", "deadlines", "requests", "activity"],
      };
    case "accountant":
      return {
        actions: ["transactions", "new-invoice", "reconcile", "taxes"],
        kpis: ["cash", "receivables", "bills-due", "my-requests"],
        panels: ["tasks", "deadlines", "requests", "activity"],
      };
    case "system-admin":
      return {
        actions: ["invite", "roles", "approval-rules", "audit-log"],
        kpis: ["invites", "failed-logins", "audit-events", "my-requests"],
        panels: ["tasks", "people", "requests", "activity"],
      };
    case "auditor":
      return {
        actions: ["audit-log", "reports", "transactions", "contracts"],
        kpis: ["audit-events", "cash", "receivables", "access-ends"],
        panels: ["deadlines", "activity"],
      };
    case "door-staff":
      return {
        actions: ["check-in", "sell"],
        kpis: ["check-ins", "my-sales", "tickets", "events-week"],
        panels: ["events", "tasks", "activity"],
      };
    case "department-manager":
      if (d === "real-estate")
        return {
          actions: ["add-property", "record-rent", "report-issue", "approvals"],
          kpis: ["rent-collected", "arrears", "occupancy", "approvals"],
          panels: ["decisions", "tasks", "leases", "requests", "activity"],
        };
      if (d === "ecommerce")
        return {
          actions: ["new-order", "receive-stock", "products", "approvals"],
          kpis: ["shop-revenue", "orders", "low-stock", "approvals"],
          panels: ["decisions", "tasks", "stock", "requests", "activity"],
        };
      return {
        actions: ["new-event", "sell", "log-task", "approvals"],
        kpis: ["tickets", "ticket-revenue", "events-week", "approvals"],
        panels: ["decisions", "tasks", "events", "requests", "activity"],
      };
    default:
      if (d === "real-estate")
        return {
          actions: [
            "record-rent",
            "report-issue",
            "new-lease",
            "request-funds",
          ],
          kpis: ["rent-collected", "arrears", "maintenance", "my-requests"],
          panels: ["tasks", "leases", "requests", "activity"],
        };
      if (d === "ecommerce")
        return {
          actions: ["new-order", "receive-stock", "products", "request-funds"],
          kpis: ["orders", "shop-revenue", "to-ship", "my-requests"],
          panels: ["tasks", "stock", "requests", "activity"],
        };
      return {
        actions: ["sell", "check-in", "request-funds", "log-task"],
        kpis: ["tickets", "ticket-revenue", "events-week", "my-requests"],
        panels: ["tasks", "events", "requests", "activity"],
      };
  }
}

export type HomeTask = {
  id: string;
  kind: "event-task" | "receipts" | "changes" | "decision" | "maintenance";
  title: string;
  context: string;
  due: string;
  done: boolean;
  href: string;
  action: string;
  /** Event task id when it can be ticked off inline. */
  taskId?: string;
};

export const approvalHref = (a: Pick<Approval, "subject">) =>
  `/approvals/${a.subject.type}/${a.subject.ref}`;

export type StepDot = {
  label: string;
  state: "done" | "current" | "upcoming" | "blocked";
};

/** "Good morning" / "Good afternoon" / "Good evening" for an hour 0–23 (Kigali). */
export const greeting = (hour: number) =>
  hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
