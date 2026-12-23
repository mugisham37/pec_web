"use client";

import { useQuery } from "@tanstack/react-query";
import { serverDb } from "@/data/api/org-db";
import { loadOrg } from "@/data/remote/settings";
import { OrgGate } from "@/data/api/org-db";
import {
  Building2Icon,
  HashIcon,
  HistoryIcon,
  ListChecksIcon,
  MailIcon,
  type LucideIcon,
  PercentIcon,
  ShieldCheckIcon,
  UploadIcon,
  UserRoundIcon,
  UsersIcon,
  WorkflowIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { useSession } from "@/components/auth/session";
import type { SettingsNavGroup } from "@/components/blocks/settings";
import { SettingsLayout } from "@/components/shell/layouts";
import type { DB } from "@/data/schema";
import { ratesAt } from "@/domain/payroll";
import { can, type Action, type Module } from "@/domain/permissions";
import { formatDocNumber } from "@/domain/settings";
import { today } from "@/data/clock";

type Page = {
  group: "Company" | "Money" | "Workflow" | "People" | "Data";
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
  guard: [Module, Action];
  hint?: (db: DB) => ReactNode;
};

const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;

/** Every settings page that exists, grouped as in S57. Guards hide what the user can't open; hints are live. */
export const SETTINGS_PAGES: Page[] = [
  {
    group: "Company",
    label: "Company profile",
    href: "/settings/company",
    icon: Building2Icon,
    description: "Name, TIN, logo and address on every document.",
    guard: ["settings.company", "view"],
    hint: () => "Name, TIN, logo, address",
  },
  {
    group: "Company",
    label: "Departments",
    href: "/settings/departments",
    icon: UsersIcon,
    description: "Names, codes and managers of each department.",
    guard: ["settings.company", "view"],
    hint: (db) =>
      `${db.departments.filter((d) => !d.archived).length} departments`,
  },
  {
    group: "Company",
    label: "Company setup",
    href: "/setup",
    icon: ListChecksIcon,
    description: "The six first-time steps: company, departments, money, taxes, approvals, people.",
    guard: ["settings.company", "edit"],
    hint: (db) => (db.company.setup?.completedAt ? "Done · review any step" : "Not finished"),
  },
  {
    group: "Money",
    label: "Taxes",
    href: "/settings/taxes",
    icon: PercentIcon,
    description: "VAT, PAYE bands, RSSB and WHT rates with start dates.",
    guard: ["settings.taxes", "view"],
    hint: (db) => {
      const r = db.taxRates.length ? ratesAt(db.taxRates, today()) : undefined;
      return r
        ? `VAT ${pct(r.vat)}, PAYE, WHT ${pct(r.wht)}, RSSB`
        : "VAT, PAYE, WHT, RSSB";
    },
  },
  {
    group: "Money",
    label: "Document numbering",
    href: "/settings/numbering",
    icon: HashIcon,
    description: "How invoice, bill and request numbers look.",
    guard: ["settings.company", "view"],
    hint: (db) => {
      const f = db.numberFormats.find((x) => x.docType === "invoice");
      return f ? `${formatDocNumber(f, today(), 1)} …` : undefined;
    },
  },
  {
    group: "Workflow",
    label: "Approval rules",
    href: "/settings/approval-rules",
    icon: WorkflowIcon,
    description:
      "Who approves requisitions, bills and payouts, and up to what amount.",
    guard: ["settings", "view"],
    hint: (db) =>
      `${new Set(db.approvalRules.map((r) => r.subject)).size} flows`,
  },
  {
    group: "Workflow",
    label: "Messages",
    href: "/settings/comms",
    icon: MailIcon,
    description: "SMS, email and WhatsApp templates, and the log of what was sent.",
    guard: ["settings", "view"],
  },
  {
    group: "People",
    label: "Users",
    href: "/settings/users",
    icon: UserRoundIcon,
    description: "Invite people, change roles and departments, deactivate.",
    guard: ["users", "view"],
    hint: (db) =>
      `${db.users.filter((u) => u.status !== "suspended").length} people`,
  },
  {
    group: "People",
    label: "Roles & permissions",
    href: "/settings/roles",
    icon: ShieldCheckIcon,
    description: "What each role can see and do, module by module.",
    guard: ["users", "view"],
    hint: (db) => `${db.roles.length} roles`,
  },
  {
    group: "Data",
    label: "Import data",
    href: "/settings/import",
    icon: UploadIcon,
    description:
      "Bring in tenants, products and opening balances from a spreadsheet.",
    guard: ["settings", "edit"],
    hint: () => "CSV / Excel",
  },
  {
    group: "Data",
    label: "Audit log",
    href: "/audit-log",
    icon: HistoryIcon,
    description: "Every change, sign-in and export, with who and when.",
    guard: ["audit-log", "view"],
    hint: () => "Who changed what",
  },
];

const GROUPS = ["Company", "Money", "Workflow", "People", "Data"] as const;

/** Pages this user can open (flat). */
export function useSettingsPages() {
  const { user } = useSession();
  return SETTINGS_PAGES.filter((p) => can(user, ...p.guard));
}

/** Same pages as SettingsNav groups with live sub-lines ("18 people", "VAT 18%…"). */
export function useSettingsGroups(): SettingsNavGroup[] {
  // Api mode: the same org slice the settings screens load feeds the sub-lines; hidden until it arrives.
  const server = useQuery({ queryKey: ["org-hints"], queryFn: loadOrg });
  const db = server.data ? serverDb(server.data) : undefined;
  const pages = useSettingsPages();
  return GROUPS.map((title) => ({
    title,
    items: pages
      .filter((p) => p.group === title)
      .map((p) => ({
        href: p.href,
        label: p.label,
        icon: p.icon,
        hint: db && p.hint?.(db),
      })),
  })).filter((g) => g.items.length);
}

/** Settings shell: grouped index card at lg+, a page Select below (S57). Every settings page uses it. */
export function AdminSettingsLayout({ children }: { children: ReactNode }) {
  return (
    <SettingsLayout groups={useSettingsGroups()}>
      <OrgGate part="org">{children}</OrgGate>
    </SettingsLayout>
  );
}
