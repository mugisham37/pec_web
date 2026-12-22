import type { Approval, Requisition, User } from "../../domain/index.ts";
import { can } from "../../domain/permissions.ts";
import { addDays, kigaliDate, today, weekday } from "../clock.ts";
import type { DB } from "../schema.ts";
import { receivables } from "./finance.ts";
import { approvalsFor, requisitionTotal } from "./operations.ts";
import { arrearsAging, leasesExpiring, occupancy } from "./real-estate.ts";
import { productStock, salesKpis } from "./ecommerce.ts";
import { cashPosition } from "./finance.ts";

/** Scope of the My work KPIs ("Today" ▾). */
export type HomeRange = "today" | "week" | "month";
export type Range = {
  from: string;
  to: string;
  prevFrom: string;
  prevTo: string;
  vs: string;
};

/** Today vs yesterday; last 7 days vs the 7 before; last 30 days vs the 30 before (rolling, so early in a week there is still data). */
export function homeRange(range: HomeRange, asOf = today()): Range {
  const n = range === "today" ? 1 : range === "week" ? 7 : 30;
  const from = addDays(asOf, 1 - n);
  return { from, to: asOf, prevFrom: addDays(from, -n), prevTo: addDays(from, -1), vs: range === "today" ? "vs yesterday" : `vs previous ${n} days` };
}

/** Relative change; undefined when there's no base to compare with. */
export const change = (now: number, before: number) =>
  before ? (now - before) / before : undefined;

const inRange = (iso: string, from: string, to: string) => {
  const d = kigaliDate(iso);
  return d >= from && d <= to;
};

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

/** Daily values for the last 7 days ending `to` (sparkline). */
const daily = (to: string, fn: (d: string) => number) =>
  Array.from({ length: 7 }, (_, i) => fn(addDays(to, i - 6)));

const OPEN_REQ: Requisition["status"][] = [
  "draft",
  "pending-approval",
  "changes-requested",
  "approved",
  "paid",
];
/** My requisitions that need me: changes asked, or paid and still without receipts. */
export const needsMyAction = (r: Requisition) =>
  r.status === "changes-requested" || r.status === "paid";

