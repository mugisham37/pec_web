"use client";

import { useMemo } from "react";
import { useSession } from "@/components/auth/session";
import { useDb } from "@/data/api";
import { can } from "@/domain/permissions";
import type { User } from "@/domain";
import type { QuickAction } from "@/hooks/use-global-search";
import { today } from "@/data/clock";

/** PAYE is filed for last month: "2026-11" while it's December. */
const lastPeriod = () => {
  const [y, m] = today().split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};

const ACTIONS: (QuickAction & { allowed: (u: User) => boolean })[] = [
  { label: "New requisition", href: "/requisitions/new", keywords: ["request", "funds"], allowed: (u) => can(u, "requisitions", "create") },
  { label: "Scan a receipt", href: "/requisitions?scope=mine", keywords: ["receipt", "camera"], allowed: (u) => can(u, "requisitions", "create") },
  { label: "New invoice", href: "/finance/invoices/new", keywords: ["bill customer"], allowed: (u) => can(u, "invoices", "create") },
  { label: "Record a payment", href: "/finance/bills", keywords: ["pay", "bill"], allowed: (u) => can(u, "invoices", "edit") },
  { label: "New lease", href: "/real-estate/leases/new", keywords: ["tenant"], allowed: (u) => can(u, "real-estate", "create") },
  { label: "New order", href: "/ecommerce/orders/new", allowed: (u) => can(u, "ecommerce", "create") },
  { label: "New event", href: "/events/new", allowed: (u) => can(u, "events", "create") },
  { label: "Check in guests", href: "/events/check-in", keywords: ["tickets", "scan", "door"], allowed: (u) => can(u, "events", "check-in") },
  { label: "Review approvals", href: "/approvals", keywords: ["approve", "waiting"], allowed: (u) => can(u, "approvals", "view") },
  { label: "Import data", href: "/settings/import", keywords: ["excel", "csv", "upload", "spreadsheet"], allowed: (u) => can(u, "settings", "edit") },
  { label: "Company setup", href: "/setup", keywords: ["first run", "onboarding", "wizard"], allowed: (u) => can(u, "settings.company", "edit") },
  { label: "PAYE & RSSB return", href: `/taxes/paye/${lastPeriod()}`, keywords: ["payroll", "salary", "rra", "pension"], allowed: (u) => can(u, "taxes", "view") },
  { label: "Audit log", href: "/audit-log", keywords: ["history", "who changed", "activity"], allowed: (u) => can(u, "audit-log", "view") },
  { label: "My profile", href: "/profile", keywords: ["password", "security", "out of office", "display"], allowed: () => true },
  { label: "Settings", href: "/settings", keywords: ["company", "taxes", "numbering", "departments"], allowed: (u) => can(u, "settings", "view") || can(u, "settings.company", "view") || can(u, "settings.taxes", "view") },
];

/** Role-filtered quick actions for Ctrl K and /search. */
export function useQuickActions(): QuickAction[] {
  const { user } = useSession();
  const db = useDb();
  return useMemo(
    () => (user ? ACTIONS.filter((a) => a.allowed(user)).map(({ label, href, keywords }) => ({ label, href, keywords })) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- roles feed permission checks
    [user, db.roles],
  );
}
