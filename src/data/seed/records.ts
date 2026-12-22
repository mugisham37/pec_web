import type {
  Approval,
  AuditEvent,
  Notification,
  User,
} from "../../domain/index.ts";
import { addDays, at, nowIso, today } from "../clock.ts";
import type { DB } from "../schema.ts";
import { openApprovals } from "../selectors/operations.ts";
import { arrearsAging } from "../selectors/real-estate.ts";
import { productStock } from "../selectors/ecommerce.ts";
import { formatRWF } from "../../lib/format.ts";

const formatMoney = (n: number) => formatRWF(n, true);
import { pad, type Rng } from "./rng.ts";
import { userId } from "./people.ts";

const MODULE_HREF: Record<Approval["subject"]["type"], string> = {
  requisition: "requisition",
  bill: "bill",
  payout: "payout",
  "purchase-order": "purchase-order",
  refund: "refund",
  "stock-write-off": "stock-write-off",
  contract: "contract",
  "price-change": "price-change",
  "tax-return": "tax-return",
  "commission-adjustment": "commission-adjustment",
};

/** Notifications generated from the data so every one points at something real. */
export function seedNotifications(
  rng: Rng,
  db: Pick<
    DB,
    | "approvals"
    | "users"
    | "rentInvoices"
    | "rentPayments"
    | "leases"
    | "tenants"
    | "products"
    | "variants"
    | "stockMovements"
    | "taxReturns"
    | "requisitions"
  >,
): Notification[] {
  const out: Notification[] = [];
  const push = (
    n: Omit<Notification, "id" | "createdAt"> & { createdAt?: string },
  ) =>
    out.push({
      id: `ntf-${pad(out.length + 1, 3)}`,
      createdAt:
        n.createdAt ??
        at(
          addDays(today(), -rng.int(0, 3)),
          `0${rng.int(7, 9)}:${rng.int(10, 59)}`,
        ),
      ...n,
    });
  for (const a of openApprovals(db)) {
    const to =
      a.approverId ?? db.users.find((u) => u.role === a.approverRole)?.id;
    if (to)
      push({
        userId: to,
        type: "approval",
        module: "operations",
        title: `${a.title} needs your approval`,
        body: `${formatMoney(a.amount)} · ${a.subject.ref}`,
        href: `/approvals/${MODULE_HREF[a.subject.type]}/${a.subject.ref}`,
        createdAt: a.createdAt,
      });
  }
  const tenantOf = new Map(
    db.leases.map((l) => [l.id, db.tenants.find((t) => t.id === l.tenantId)!]),
  );
  for (const r of arrearsAging(db).rows.slice(0, 6)) {
    for (const u of [userId("Jean Bosco Habimana"), userId("Patrick Nshuti")])
      push({
        userId: u,
        type: "overdue",
        module: "real-estate",
        title: `${tenantOf.get(r.leaseId)!.name} is ${r.daysLate} days late`,
        body: `${formatMoney(r.amount)} rent outstanding`,
        href: `/real-estate/tenants/${tenantOf.get(r.leaseId)!.slug}`,
      });
  }
  for (const p of productStock(db)
    .filter((s) => s.state !== "in-stock")
    .slice(0, 5))
    push({
      userId: userId("Olivier Mugenzi"),
      type: "stock",
      module: "ecommerce",
      title: `${p.product.name} is ${p.state === "out" ? "out of stock" : "running low"}`,
      body: `${p.available} left · reorder at ${p.product.lowStockAt}`,
      href: `/ecommerce/products/${p.product.sku}`,
    });
  for (const t of db.taxReturns.filter((x) => x.status === "draft").slice(0, 4))
    for (const u of [userId("Diane Kamanzi"), userId("Jeanne Uwamahoro")])
      push({
        userId: u,
        type: "deadline",
        module: "compliance",
        title: `${t.type.toUpperCase()} ${t.period} due ${t.dueDate}`,
        body: "Prepare and file with RRA",
        // Q3: deep link to the return page (VAT, PAYE & RSSB, WHT); CIT opens the register.
        href: ["vat", "wht"].includes(t.type)
          ? `/taxes/${t.type}/${t.period}`
          : t.type === "paye" || t.type === "rssb"
            ? `/taxes/paye/${t.period}`
            : "/taxes",
      });
  for (const r of db.requisitions
    .filter((x) => x.status === "paid")
    .slice(0, 4))
    push({
      userId: r.requesterId,
      type: "reminder",
      module: "operations",
      title: `Add receipts for ${r.ref}`,
      body: r.title,
      href: `/requisitions/${r.ref}/reconcile`,
    });
  push({
    userId: userId("Patrick Nshuti"),
    type: "system",
    module: "admin",
    title: "Mutoni Sandrine's auditor access ends 31 Jan 2027",
    body: "Extend or let it lapse",
    href: "/settings/users?edit=mutoni-sandrine",
  });
  // Older ones are read.
  const seeded = out.map((n) =>
    n.createdAt < at(addDays(today(), -1)) && rng.chance(0.6)
      ? { ...n, readAt: nowIso() }
      : n,
  );
  // S53 mentions, money and sync items, added after the RNG draws so the rest of the seed is unchanged.
  const pay = [...db.rentPayments].sort((a, b) =>
    b.paidAt.localeCompare(a.paidAt),
  )[0];
  const req =
    db.requisitions.find((r) => r.status === "pending-approval") ??
    db.requisitions[0];
  const extra: Omit<Notification, "id">[] = [];
  for (const u of [userId("Diane Kamanzi"), userId("Patrick Nshuti")]) {
    if (pay)
      extra.push({
        userId: u,
        type: "payment",
        module: "real-estate",
        title: `Payment received · ${formatMoney(pay.amount)} from ${tenantOf.get(pay.leaseId)?.name ?? "a tenant"}`,
        body: `Matched to ${pay.ref}`,
        href: `/real-estate/rent/payments/${pay.ref}`,
        createdAt: at(today(), "08:42"),
      });
    extra.push({
      userId: u,
      type: "mention",
      module: "finance",
      title: `Jean Bosco Habimana mentioned you on ${req.ref}`,
      body: "“Can we pay this before Thursday? The vendor is waiting.”",
      href: `/requisitions/${req.ref}`,
      createdAt: at(today(), "08:05"),
    });
    extra.push({
      userId: u,
      type: "system",
      module: "finance",
      title: "Bank feed synced · Bank of Kigali – Main",
      body: "New statement lines are ready to reconcile",
      href: "/finance/reconciliation",
      createdAt: at(addDays(today(), -1), "17:20"),
      readAt: at(addDays(today(), -1), "18:00"),
    });
  }
  return [
    ...seeded,
    ...extra.map((n, i) => ({ ...n, id: `ntf-x${pad(i + 1, 2)}` })),
  ];
}