function kpi(db: DB, user: User, id: string, r: Range): HomeKpi | undefined {
  switch (id) {
    case "tickets": {
      const sold = (f: string, t: string) =>
        db.ticketSales
          .filter((s) => s.status === "paid" && inRange(s.soldAt, f, t))
          .reduce((n, s) => n + s.qty, 0);
      return {
        id,
        label: "Tickets sold",
        value: sold(r.from, r.to),
        delta: change(sold(r.from, r.to), sold(r.prevFrom, r.prevTo)),
        vs: r.vs,
        href: "/events/list",
        trend: daily(r.to, (d) => sold(d, d)),
      };
    }
    case "ticket-revenue": {
      const rev = (f: string, t: string) =>
        db.ticketSales
          .filter((s) => s.status === "paid" && inRange(s.soldAt, f, t))
          .reduce((n, s) => n + s.total, 0);
      return {
        id,
        label: "Ticket revenue",
        value: rev(r.from, r.to),
        money: true,
        delta: change(rev(r.from, r.to), rev(r.prevFrom, r.prevTo)),
        vs: r.vs,
        href: "/finance/transactions?type=in",
        trend: daily(r.to, (d) => rev(d, d)),
      };
    }
    case "my-sales": {
      const mine = (f: string, t: string) =>
        db.ticketSales.filter(
          (s) =>
            s.sellerId === user.id &&
            s.status === "paid" &&
            inRange(s.soldAt, f, t),
        );
      const now = mine(r.from, r.to);
      return {
        id,
        label: "My ticket sales",
        value: now.reduce((n, s) => n + s.total, 0),
        money: true,
        sub: `${now.reduce((n, s) => n + s.qty, 0)} tickets`,
        href: "/events/sell",
      };
    }
    case "check-ins": {
      const n = (f: string, t: string) =>
        db.checkIns.filter((c) => inRange(c.at, f, t)).length;
      return {
        id,
        label: "Guests checked in",
        value: n(r.from, r.to),
        delta: change(n(r.from, r.to), n(r.prevFrom, r.prevTo)),
        vs: r.vs,
        href: "/events/list",
      };
    }
    case "events-week": {
      const t = today();
      const list = db.events
        .filter(
          (e) =>
            e.status !== "cancelled" &&
            kigaliDate(e.startsAt) >= t &&
            kigaliDate(e.startsAt) <= addDays(t, 6),
        )
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
      const next = list[0];
      const day = next
        ? ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][
            weekday(kigaliDate(next.startsAt))
          ]
        : "";
      return {
        id,
        label: "Events in the next 7 days",
        value: list.length,
        sub: next ? `Next: ${next.name} · ${day}` : "Nothing scheduled",
        href: "/events/list",
      };
    }
    case "my-requests": {
      const mine = db.requisitions.filter(
        (x) => x.requesterId === user.id && OPEN_REQ.includes(x.status),
      );
      const action = mine.filter(needsMyAction).length;
      return {
        id,
        label: "My open requests",
        value: mine.reduce((n, x) => n + requisitionTotal(x), 0),
        money: true,
        sub: `${mine.length} open request${mine.length === 1 ? "" : "s"}`,
        flag: action
          ? `${action} need${action === 1 ? "s" : ""} your action`
          : undefined,
        href: "/requisitions?scope=mine",
      };
    }
    case "approvals": {
      const list = approvalsFor(db, user);
      return {
        id,
        label: "Waiting for your decision",
        value: list.length,
        sub: list.length
          ? `${list.reduce((n, a) => n + a.amount, 0).toLocaleString("en-US")} RWF in total`
          : "You're all caught up",
        href: "/approvals",
      };
    }
    case "rent-collected": {
      const sum = (f: string, t: string) =>
        db.rentPayments
          .filter((p) => inRange(p.paidAt, f, t))
          .reduce((n, p) => n + p.amount, 0);
      return {
        id,
        label: "Rent collected",
        value: sum(r.from, r.to),
        money: true,
        delta: change(sum(r.from, r.to), sum(r.prevFrom, r.prevTo)),
        vs: r.vs,
        href: "/real-estate/rent",
        trend: daily(r.to, (d) => sum(d, d)),
      };
    }
    case "arrears": {
      const a = arrearsAging(db);
      return {
        id,
        label: "Rent overdue",
        value: a.total,
        money: true,
        sub: `${a.rows.length} tenant${a.rows.length === 1 ? "" : "s"} behind`,
        href: "/real-estate/rent?status=overdue",
      };
    }
    case "occupancy": {
      const o = occupancy(db);
      return {
        id,
        label: "Vacant units",
        value: o.vacant,
        sub: `${Math.round(o.rate * 100)}% occupied`,
        href: "/real-estate/properties",
      };
    }
    case "maintenance": {
      const open = db.maintenance.filter(
        (m) =>
          m.status !== "done" &&
          m.status !== "cancelled" &&
          (user.role !== "department-staff" ||
            m.assigneeId === user.id ||
            m.createdBy === user.id),
      );
      const urgent = open.filter(
        (m) => m.priority === "urgent" || m.priority === "high",
      ).length;
      return {
        id,
        label:
          user.role === "department-staff"
            ? "My maintenance tickets"
            : "Open maintenance",
        value: open.length,
        flag: urgent ? `${urgent} high priority` : undefined,
        href: "/real-estate/maintenance",
      };
    }
    case "orders": {
      const n = (f: string, t: string) =>
        db.orders.filter((o) => inRange(o.placedAt, f, t)).length;
      return {
        id,
        label: "Orders placed",
        value: n(r.from, r.to),
        delta: change(n(r.from, r.to), n(r.prevFrom, r.prevTo)),
        vs: r.vs,
        href: "/ecommerce/orders",
        trend: daily(r.to, (d) => n(d, d)),
      };
    }
    case "shop-revenue": {
      const now = salesKpis(db, r.from, r.to).revenue;
      return {
        id,
        label: "Shop revenue",
        value: now,
        money: true,
        delta: change(now, salesKpis(db, r.prevFrom, r.prevTo).revenue),
        vs: r.vs,
        href: "/ecommerce",
        trend: daily(r.to, (d) => salesKpis(db, d, d).revenue),
      };
    }
    case "to-ship": {
      const list = db.orders.filter(
        (o) => o.status === "confirmed" || o.status === "processing",
      );
      return {
        id,
        label: "Orders to ship",
        value: list.length,
        sub: `${db.orders.filter((o) => o.status === "pending").length} waiting for confirmation`,
        href: "/ecommerce/orders?status=processing",
      };
    }
    case "low-stock": {
      const s = productStock(db);
      const low = s.filter((p) => p.state !== "in-stock");
      return {
        id,
        label: "Low or out of stock",
        value: low.length,
        flag: low.some((p) => p.state === "out")
          ? `${low.filter((p) => p.state === "out").length} out of stock`
          : undefined,
        href: "/ecommerce/inventory",
      };
    }
    case "cash": {
      const c = cashPosition(db);
      return {
        id,
        label: "Cash available",
        value: c.total,
        money: true,
        sub: `Across ${c.rows.length} accounts`,
        href: "/finance/accounts",
      };
    }
    case "receivables": {
      const a = receivables(db);
      const late = a.total - a.current;
      return {
        id,
        label: "Owed to us (invoices)",
        value: a.total,
        money: true,
        flag: late ? `${late.toLocaleString("en-US")} RWF overdue` : undefined,
        href: "/finance/invoices",
      };
    }
    case "bills-due": {
      const t = today();
      const due = db.bills.filter(
        (b) => b.status === "approved" && b.dueDate <= addDays(t, 7),
      );
      return {
        id,
        label: "Bills due in 7 days",
        value: due.reduce((n, b) => n + b.net + b.vat - b.withholding, 0),
        money: true,
        sub: `${due.length} bill${due.length === 1 ? "" : "s"}`,
        flag: due.some((b) => b.dueDate < t) ? "Some are overdue" : undefined,
        href: "/finance/bills",
      };
    }
    case "invites": {
      const invited = db.users.filter((u) => u.status === "invited");
      return {
        id,
        label: "Invites not accepted",
        value: invited.length,
        sub: `${db.users.filter((u) => u.status === "active").length} active people`,
        href: "/settings/users",
      };
    }
    case "failed-logins": {
      const n = (f: string, t: string) =>
        db.loginEvents.filter((e) => !e.success && inRange(e.at, f, t)).length;
      return {
        id,
        label: "Failed sign-ins (7 days)",
        value: n(addDays(today(), -6), today()),
        href: "/audit-log",
      };
    }
    case "audit-events": {
      const n = (f: string, t: string) =>
        db.auditEvents.filter((e) => inRange(e.at, f, t)).length;
      return {
        id,
        label: "Recorded changes",
        value: n(r.from, r.to),
        delta: change(n(r.from, r.to), n(r.prevFrom, r.prevTo)),
        vs: r.vs,
        href: "/audit-log",
      };
    }
    case "access-ends": {
      if (!user.accessEndsAt) return undefined;
      const days = Math.max(
        0,
        Math.round(
          (Date.parse(user.accessEndsAt) - Date.parse(today())) / 86_400_000,
        ),
      );
      return {
        id,
        label: "Your access ends in",
        value: days,
        sub: `days · ${user.accessEndsAt}`,
        href: "/profile",
      };
    }
    case "leases-expiring": {
      const list = leasesExpiring(db, 60);
      return {
        id,
        label: "Leases ending in 60 days",
        value: list.length,
        href: "/real-estate/rent",
      };
    }
    default:
      return undefined;
  }
}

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

