"use client";

import { useOpsDb } from "@/data/api/ops-db";
import {
  AlertTriangleIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  CheckCircle2Icon,
  ClockIcon,
  CopyIcon,
  FlaskConicalIcon,
  GripVerticalIcon,
  HistoryIcon,
  LockIcon,
  PlusIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useSession } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { UnsavedChangesBar } from "@/components/blocks/bars";
import { ConfirmDialog, Modal, SidePanel } from "@/components/blocks/overlays";
import { EmptyState, ErrorState } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import { AdminSettingsLayout } from "@/components/sections/admin/settings-nav";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Chip } from "@/components/ui/chip";
import { MultiSelect } from "@/components/ui/combobox";
import { Banner, Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { LinkTabs } from "@/components/ui/link-tabs";
import { MoneyField } from "@/components/ui/money-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { operationsApi, useMutation, useQuery } from "@/data/api";
import { ruleProblems } from "@/data/api/operations";
import { openApprovals } from "@/data/selectors/operations";
import {
  approverFor,
  DEPT_LABEL,
  REQUISITION_CATEGORIES,
  SHORT_ROLE,
} from "@/data/selectors/requisitions";
import type { DB } from "@/data/schema";
import type { DepartmentId } from "@/domain/common";
import type {
  ApprovalRule,
  ApprovalSubject,
  RuleCondition,
} from "@/domain/operations";
import { ROLE_LABELS, type RoleSlug } from "@/domain/people";
import {
  APPROVER_LADDER,
  matchRule,
  resolveApprovalRoute,
} from "@/domain/rules";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { parseAsString, useQueryState } from "@/lib/url-state";
import { cn } from "@/lib/utils";

export const RULE_FLOWS: {
  slug: string;
  subject: ApprovalSubject;
  label: string;
}[] = [
  { slug: "requisitions", subject: "requisition", label: "Requisitions" },
  { slug: "landlord-payouts", subject: "payout", label: "Landlord payouts" },
  {
    slug: "purchase-orders",
    subject: "purchase-order",
    label: "Purchase orders",
  },
  { slug: "refunds", subject: "refund", label: "Refunds" },
  { slug: "write-offs", subject: "stock-write-off", label: "Stock write-offs" },
  { slug: "price-changes", subject: "price-change", label: "Price changes" },
  { slug: "bills", subject: "bill", label: "Supplier bills" },
  { slug: "contracts", subject: "contract", label: "Contracts" },
  { slug: "tax-payments", subject: "tax-return", label: "Tax payments" },
];

const DEPTS: DepartmentId[] = [
  "real-estate",
  "events",
  "ecommerce",
  "finance",
  "admin",
];
const HOURS = [4, 8, 24, 48, 72];
const REQUESTER_ROLES: RoleSlug[] = [
  "department-staff",
  "department-manager",
  "accountant",
  "finance-manager",
  "system-admin",
  "ceo",
];

const roleShort = (r: RoleSlug) =>
  r === "department-manager"
    ? "Dept. Manager"
    : (SHORT_ROLE[r] ?? ROLE_LABELS[r]);
function conditionText(c: RuleCondition) {
  if (c.field === "amount")
    return `Amount ${c.op === "gt" ? ">" : "≤"} ${formatRWF(c.value)}`;
  const label =
    c.field === "department"
      ? "Department"
      : c.field === "category"
        ? "Category"
        : "Requester";
  const names = c.value.map((v) =>
    c.field === "department"
      ? DEPT_LABEL[v as DepartmentId]
      : c.field === "category"
        ? (REQUISITION_CATEGORIES.find((x) => x.code === v)?.label ?? v)
        : ROLE_LABELS[v as RoleSlug],
  );
  return names.length === 1
    ? `${label} = ${names[0]}`
    : `${label} is any of ${names.length}`;
}
const ruleId = (base: string) => `${base}-${Date.now().toString(36)}`;
const same = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Rule i can never match when an earlier enabled rule's conditions are a subset of its own. */
function shadowedBy(rules: ApprovalRule[], i: number) {
  const r = rules[i]!;
  if (r.fallback || !r.enabled) return undefined;
  for (let j = 0; j < i; j++) {
    const e = rules[j]!;
    if (!e.enabled || e.fallback) continue;
    if (e.conditions.every((c) => r.conditions.some((d) => same(c, d))))
      return j;
  }
  return undefined;
}

/** Plain-language list of what changed between the published and the edited rules. */
function changesBetween(
  before: ApprovalRule[],
  after: ApprovalRule[],
): string[] {
  const out: string[] = [];
  for (const r of after) {
    const b = before.find((x) => x.id === r.id);
    if (!b) {
      out.push(`Added rule “${r.name}”`);
      continue;
    }
    const parts: string[] = [];
    if (b.name !== r.name) parts.push(`renamed from “${b.name}”`);
    if (b.enabled !== r.enabled)
      parts.push(r.enabled ? "turned on" : "turned off");
    if (!same(b.conditions, r.conditions)) parts.push("conditions");
    if (!same(b.steps, r.steps))
      parts.push(`path ${r.steps.map(roleShort).join(" → ")}`);
    if (
      b.reminderHours !== r.reminderHours ||
      b.escalateHours !== r.escalateHours ||
      b.escalateTo !== r.escalateTo
    )
      parts.push("reminders");
    if (
      b.requireRejectComment !== r.requireRejectComment ||
      b.quotesAbove !== r.quotesAbove
    )
      parts.push("checks");
    if (parts.length) out.push(`Changed “${r.name}”: ${parts.join(", ")}`);
  }
  for (const b of before)
    if (!after.some((x) => x.id === b.id)) out.push(`Deleted rule “${b.name}”`);
  const order = (xs: ApprovalRule[]) =>
    xs
      .filter(
        (x) =>
          before.some((b) => b.id === x.id) && after.some((a) => a.id === x.id),
      )
      .map((x) => x.id);
  if (!same(order(before), order(after))) out.push("Reordered rules");
  return out;
}

/** Average hours per approval step for a subject, from decided approvals. */
function typicalDays(db: DB, subject: ApprovalSubject, steps: number) {
  const xs = db.approvals
    .filter(
      (a) =>
        a.subject.type === subject && a.decidedAt && a.decision !== "skipped",
    )
    .map(
      (a) =>
        (Date.parse(a.decidedAt!) - Date.parse(a.createdAt)) /
        3_600_000 /
        a.step,
    );
  const perStep = xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 20;
  const days = (perStep * Math.max(1, steps)) / 24;
  return days < 1
    ? "less than a day"
    : `about ${Math.max(1, Math.floor(days))}–${Math.ceil(days) + (Math.ceil(days) === Math.floor(days) ? 1 : 0)} days`;
}

export function ApprovalRulesShell({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminSettingsLayout>
      {children}
    </AdminSettingsLayout>
  );
}

/** S37 `/settings/approval-rules/[flow]`: ordered rules (first match wins), a live tester, publish with a change note. */
export function ApprovalRulesPage({ flow }: { flow: string }) {
  const f = RULE_FLOWS.find((x) => x.slug === flow);
  const db = useOpsDb("rules");
  const { user } = useSession();
  const q = useQuery(
    () => operationsApi.getApprovalFlow(f?.subject ?? "requisition"),
    [f?.subject],
  );
  const [draft, setDraft] = useState<ApprovalRule[]>();
  const [expanded, setExpanded] = useQueryState("rule", {
    ...parseAsString,
    default: "",
  });
  const [publishing, setPublishing] = useState(false);
  const [testerOpen, setTesterOpen] = useState(false);
  const [deleting, setDeleting] = useState<ApprovalRule>();
  const [dragId, setDragId] = useState<string>();
  const canEdit =
    user?.role === "system-admin" ||
    user?.role === "finance-manager" ||
    user?.role === "ceo";

  const published = useMemo(() => q.data?.rules ?? [], [q.data]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reset the editable copy when the published rules load or change
    setDraft(published.length ? published : undefined);
  }, [published]);
  const rules = draft ?? published;
  const changes = useMemo(
    () => changesBetween(published, rules),
    [published, rules],
  );
  const dirty = changes.length > 0;
  const problems = ruleProblems(rules);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  if (!f)
    return (
      <ErrorState
        title="This approval flow doesn't exist"
        description="Pick a flow from the tabs."
        action={
          <Button asChild variant="outline">
            <Link href="/settings/approval-rules/requisitions">
              Requisition rules
            </Link>
          </Button>
        }
      />
    );

  const set = (next: ApprovalRule[]) => setDraft(next);
  const update = (id: string, patch: Partial<ApprovalRule>) =>
    set(rules.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const movable = rules.filter((r) => !r.fallback);
  const move = (id: string, d: -1 | 1) => {
    const i = movable.findIndex((r) => r.id === id);
    const j = i + d;
    if (i < 0 || j < 0 || j >= movable.length) return;
    const next = [...movable];
    [next[i], next[j]] = [next[j]!, next[i]!];
    set([...next, ...rules.filter((r) => r.fallback)]);
  };
  const dropOn = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const from = movable.findIndex((r) => r.id === dragId);
    const to = movable.findIndex((r) => r.id === targetId);
    if (from < 0 || to < 0) return;
    const next = [...movable];
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m!);
    set([...next, ...rules.filter((r) => r.fallback)]);
  };
  const addRule = () => {
    const id = ruleId(`rule-${f.subject}`);
    const fb = rules.find((r) => r.fallback)!;
    set([
      ...movable,
      {
        ...fb,
        id,
        name: "New rule",
        fallback: false,
        conditions: [{ field: "amount", op: "gt", value: 1_000_000 }],
        steps: ["department-manager", "finance-manager"],
      },
      fb,
    ]);
    setExpanded(id);
  };
  const duplicate = (r: ApprovalRule) => {
    const id = ruleId(`${r.id}-copy`);
    const i = rules.findIndex((x) => x.id === r.id);
    set([
      ...rules.slice(0, i + 1),
      { ...r, id, name: `${r.name} (copy)`, fallback: false },
      ...rules.slice(i + 1),
    ]);
    notify.info("Rule duplicated.");
  };
  const inProgress = new Set(
    openApprovals(db)
      .filter((a) => a.subject.type === f.subject)
      .map((a) => a.subject.id),
  ).size;
  const nonFallbackCount = movable.length;

  const tester = <RuleTester subject={f.subject} rules={rules} />;
  return (
    <ApprovalRulesShell>
      <div className="flex flex-col gap-5 md:gap-6">
        <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">
              Approval rules
            </h1>
            <p className="mt-1 text-sm text-ink-4">
              Rules run top to bottom. The first rule that matches decides the
              approval path.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="link">
              <Link href={`/settings/approval-rules/${f.slug}/history`}>
                <HistoryIcon /> View change history
              </Link>
            </Button>
            <Button
              variant="outline"
              className="xl:hidden"
              onClick={() => setTesterOpen(true)}
            >
              <FlaskConicalIcon /> Test a request
            </Button>
            {dirty ? (
              <Chip tone="warning">{changes.length} unsaved</Chip>
            ) : null}
            {canEdit ? (
              dirty ? (
                <Button
                  onClick={() => setPublishing(true)}
                  className="max-md:hidden"
                >
                  <UploadIcon /> Publish changes
                </Button>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={0} className="max-md:hidden">
                      <Button disabled>
                        <UploadIcon /> Publish changes
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>No changes to publish</TooltipContent>
                </Tooltip>
              )
            ) : null}
          </div>
        </header>
        <LinkTabs
          label="Approval flows"
          tabs={RULE_FLOWS.map((x) => ({
            href: `/settings/approval-rules/${x.slug}`,
            label: x.label,
            count: q.data?.counts[x.subject],
          }))}
        />
        {!canEdit ? (
          <Banner tone="info">
            View only. Only admins and the Finance manager can change approval
            rules.
          </Banner>
        ) : null}
        <Banner tone="info">
          Approvers can never approve their own request; the next approver takes
          their step. A path always reaches someone whose limit covers the
          amount.
        </Banner>
        {q.error && !q.data ? (
          <ErrorState
            title="Couldn't load approval rules."
            description={errorText(q.error)}
            onRetry={q.retry}
          />
        ) : !q.data ? (
          <LinesSkeleton rows={8} />
        ) : (
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
            <fieldset
              disabled={!canEdit}
              className="flex min-w-0 flex-col gap-3"
            >
              <legend className="sr-only">{f.label} rules</legend>
              {nonFallbackCount === 0 ? (
                <EmptyState
                  className="rounded-card border border-dashed border-line py-8"
                  title={`Only the fallback rule applies — every request goes to ${rules
                    .find((r) => r.fallback)
                    ?.steps.map(roleShort)
                    .join(" → ")}.`}
                  description="Higher limits are added automatically when the amount needs them."
                  action={
                    canEdit ? (
                      <Button onClick={addRule}>
                        <PlusIcon /> Add a rule
                      </Button>
                    ) : undefined
                  }
                />
              ) : null}
              {rules.map((r, i) => (
                <RuleCard
                  key={r.id}
                  rule={r}
                  index={i}
                  rules={rules}
                  subject={f.subject}
                  expanded={expanded === r.id}
                  dirty={
                    !same(
                      r,
                      published.find((x) => x.id === r.id),
                    )
                  }
                  problem={problems[r.id]}
                  shadow={shadowedBy(rules, i)}
                  canEdit={canEdit}
                  canUp={
                    !r.fallback && movable.findIndex((x) => x.id === r.id) > 0
                  }
                  canDown={
                    !r.fallback &&
                    movable.findIndex((x) => x.id === r.id) < movable.length - 1
                  }
                  onExpand={() => setExpanded(expanded === r.id ? null : r.id)}
                  onChange={(p) => update(r.id, p)}
                  onMove={(d) => move(r.id, d)}
                  onDuplicate={() => duplicate(r)}
                  onDelete={() => setDeleting(r)}
                  onDragStart={() => setDragId(r.id)}
                  onDrop={() => dropOn(r.id)}
                />
              ))}
              {canEdit && nonFallbackCount > 0 ? (
                <Button
                  variant="outline"
                  className="self-start"
                  onClick={addRule}
                >
                  <PlusIcon /> Add a rule
                </Button>
              ) : null}
            </fieldset>
            <aside className="max-xl:hidden xl:sticky xl:top-24">
              {tester}
            </aside>
          </div>
        )}
      </div>
      <SidePanel
        open={testerOpen}
        onOpenChange={setTesterOpen}
        size="sm"
        title="Test a request"
        description="See which rule a request would follow."
      >
        <RuleTester subject={f.subject} rules={rules} bare />
      </SidePanel>
      {canEdit && dirty ? (
        <div className="fixed inset-x-0 bottom-(--bottom-nav) z-30 border-t border-line bg-surface/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur md:hidden">
          <Button className="w-full" onClick={() => setPublishing(true)}>
            <UploadIcon /> Publish {changes.length} change
            {changes.length === 1 ? "" : "s"}
          </Button>
        </div>
      ) : null}
      <div className="max-md:hidden">
        <UnsavedChangesBar
          show={canEdit && dirty && !publishing}
          onDiscard={() => setDraft(published)}
          onSave={() => setPublishing(true)}
        />
      </div>
      {publishing ? (
        <PublishModal
          subject={f.subject}
          label={f.label}
          rules={rules}
          changes={changes}
          inProgress={inProgress}
          problems={problems}
          onClose={() => setPublishing(false)}
        />
      ) : null}
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(undefined)}
        title={`Delete “${deleting?.name}”?`}
        description="Requests it would have caught fall to the next rule. Nothing changes until you publish."
        confirmLabel="Delete rule"
        danger
        onConfirm={() => {
          if (deleting) set(rules.filter((r) => r.id !== deleting.id));
          setDeleting(undefined);
        }}
      />
    </ApprovalRulesShell>
  );
}