export function seedAudit(
  rng: Rng,
  db: Pick<DB, "approvals" | "rentPayments" | "loginEvents">,
  users: User[],
): AuditEvent[] {
  const ip = () => `41.186.${rng.int(1, 254)}.${rng.int(1, 254)}`;
  const out: AuditEvent[] = [];
  const add = (e: Omit<AuditEvent, "id" | "createdAt" | "ip">) =>
    out.push({
      id: `aud-${pad(out.length + 1, 4)}`,
      createdAt: e.at,
      ip: ip(),
      ...e,
    });
  for (const a of db.approvals)
    if (a.decidedAt && a.approverId)
      add({
        actorId: a.approverId,
        action:
          a.decision === "approved"
            ? "approve"
            : a.decision === "rejected"
              ? "reject"
              : "update",
        entity: { type: a.subject.type, id: a.subject.id },
        entityRef: a.subject.ref,
        summary: `${a.decision === "approved" ? "Approved" : a.decision === "rejected" ? "Rejected" : "Asked for changes on"} ${a.title}`,
        diff: { status: ["pending", a.decision] },
        at: a.decidedAt,
      });
  for (const p of db.rentPayments.filter(
    (x) => x.paidAt >= at(addDays(today(), -10)),
  ))
    add({
      actorId: p.createdBy ?? userId("Jean Bosco Habimana"),
      action: "create",
      entity: { type: "rent-payment", id: p.id },
      entityRef: p.ref,
      summary: `Recorded rent payment ${formatMoney(p.amount)}`,
      at: p.createdAt,
    });
  for (const l of db.loginEvents)
    add({
      actorId: l.userId,
      action: "login",
      entity: { type: "user", id: l.userId },
      entityRef: users.find((u) => u.id === l.userId)!.slug,
      summary: l.success ? "Signed in" : "Failed sign-in attempt",
      at: l.at,
    });
  return out.sort((a, b) => b.at.localeCompare(a.at));
}