export function homeKpis(db: DB, user: User, range: HomeRange): HomeKpi[] {
  const r = homeRange(range);
  return myWorkPlan(user)
    .kpis.map((id) => kpi(db, user, id, r))
    .filter((k): k is HomeKpi => !!k);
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

/**
 * Everything waiting on this person, soonest first: their event tasks, requisitions that need
 * receipts or changes, approvals on their desk and maintenance assigned to them.
 */
export function myTasks(db: DB, user: User, asOf = today()): HomeTask[] {
  const ev = new Map(db.events.map((e) => [e.id, e]));
  const tasks: HomeTask[] = [];
  for (const t of db.eventTasks) {
    if (t.assigneeId !== user.id) continue;
    if (t.doneAt && kigaliDate(t.doneAt) < addDays(asOf, -1)) continue; // keep just-finished ones visible for Undo
    const e = ev.get(t.eventId);
    tasks.push({
      id: t.id,
      kind: "event-task",
      title: t.title,
      context: `${e?.name ?? "Event"} · Event task`,
      due: t.due,
      done: !!t.doneAt,
      href: e ? `/events/${e.slug}/tasks` : "/events",
      action: "Open",
      taskId: t.id,
    });
  }
  for (const r of db.requisitions) {
    if (r.requesterId !== user.id) continue;
    if (r.status === "paid" && r.payment) {
      tasks.push({
        id: `rcp-${r.id}`,
        kind: "receipts",
        title: `Add receipts for ${r.ref}`,
        context: `${r.title} · ${requisitionTotal(r).toLocaleString("en-US")} RWF`,
        due: addDays(kigaliDate(r.payment.paidAt), 7),
        done: false,
        href: `/requisitions/${r.ref}/reconcile`,
        action: "Add receipts",
      });
    }
    if (r.status === "changes-requested") {
      tasks.push({
        id: `chg-${r.id}`,
        kind: "changes",
        title: `Update ${r.ref}`,
        context: `${r.title} · changes requested`,
        due: r.neededBy,
        done: false,
        href: `/requisitions/${r.ref}`,
        action: "Update",
      });
    }
  }
  for (const a of approvalsFor(db, user)) {
    tasks.push({
      id: `dec-${a.id}`,
      kind: "decision",
      title: `Decide on ${a.subject.ref}`,
      context: `${a.title} · ${a.amount.toLocaleString("en-US")} RWF`,
      due: kigaliDate(a.dueAt),
      done: false,
      href: approvalHref(a),
      action: "Review",
    });
  }
  for (const m of db.maintenance) {
    if (
      m.assigneeId !== user.id ||
      m.status === "done" ||
      m.status === "cancelled"
    )
      continue;
    tasks.push({
      id: `mnt-${m.id}`,
      kind: "maintenance",
      title: m.title,
      context: `${m.ref} · ${m.priority} priority`,
      due: kigaliDate(m.reportedAt),
      done: false,
      href: `/real-estate/maintenance/${m.ref}`,
      action: "Open",
    });
  }
  return tasks.sort(
    (a, b) => Number(a.done) - Number(b.done) || a.due.localeCompare(b.due),
  );
}

export const approvalHref = (a: Pick<Approval, "subject">) =>
  `/approvals/${a.subject.type}/${a.subject.ref}`;

export type StepDot = {
  label: string;
  state: "done" | "current" | "upcoming" | "blocked";
};
/** Requisition lifecycle for the compact tracker: Submitted → each approver → Paid → Receipts. */
export function requisitionProgress(
  db: Pick<DB, "approvals">,
  r: Requisition,
): StepDot[] {
  const short: Record<string, string> = {
    "department-manager": "Manager",
    "finance-manager": "Finance",
    ceo: "CEO",
  };
  const steps = db.approvals
    .filter((a) => a.subject.id === r.id)
    .sort((a, b) => a.step - b.step);
  const dots: StepDot[] = [
    { label: "Submitted", state: r.status === "draft" ? "current" : "done" },
  ];
  let blocked = false;
  for (const a of steps) {
    const state =
      a.decision === "approved"
        ? "done"
        : a.decision === "rejected" || a.decision === "changes-requested"
          ? "blocked"
          : a.decision === "skipped"
            ? "upcoming"
            : blocked
              ? "upcoming"
              : "current";
    if (state !== "done") blocked = true;
    dots.push({
      label: `${short[a.approverRole] ?? a.approverRole} approval`,
      state:
        dots.some((d) => d.state === "current") && state === "current"
          ? "upcoming"
          : state,
    });
  }
  const paid =
    r.status === "paid" ||
    r.status === "receipts-submitted" ||
    r.status === "reconciled";
  dots.push({
    label: "Paid",
    state: paid ? "done" : r.status === "approved" ? "current" : "upcoming",
  });
  dots.push({
    label: "Receipts",
    state:
      r.status === "reconciled"
        ? "done"
        : r.status === "paid" || r.status === "receipts-submitted"
          ? "current"
          : "upcoming",
  });
  return dots;
}

/** "Good morning" / "Good afternoon" / "Good evening" for an hour 0–23 (Kigali). */
export const greeting = (hour: number) =>
  hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";

/** May this user raise requisitions (shows My requests + Request funds)? */
export const canRequest = (user: User) =>
  can(user, "requisitions", "create", {
    department: user.department ?? "admin",
  });