function RuleCard({
  rule: r,
  index,
  rules,
  subject,
  expanded,
  dirty,
  problem,
  shadow,
  canEdit,
  canUp,
  canDown,
  onExpand,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
  onDragStart,
  onDrop,
}: {
  rule: ApprovalRule;
  index: number;
  rules: ApprovalRule[];
  subject: ApprovalSubject;
  expanded: boolean;
  dirty: boolean;
  problem?: string;
  shadow?: number;
  canEdit: boolean;
  canUp: boolean;
  canDown: boolean;
  onExpand: () => void;
  onChange: (p: Partial<ApprovalRule>) => void;
  onMove: (d: -1 | 1) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDrop: () => void;
}) {
  const db = useOpsDb("rules");
  return (
    <div
      className={cn(
        "rounded-card border bg-surface shadow-[0_1px_2px_rgb(0_0_0/0.04)]",
        expanded ? "border-brand ring-2 ring-brand-ring" : "border-line",
        !r.enabled && "opacity-70",
      )}
      onDragOver={(e) => !r.fallback && e.preventDefault()}
      onDrop={onDrop}
    >
      <div className="flex items-start gap-2 p-3 md:items-center md:gap-3 md:p-4">
        {r.fallback ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                tabIndex={0}
                className="mt-1 grid size-6 place-items-center text-ink-4 md:mt-0"
                aria-label="Locked: the fallback rule can't be deleted or moved"
              >
                <LockIcon className="size-4" />
              </span>
            </TooltipTrigger>
            <TooltipContent>
              The fallback rule can&apos;t be deleted or moved. It always runs
              last.
            </TooltipContent>
          </Tooltip>
        ) : (
          <span
            draggable={canEdit}
            onDragStart={onDragStart}
            className="mt-1 hidden cursor-grab text-ink-4 md:mt-0 md:block"
            aria-hidden
            title="Drag to reorder (or use Move up / Move down)"
          >
            <GripVerticalIcon className="size-4" />
          </span>
        )}
        <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-brand-tint text-sm font-semibold text-brand-ink md:mt-0">
          {index + 1}
        </span>
        <button
          type="button"
          onClick={onExpand}
          aria-expanded={expanded}
          className="flex min-w-0 flex-1 flex-col items-start gap-1.5 text-left md:flex-row md:flex-wrap md:items-center md:gap-2"
        >
          <span className="font-semibold text-ink">
            {r.name || "Untitled rule"}
          </span>
          <span className="flex flex-wrap items-center gap-1.5">
            {r.fallback ? (
              <Chip tone="neutral">Any request</Chip>
            ) : (
              r.conditions.map((c, k) => (
                <Chip key={k} tone="neutral">
                  {conditionText(c)}
                </Chip>
              ))
            )}
            <Chip tone="brand">{r.steps.map(roleShort).join(" → ")}</Chip>
            {r.fallback ? (
              <span className="text-xs text-ink-4">
                Can&apos;t be deleted or moved
              </span>
            ) : null}
            {dirty ? <Chip tone="warning">Edited</Chip> : null}
          </span>
        </button>
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              tabIndex={0}
              className="mt-1 md:mt-0"
              aria-label={
                problem ??
                (shadow !== undefined
                  ? "This rule can never match"
                  : "Path is valid")
              }
            >
              {problem || shadow !== undefined ? (
                <AlertTriangleIcon className="size-5 text-warning" />
              ) : (
                <CheckCircle2Icon className="size-5 text-success" />
              )}
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {problem ??
              (shadow !== undefined
                ? `Never matches: rule ${shadow + 1} catches it first`
                : "Path is valid")}
          </TooltipContent>
        </Tooltip>
        <Switch
          checked={r.enabled}
          disabled={r.fallback}
          onCheckedChange={(v) => onChange({ enabled: v })}
          aria-label={`${r.enabled ? "Turn off" : "Turn on"} ${r.name}`}
        />
        <ActionMenu
          label={`Actions for ${r.name}`}
          items={[
            {
              label: expanded ? "Collapse" : "Edit",
              onSelect: onExpand,
              disabled: !canEdit && !expanded,
            },
            ...(r.fallback
              ? []
              : [
                  {
                    label: "Move up",
                    icon: <ArrowUpIcon />,
                    onSelect: () => onMove(-1),
                    disabled: !canEdit || !canUp,
                  },
                  {
                    label: "Move down",
                    icon: <ArrowDownIcon />,
                    onSelect: () => onMove(1),
                    disabled: !canEdit || !canDown,
                  },
                  {
                    label: "Duplicate",
                    icon: <CopyIcon />,
                    onSelect: onDuplicate,
                    disabled: !canEdit,
                  },
                  {
                    label: r.enabled ? "Turn off" : "Turn on",
                    onSelect: () => onChange({ enabled: !r.enabled }),
                    disabled: !canEdit,
                  },
                  "separator" as const,
                  {
                    label: "Delete",
                    icon: <Trash2Icon />,
                    onSelect: onDelete,
                    danger: true,
                    disabled: !canEdit,
                  },
                ]),
          ]}
        />
      </div>
      {shadow !== undefined ? (
        <Callout tone="warning" className="mx-4 mb-3">
          This rule can never match — rule {shadow + 1} already catches every
          request it would.
        </Callout>
      ) : null}
      {expanded ? (
        <RuleEditor
          rule={r}
          subject={subject}
          rules={rules}
          db={db}
          onChange={onChange}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
          problem={problem}
        />
      ) : null}
    </div>
  );
}

