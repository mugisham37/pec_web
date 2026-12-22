"use client";

import { Chip } from "@/components/ui/chip";
import { Callout } from "@/components/ui/feedback";
import { PermissionItem } from "@/components/ui/rows";
import type { OperatingDepartment } from "@/domain/common";
import { ROLE_LABELS, type RoleSlug } from "@/domain/people";
import { grantFor, MODULE_LABELS, MODULES, type Level, type Module } from "@/domain/permissions";
import { departments } from "@/lib/tones";
import Link from "next/link";

export const LEVEL_TEXT: Record<Level, { label: string; short: string; description: string }> = {
  full: { label: "Full", short: "Full", description: "Everything, including delete and set-up" },
  edit: { label: "Edit", short: "Edit", description: "Create and edit across all departments" },
  department: { label: "Own department", short: "Own dept", description: "Create and edit records of their department" },
  own: { label: "Own records", short: "Own", description: "Only records they created or are assigned" },
  view: { label: "View", short: "View", description: "Read-only access" },
  none: { label: "None", short: "None", description: "No access" },
};

export const MODULE_GROUPS: { label: string; modules: Module[] }[] = [
  { label: "Departments", modules: ["real-estate", "events", "ecommerce"] },
  { label: "Money", modules: ["transactions", "invoices", "accounts", "budgets", "reconciliation", "reports"] },
  { label: "Operations", modules: ["requisitions", "approvals"] },
  { label: "Compliance & records", modules: ["taxes", "contracts", "documents", "notifications", "audit-log"] },
  { label: "Admin", modules: ["users", "settings"] },
];
export const groupOf = (m: Module) => MODULE_GROUPS.find((g) => g.modules.includes(m))!.label;

/** Level chip used in the matrix and role lists. "View · dept" when a view is scoped. */
export function LevelChip({ level, scoped }: { level: Level; scoped?: boolean }) {
  const tone = level === "none" ? "outline" : level === "full" || level === "edit" ? "brand" : level === "view" ? "neutral" : "info";
  return (
    <Chip tone={tone} className={level === "none" ? "text-ink-5" : undefined}>
      {LEVEL_TEXT[level].short}
      {scoped ? " · dept" : ""}
    </Chip>
  );
}

/** "What Uwera will be able to do": allowed modules, then what stays closed (S54 invite, S55). */
export function PermissionPreview({ firstName, role, department }: { firstName?: string; role: RoleSlug; department?: OperatingDepartment }) {
  const rows = MODULES.filter((m) => m !== "notifications").map((m) => ({ m, g: grantFor({ role, department }, m) }));
  const allowed = rows.filter((r) => r.g.level !== "none");
  const denied = rows.filter((r) => r.g.level === "none");
  const scope = department ? departments[department].label : undefined;
  return (
    <div className="rounded-card border border-line bg-sunken/60 p-4">
      <div className="text-sm font-semibold text-ink">What {firstName || "they"} will be able to do</div>
      <p className="text-xs text-ink-4">
        {ROLE_LABELS[role]}
        {scope ? ` · ${scope}` : ""}
      </p>
      <ul className="mt-2" aria-label="Allowed">
        {allowed.map(({ m, g }) => (
          <PermissionItem key={m} allowed>
            <span>
              {LEVEL_TEXT[g.level].label}: {MODULE_LABELS[m]}
              {g.approve ? " · can approve" : ""}
              {g.export ? " · export" : ""}
            </span>
          </PermissionItem>
        ))}
      </ul>
      {denied.length ? (
        <ul aria-label="Not allowed">
          <PermissionItem allowed={false}>No access: {denied.map((d) => MODULE_LABELS[d.m]).join(", ")}</PermissionItem>
        </ul>
      ) : null}
      <div className="mt-2 text-right">
        <Link href={`/settings/roles?role=${role}`} className="text-xs font-medium text-brand-ink hover:underline">
          Compare roles →
        </Link>
      </div>
    </div>
  );
}

/** Red note for a blocked admin change (last admin / self-lockout). */
export function GuardNote({ text }: { text?: string }) {
  return text ? <Callout tone="danger">{text}</Callout> : null;
}
