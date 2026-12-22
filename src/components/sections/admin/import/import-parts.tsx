"use client";

import {
  BanknoteIcon,
  BoxIcon,
  Building2Icon,
  ReceiptTextIcon,
  ShoppingBagIcon,
  TruckIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { ImportJob, ImportType } from "@/domain/index";
import { formatDate } from "@/lib/format";

export const IMPORT_ICONS: Record<ImportType, LucideIcon> = {
  tenants: UsersIcon,
  properties: Building2Icon,
  products: BoxIcon,
  customers: ShoppingBagIcon,
  suppliers: TruckIcon,
  "opening-balances": BanknoteIcon,
  transactions: ReceiptTextIcon,
};
/** Where the imported records live. */
export const IMPORT_DEST: Record<ImportType, { href: string; label: string }> =
  {
    tenants: { href: "/real-estate/tenants", label: "View tenants" },
    properties: { href: "/real-estate/properties", label: "View properties" },
    products: { href: "/ecommerce/products", label: "View products" },
    customers: { href: "/ecommerce/customers", label: "View customers" },
    suppliers: { href: "/ecommerce/suppliers", label: "View suppliers" },
    "opening-balances": { href: "/finance/accounts", label: "View accounts" },
    transactions: {
      href: "/finance/reconciliation",
      label: "Open reconciliation",
    },
  };
export const SAMPLE_FILE = "/samples/tenants_kacyiru_2026.csv";
export const templateHref = (t: ImportType) => `/templates/${t}.csv`;

/** "243 added · 5 skipped". */
export const jobResult = (j: ImportJob) =>
  `${j.results.created.toLocaleString("en-GB")} added${j.results.skipped ? ` · ${j.results.skipped.toLocaleString("en-GB")} skipped` : ""}`;

export const undoOpen = (j: ImportJob, now: string) =>
  j.status !== "undone" && Date.parse(now) <= Date.parse(j.undoUntil);

export function JobStatusBadge({ job, now }: { job: ImportJob; now: string }) {
  if (job.status === "undone") return <Badge variant="outline">Undone</Badge>;
  if (job.status === "partial") return <Badge variant="warning">Partial</Badge>;
  return undoOpen(job, now) ? (
    <Badge variant="info">Undo until {formatDate(job.undoUntil, "datetime")}</Badge>
  ) : (
    <Badge variant="success">Done</Badge>
  );
}