function RuleEditor({
  rule: r,
  subject,
  db,
  onChange,
  onDuplicate,
  onDelete,
  problem,
}: {
  rule: ApprovalRule;
  subject: ApprovalSubject;
  rules: ApprovalRule[];
  db: DB;
  onChange: (p: Partial<ApprovalRule>) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  problem?: string;
}) {
  const fields: { value: RuleCondition["field"]; label: string }[] = [
    { value: "amount", label: "Amount" },
    { value: "department", label: "Department" },
    ...(subject === "requisition"
      ? [{ value: "category" as const, label: "Category" }]
      : []),
    { value: "requesterRole", label: "Requester role" },
  ];
  const setCond = (k: number, c: RuleCondition) =>
    onChange({ conditions: r.conditions.map((x, i) => (i === k ? c : x)) });
  const blank = (field: RuleCondition["field"]): RuleCondition =>
    field === "amount"
      ? { field, op: "gt", value: 1_000_000 }
      : field === "department"
        ? { field, op: "in", value: ["events"] }
        : field === "category"
          ? { field, op: "in", value: ["5300"] }
          : { field, op: "in", value: ["department-staff"] };
  const removeCond = (k: number) => {
    const prev = r.conditions;
    onChange({ conditions: r.conditions.filter((_, i) => i !== k) });
    toastUndo("Condition removed", () => onChange({ conditions: prev }));
  };
  const missing = APPROVER_LADDER.filter((x) => !r.steps.includes(x));
  return (
    <div className="flex flex-col gap-5 border-t border-line px-4 pt-4 pb-4 md:px-6">
      <FormField
        label="Rule name"
        htmlFor={`rn-${r.id}`}
        error={!r.name.trim() ? "Give the rule a name." : undefined}
      >
        <Input
          id={`rn-${r.id}`}
          value={r.name}
          onChange={(e) => onChange({ name: e.target.value })}
          disabled={r.fallback}
        />
      </FormField>
      {!r.fallback ? (
        <section aria-label="Conditions">
          <div className="mb-2 text-xs font-semibold tracking-wide text-brand-ink">
            IF
          </div>
          <div className="flex flex-col gap-2">
            {r.conditions.map((c, k) => (
              <div
                key={k}
                className="grid gap-2 rounded-[12px] bg-subtle p-2 md:grid-cols-[10rem_9rem_minmax(0,1fr)_2.25rem] md:items-start"
              >
                <Select
                  value={c.field}
                  onValueChange={(v) =>
                    setCond(k, blank(v as RuleCondition["field"]))
                  }
                >
                  <SelectTrigger
                    aria-label="Field"
                    className="w-full bg-surface"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {fields.map((x) => (
                      <SelectItem key={x.value} value={x.value}>
                        {x.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {c.field === "amount" ? (
                  <Select
                    value={c.op}
                    onValueChange={(v) =>
                      setCond(k, { ...c, op: v as "gt" | "lte" })
                    }
                  >
                    <SelectTrigger
                      aria-label="Operator"
                      className="w-full bg-surface"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="gt">is more than</SelectItem>
                      <SelectItem value="lte">is at most</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <span className="flex h-9 items-center px-2 text-sm text-ink-3">
                    is any of
                  </span>
                )}
                <div>
                  {c.field === "amount" ? (
                    <MoneyField
                      aria-label="Amount"
                      value={c.value}
                      onChange={(v) => setCond(k, { ...c, value: v ?? 0 })}
                      aria-invalid={c.value <= 0}
                    />
                  ) : (
                    <MultiSelect
                      value={c.value as string[]}
                      onChange={(v) =>
                        setCond(k, { ...c, value: v } as RuleCondition)
                      }
                      placeholder="Pick values"
                      options={
                        c.field === "department"
                          ? DEPTS.map((d) => ({
                              value: d,
                              label: DEPT_LABEL[d],
                            }))
                          : c.field === "category"
                            ? REQUISITION_CATEGORIES.map((x) => ({
                                value: x.code,
                                label: `${x.group} › ${x.label}`,
                              }))
                            : REQUESTER_ROLES.map((x) => ({
                                value: x,
                                label: ROLE_LABELS[x],
                              }))
                      }
                    />
                  )}
                  {c.field === "amount" && c.value <= 0 ? (
                    <p className="mt-1 text-xs text-danger">
                      Enter an amount greater than 0.
                    </p>
                  ) : null}
                  {c.field === "department" && !c.value.length ? (
                    <p className="mt-1 text-xs text-danger">
                      Pick at least one department.
                    </p>
                  ) : null}
                </div>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove condition ${conditionText(c)}`}
                  onClick={() => removeCond(k)}
                  className="mt-1 justify-self-end"
                >
                  <Trash2Icon />
                </Button>
              </div>
            ))}
            {!r.conditions.length ? (
              <p className="text-sm text-ink-4">
                No conditions: this rule matches every request.
              </p>
            ) : null}
            <Button
              variant="ghost"
              size="sm"
              className="self-start text-brand-ink"
              onClick={() =>
                onChange({
                  conditions: [
                    ...r.conditions,
                    blank(
                      fields.find(
                        (x) => !r.conditions.some((c) => c.field === x.value),
                      )?.value ?? "amount",
                    ),
                  ],
                })
              }
            >
              <PlusIcon /> Add condition
            </Button>
          </div>
        </section>
      ) : null}
      <section aria-label="Approval steps">
        <div className="mb-2 text-xs font-semibold tracking-wide text-brand-ink">
          THEN
        </div>
        <ol className="flex flex-col gap-2 md:flex-row md:flex-wrap md:items-stretch">
          {r.steps.map((s, k) => {
            const person =
              s === "department-manager"
                ? undefined
                : approverFor(db, s, "admin");
            return (
              <li
                key={s}
                className="relative flex min-w-44 items-start gap-2.5 rounded-[12px] border border-line bg-surface px-3 py-2.5 md:flex-1"
              >
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-brand text-[11px] font-semibold text-brand-ink">
                  {k + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">
                    {s === "department-manager"
                      ? "Department manager"
                      : ROLE_LABELS[s]}
                  </div>
                  <div className="text-xs text-ink-4">
                    {s === "department-manager"
                      ? "of the requester's department"
                      : (person?.name ?? "")}
                  </div>
                </div>
                {k === r.steps.length - 1 ? (
                  <Chip tone="brand">Final</Chip>
                ) : null}
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove step ${ROLE_LABELS[s]}`}
                  disabled={r.steps.length === 1}
                  onClick={() =>
                    onChange({ steps: r.steps.filter((x) => x !== s) })
                  }
                >
                  <XIcon />
                </Button>
              </li>
            );
          })}
          {missing.length ? (
            <li className="flex items-center">
              <Select
                value=""
                onValueChange={(v) =>
                  onChange({
                    steps: [...r.steps, v as RoleSlug].sort(
                      (a, b) =>
                        APPROVER_LADDER.indexOf(a) - APPROVER_LADDER.indexOf(b),
                    ),
                  })
                }
              >
                <SelectTrigger
                  aria-label="Add step"
                  className="w-40 border-dashed text-brand-ink"
                >
                  <PlusIcon className="size-4" />{" "}
                  <SelectValue placeholder="Add step" />
                </SelectTrigger>
                <SelectContent>
                  {missing.map((m) => (
                    <SelectItem key={m} value={m}>
                      {m === "department-manager"
                        ? "Manager of requester's dept."
                        : ROLE_LABELS[m]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </li>
          ) : null}
        </ol>
        {problem === "Add at least one approval step." ||
        problem === "A person can't approve twice in the same path." ? (
          <p className="mt-1 text-xs text-danger">{problem}</p>
        ) : null}
      </section>
      <section
        aria-label="Reminders"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-ink-3"
      >
        <ClockIcon className="size-4 text-ink-4" aria-hidden />
        <label className="flex items-center gap-2">
          Reminder after
          <Select
            value={String(r.reminderHours)}
            onValueChange={(v) => onChange({ reminderHours: Number(v) })}
          >
            <SelectTrigger aria-label="Reminder after" className="h-8 w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {HOURS.map((h) => (
                <SelectItem key={h} value={String(h)}>
                  {h} h
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label className="flex items-center gap-2">
          Escalate after
          <Select
            value={String(r.escalateHours)}
            onValueChange={(v) => onChange({ escalateHours: Number(v) })}
          >
            <SelectTrigger aria-label="Escalate after" className="h-8 w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {HOURS.map((h) => (
                <SelectItem key={h} value={String(h)}>
                  {h} h
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        <label className="flex items-center gap-2">
          to
          <Select
            value={r.escalateTo}
            onValueChange={(v) => onChange({ escalateTo: v as RoleSlug })}
          >
            <SelectTrigger aria-label="Escalate to" className="h-8 w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(["finance-manager", "ceo"] as RoleSlug[]).map((x) => (
                <SelectItem key={x} value={x}>
                  {ROLE_LABELS[x]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
        {r.escalateHours <= r.reminderHours ? (
          <span className="w-full text-xs text-danger">
            Escalation must be later than the reminder.
          </span>
        ) : null}
      </section>
      <section
        aria-label="Checks"
        className="flex flex-col gap-2 text-sm md:flex-row md:flex-wrap md:items-center md:gap-6"
      >
        <label className="flex items-center gap-2">
          <Checkbox
            checked={r.requireRejectComment}
            onCheckedChange={(v) => onChange({ requireRejectComment: !!v })}
          />{" "}
          Require a comment when rejecting
        </label>
        {subject === "requisition" ? (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <Checkbox
                checked={r.quotesAbove !== null}
                onCheckedChange={(v) =>
                  onChange({ quotesAbove: v ? 1_000_000 : null })
                }
              />{" "}
              Ask for 2 quotes above
            </label>
            <div className="w-40">
              <MoneyField
                aria-label="Quotes needed above"
                value={r.quotesAbove}
                disabled={r.quotesAbove === null}
                onChange={(v) => onChange({ quotesAbove: v ?? 0 })}
              />
            </div>
          </div>
        ) : null}
      </section>
      {!r.fallback ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={onDuplicate}>
            <CopyIcon /> Duplicate
          </Button>
          <Button
            variant="outline"
            className="border-danger/40 text-danger hover:bg-danger-tint"
            onClick={onDelete}
          >
            <Trash2Icon /> Delete rule
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** "Test a request": which rule a sample request matches under the edited (unpublished) rules, and its path. */
function RuleTester({
  subject,
  rules,
  bare,
}: {
  subject: ApprovalSubject;
  rules: ApprovalRule[];
  bare?: boolean;
}) {
  const db = useOpsDb("rules");
  const requesters = db.users.filter(
    (u) =>
      u.status === "active" && u.role !== "auditor" && u.role !== "door-staff",
  );
  const [dept, setDept] = useState<DepartmentId>("events");
  const [amount, setAmount] = useState<number | null>(6_400_000);
  const [category, setCategory] = useState("5300");
  const [requesterId, setRequesterId] = useState(
    requesters.find((u) => u.name === "Aline Mukamana")?.id ??
      requesters[0]?.id ??
      "",
  );
  const requester = db.users.find((u) => u.id === requesterId);
  const input = {
    subject,
    amount: amount ?? 0,
    department: dept,
    category: subject === "requisition" ? category : undefined,
    requesterRole: requester?.role,
  };
  const m = matchRule(rules, input);
  const route = resolveApprovalRoute(input, rules);
  const pos = m.rule
    ? rules.findIndex((r) => r.id === m.rule!.id) + 1
    : undefined;
  const body = (
    <div className="flex flex-col gap-4">
      <FormField label="Department" htmlFor="rt-dept">
        <Select value={dept} onValueChange={(v) => setDept(v as DepartmentId)}>
          <SelectTrigger id="rt-dept" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {DEPTS.map((d) => (
              <SelectItem key={d} value={d}>
                {DEPT_LABEL[d]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <FormField label="Amount" htmlFor="rt-amt">
        <MoneyField id="rt-amt" value={amount} onChange={setAmount} />
      </FormField>
      {subject === "requisition" ? (
        <FormField label="Category" htmlFor="rt-cat">
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger id="rt-cat" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REQUISITION_CATEGORIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.group} › {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      ) : null}
      <FormField label="Requester" htmlFor="rt-req">
        <Select value={requesterId} onValueChange={setRequesterId}>
          <SelectTrigger id="rt-req" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {requesters.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.name} ({roleShort(u.role)})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormField>
      <div aria-live="polite" className="flex flex-col gap-3">
        {!route.length ? (
          <Callout tone="info">No approval needed at this amount.</Callout>
        ) : m.rule ? (
          <Callout tone="success">
            <span>
              <strong>
                Matches rule {pos} · {m.rule.name}
              </strong>
              {m.skipped.length ? (
                <span className="block">
                  {m.skipped
                    .map((s) => `${s.rule.name} skipped: ${s.reason}`)
                    .join(" · ")}
                </span>
              ) : null}
            </span>
          </Callout>
        ) : (
          <Callout tone="warning">
            No rule matches; the approval ladder applies.
          </Callout>
        )}
        <ol className="flex flex-col">
          <TesterStep
            state="done"
            text={`${requester?.name ?? "Requester"} — submits`}
          />
          {route.map((role, k) => {
            const p = approverFor(db, role, dept);
            return (
              <TesterStep
                key={role}
                state={k === 0 ? "current" : "todo"}
                text={`${p?.name ?? ROLE_LABELS[role]} · ${roleShort(role)}`}
              />
            );
          })}
          {subject === "requisition" ||
          subject === "payout" ||
          subject === "bill" ? (
            <TesterStep
              state="after"
              text="Accounts payable — pays (after approval)"
            />
          ) : null}
        </ol>
        {route.length ? (
          <p className="flex items-center gap-2 border-t border-line pt-3 text-sm text-ink-3">
            <ClockIcon className="size-4 text-ink-4" aria-hidden /> Typical time
            to approve: {typicalDays(db, subject, route.length)}
          </p>
        ) : null}
      </div>
    </div>
  );
  return bare ? (
    body
  ) : (
    <Panel>
      <h2 className="text-lg font-semibold">Test a request</h2>
      <p className="mb-4 text-sm text-ink-4">
        See which rule a request would follow.
      </p>
      {body}
    </Panel>
  );
}

function TesterStep({
  state,
  text,
}: {
  state: "done" | "current" | "todo" | "after";
  text: string;
}) {
  return (
    <li className="flex items-center gap-3 py-1.5 text-sm">
      <span
        aria-hidden
        className={cn(
          "grid size-4 shrink-0 place-items-center rounded-full border-2",
          state === "done" && "border-success bg-success",
          state === "current" && "border-brand ring-2 ring-brand-ring",
          state === "todo" && "border-line-strong",
          state === "after" && "border-dashed border-line-strong",
        )}
      />
      <span className={cn(state === "after" ? "text-ink-4" : "text-ink-2")}>
        {text}
      </span>
    </li>
  );
}

function PublishModal({
  subject,
  label,
  rules,
  changes,
  inProgress,
  problems,
  onClose,
}: {
  subject: ApprovalSubject;
  label: string;
  rules: ApprovalRule[];
  changes: string[];
  inProgress: number;
  problems: Record<string, string>;
  onClose: () => void;
}) {
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);
  const pub = useMutation(operationsApi.publishApprovalRules);
  const firstProblem = Object.entries(problems)[0];
  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      size="md"
      title={`Publish ${changes.length} change${changes.length === 1 ? "" : "s"}?`}
      description={`${label} rules. Only new requests use them; ${inProgress} request${inProgress === 1 ? "" : "s"} in progress keep${inProgress === 1 ? "s" : ""} the current path.`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Keep editing
          </Button>
          <Button
            loading={pub.pending}
            disabled={!!firstProblem}
            onClick={async () => {
              setTouched(true);
              if (note.trim().length < 5) return;
              try {
                const res = await pub.run(subject, rules, note, changes);
                onClose();
                notify.success(
                  "Approval rules published — new requests use them now.",
                  `Version ${res.version}`,
                );
                if (res.inProgress)
                  notify.info(
                    `${res.inProgress} request${res.inProgress === 1 ? "" : "s"} in progress keep their old path.`,
                  );
              } catch (e) {
                notify.error(
                  "Couldn't publish. Your changes are kept — try again.",
                  { description: errorText(e) },
                );
              }
            }}
          >
            Publish
          </Button>
        </>
      }
    >
      <ul className="mb-4 flex list-disc flex-col gap-1 pl-5 text-sm text-ink-2">
        {changes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      {firstProblem ? (
        <Callout tone="danger" className="mb-4">
          Fix “{rules.find((r) => r.id === firstProblem[0])?.name}” first:{" "}
          {firstProblem[1]}
        </Callout>
      ) : null}
      <FormField
        label="Change note"
        htmlFor="pub-note"
        required
        error={
          touched && note.trim().length < 5
            ? "Add a short change note."
            : undefined
        }
        helper="Shown in the change history and the audit log."
      >
        <Textarea
          id="pub-note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Events production spend now goes through Finance."
        />
      </FormField>
    </Modal>
  );
}

/** `/settings/approval-rules/[flow]/history`: published versions with their notes and changes. */
export function ApprovalRulesHistory({ flow }: { flow: string }) {
  const f = RULE_FLOWS.find((x) => x.slug === flow);
  const db = useOpsDb("rules");
  const q = useQuery(
    () => operationsApi.getApprovalFlow(f?.subject ?? "requisition"),
    [f?.subject],
  );
  if (!f) return <ErrorState title="This approval flow doesn't exist" />;
  return (
    <ApprovalRulesShell>
      <div className="flex flex-col gap-5">
        <Link
          href={`/settings/approval-rules/${f.slug}`}
          className="text-sm text-ink-3 hover:text-ink"
        >
          ← {f.label} rules
        </Link>
        <h1 className="text-[24px] leading-tight font-semibold md:text-[30px]">
          Change history · {f.label}
        </h1>
        {q.error && !q.data ? (
          <ErrorState
            title="Couldn't load the history."
            description={errorText(q.error)}
            onRetry={q.retry}
          />
        ) : !q.data ? (
          <LinesSkeleton rows={6} />
        ) : (
          <ol className="flex flex-col gap-4">
            {q.data.versions.map((v, i) => (
              <li key={v.id}>
                <Panel>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">Version {v.version}</span>
                      {i === 0 ? <Chip tone="success">In use</Chip> : null}
                    </div>
                    <span className="text-sm text-ink-4">
                      {db.users.find((u) => u.id === v.publishedBy)?.name ??
                        "—"}{" "}
                      · {formatDate(v.publishedAt, "datetime")}
                    </span>
                  </div>
                  <p className="mt-2 text-sm text-ink-2">“{v.note}”</p>
                  <ul className="mt-2 list-disc pl-5 text-sm text-ink-3">
                    {v.changes.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer text-brand-ink">
                      Rules in this version ({v.rules.length})
                    </summary>
                    <ol className="mt-2 flex flex-col gap-1">
                      {v.rules.map((r, k) => (
                        <li
                          key={r.id}
                          className="flex flex-wrap items-center gap-1.5"
                        >
                          <span className="font-medium">
                            {k + 1}. {r.name}
                          </span>
                          {r.conditions.map((c, j) => (
                            <Chip key={j}>{conditionText(c)}</Chip>
                          ))}
                          <Chip tone="brand">
                            {r.steps.map(roleShort).join(" → ")}
                          </Chip>
                        </li>
                      ))}
                    </ol>
                  </details>
                </Panel>
              </li>
            ))}
          </ol>
        )}
      </div>
    </ApprovalRulesShell>
  );
}
