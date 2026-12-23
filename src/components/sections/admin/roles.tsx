"use client";

import { OrgGate, useOrgDb } from "@/data/api/org-db";
import { CheckIcon, LockIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { useCan } from "@/components/auth/session";
import { PageHeader } from "@/components/blocks/entity-header";
import { MatrixGrid } from "@/components/blocks/matrix-grid";
import { ConfirmDialog, SidePanel } from "@/components/blocks/overlays";
import { ErrorState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Banner } from "@/components/ui/feedback";
import { PeopleStack } from "@/components/ui/identity";
import { PersonCell, ToggleRow } from "@/components/ui/rows";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { peopleApi, useQuery } from "@/data/api";
import {
  ROLE_LABELS,
  type Role,
  type RoleSlug,
  type User,
} from "@/domain/people";
import {
  LEVELS,
  levelRank,
  MATRIX,
  MODULE_LABELS,
  type Grant,
  type Level,
  type Module,
  type RoleGrants,
} from "@/domain/permissions";
import { approvalLimit } from "@/domain/rules";
import { useIsMobile } from "@/hooks/use-mobile";
import { errorText, notify } from "@/lib/feedback";
import { formatRWF } from "@/lib/format";
import { departments } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { parseAsString, useQueryState } from "@/lib/url-state";
import {
  groupOf,
  LEVEL_TEXT,
  LevelChip,
  MODULE_GROUPS,
} from "./permission-bits";
import { AdminSettingsLayout } from "./settings-nav";

type Grants = Partial<Record<RoleSlug, RoleGrants>>;
const ROLES = Object.keys(ROLE_LABELS) as RoleSlug[];
const ORDER: Module[] = MODULE_GROUPS.flatMap((g) => g.modules);
/** Cells that would let a role lock everyone out of user management. */
const LOCKED = (role: RoleSlug, m: Module) =>
  (role === "ceo" || role === "system-admin") &&
  (m === "users" || m === "settings");

const same = (a: Grant, b: Grant) => JSON.stringify(a) === JSON.stringify(b);
const cell = (g: Grants, role: RoleSlug, m: Module): Grant =>
  g[role]?.[m] ?? MATRIX[role][m];
/** Sets one cell, dropping it when it matches the default so saved grants stay minimal. */
function setCell(g: Grants, role: RoleSlug, m: Module, next: Grant): Grants {
  const row = { ...g[role] };
  if (same(next, MATRIX[role][m])) delete row[m];
  else row[m] = next;
  return { ...g, [role]: row };
}
const savedOf = (roles: Role[]): Grants =>
  Object.fromEntries(
    roles.filter((r) => r.grants).map((r) => [r.id, r.grants!]),
  );

type Change = { role: RoleSlug; m: Module; from: Grant; to: Grant };
function diff(a: Grants, b: Grants): Change[] {
  return ROLES.flatMap((role) =>
    ORDER.map((m) => ({
      role,
      m,
      from: cell(a, role, m),
      to: cell(b, role, m),
    })).filter((c) => !same(c.from, c.to)),
  );
}
const changeText = (c: Change) =>
  `${ROLE_LABELS[c.role]} › ${MODULE_LABELS[c.m]}: ${c.from.level === c.to.level ? (c.to.export ? "export on" : "export off") : `${LEVEL_TEXT[c.from.level].label} → ${LEVEL_TEXT[c.to.level].label}`}`;

/** S55 `/settings/roles`: role × module matrix. Saves to db.roles, so every check() reflects it at once. */
export function RolesPage() {
  return (
    <OrgGate part="org">
      <Roles />
    </OrgGate>
  );
}

function Roles() {
  const db = useOrgDb();
  const canEdit = useCan("users", "edit");
  const mobile = useIsMobile();
  const q = useQuery(() => peopleApi.listRoles(), []);
  const saved = useMemo(() => savedOf(q.data ?? []), [q.data]);
  const [draft, setDraft] = useState<Grants>();
  const grants = draft ?? saved;
  const changes = diff(saved, grants);
  const [panel, setPanel] = useQueryState("role", {
    ...parseAsString,
    default: "",
    history: "push",
  });
  const open = ROLES.includes(panel as RoleSlug)
    ? (panel as RoleSlug)
    : undefined;
  const [confirm, setConfirm] = useState(false);
  const [saving, setSaving] = useState(false);

  const members = (r: RoleSlug) =>
    db.users.filter((u) => u.role === r && u.status === "active");
  const losses = changes.filter(
    (c) =>
      levelRank(c.to.level) < levelRank(c.from.level) ||
      (c.from.export && !c.to.export),
  );
  const affected = new Set(
    losses.flatMap((c) => members(c.role).map((u) => u.id)),
  ).size;

  const edit = (role: RoleSlug, m: Module, patch: Partial<Grant>) =>
    setDraft(setCell(grants, role, m, { ...cell(grants, role, m), ...patch }));
  const discard = () => {
    setDraft(undefined);
    notify.info("Changes discarded");
  };
  const save = async () => {
    setSaving(true);
    const summary =
      changes.length === 1
        ? changeText(changes[0]!)
        : `${changes.length} permission changes`;
    try {
      await peopleApi.saveRoleGrants(grants, summary);
      setDraft(undefined);
      setConfirm(false);
      const roles = [...new Set(changes.map((c) => ROLE_LABELS[c.role]))];
      notify.success(
        `${roles.join(", ")} updated (${changes.length} change${changes.length === 1 ? "" : "s"})`,
        "Applies at each user's next action.",
      );
    } catch (e) {
      notify.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const levelMenu = (role: RoleSlug, m: Module) => {
    const g = cell(grants, role, m);
    const changed = !same(g, cell(saved, role, m));
    const chip = (
      <span className="relative inline-flex">
        <LevelChip
          level={g.level}
          scoped={g.scope === "department" && g.level === "view"}
        />
        {changed ? (
          <span
            aria-label="Changed"
            className="absolute -top-1 -right-1 size-2 rounded-full bg-brand"
          />
        ) : null}
      </span>
    );
    const label = `${ROLE_LABELS[role]}, ${MODULE_LABELS[m]}: ${LEVEL_TEXT[g.level].label}`;
    if (!canEdit) return <span aria-label={label}>{chip}</span>;
    if (LOCKED(role, m))
      return (
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              tabIndex={0}
              aria-label={`${label}, locked`}
              className="inline-flex items-center gap-1"
            >
              {chip}
              <LockIcon className="size-3 text-ink-5" />
            </span>
          </TooltipTrigger>
          <TooltipContent>
            Locked — at least one role must manage users
          </TooltipContent>
        </Tooltip>
      );
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`${label}. Change`}
            className="rounded-full p-0.5 outline-none hover:bg-sunken focus-visible:ring-2 focus-visible:ring-brand"
          >
            {chip}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-64">
          <DropdownMenuLabel className="text-xs font-normal text-ink-4">
            {ROLE_LABELS[role]} · {MODULE_LABELS[m]}
          </DropdownMenuLabel>
          {[...LEVELS].reverse().map((l) => (
            <DropdownMenuItem
              key={l}
              onSelect={() =>
                edit(role, m, {
                  level: l,
                  ...(l === "none" && {
                    approve: undefined,
                    export: undefined,
                  }),
                })
              }
              className="items-start"
            >
              <CheckIcon
                className={cn(
                  "mt-0.5",
                  l === g.level ? "opacity-100" : "opacity-0",
                )}
              />
              <span>
                <span className="block text-sm">{LEVEL_TEXT[l].label}</span>
                <span className="block text-xs text-ink-4">
                  {LEVEL_TEXT[l].description}
                </span>
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  };

  if (q.error && !q.data)
    return (
      <AdminSettingsLayout>
        <ErrorState
          title="Couldn't load roles"
          description={errorText(q.error)}
          onRetry={q.retry}
        />
      </AdminSettingsLayout>
    );

  const limitOf = (r: RoleSlug) => {
    const l = approvalLimit(r);
    return l === null ? "No limit" : l ? formatRWF(l) : "—";
  };

  return (
    <AdminSettingsLayout>
      <div className="flex flex-col gap-5 pb-4">
        <PageHeader
          title="Roles & permissions"
          description={`${ROLES.length} roles · changes apply at each user's next action and are logged`}
        />
        {!canEdit ? (
          <Banner tone="info">
            Read-only. Only System admins and the CEO can change roles.
          </Banner>
        ) : null}
        {changes.length ? (
          <Banner
            tone="warning"
            className="sticky top-16 z-10 shadow-sm max-md:flex-wrap"
            action={
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={discard}>
                  Discard
                </Button>
                <Button
                  size="sm"
                  loading={saving}
                  onClick={() =>
                    losses.length ? setConfirm(true) : void save()
                  }
                >
                  Save changes
                </Button>
              </div>
            }
          >
            <span aria-live="polite">
              <b>
                {changes.length} unsaved change{changes.length === 1 ? "" : "s"}
              </b>
              {" · "}
              {changes.length <= 2
                ? changes.map(changeText).join(" · ")
                : `${changes.slice(0, 2).map(changeText).join(" · ")} …`}
            </span>
          </Banner>
        ) : null}

        {!q.data ? (
          <Skeleton className="h-[640px] w-full rounded-card" />
        ) : mobile ? (
          <ul className="flex flex-col gap-3">
            {ROLES.map((r) => {
              const counts = ORDER.reduce<Partial<Record<Level, number>>>(
                (acc, m) => ({
                  ...acc,
                  [cell(grants, r, m).level]:
                    (acc[cell(grants, r, m).level] ?? 0) + 1,
                }),
                {},
              );
              return (
                <li key={r}>
                  <button
                    type="button"
                    onClick={() => void setPanel(r)}
                    className="w-full rounded-card border border-line bg-surface p-4 text-left shadow-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        {ROLE_LABELS[r]}
                      </span>
                      <PeopleStack names={members(r).map((u) => u.name)} />
                    </div>
                    <p className="mt-1 text-xs text-ink-4">
                      {(
                        ["full", "edit", "department", "own", "view"] as Level[]
                      )
                        .filter((l) => counts[l])
                        .map((l) => `${LEVEL_TEXT[l].short} on ${counts[l]}`)
                        .join(" · ") || "No access"}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <MatrixGrid
            className="max-h-[calc(100dvh-14rem)] [&_thead_th]:min-w-28 [&_thead_th:first-child]:min-w-44 [&_tbody_th]:min-w-44"
            rows={[
              ...ORDER.map((m) => ({
                id: m,
                label: MODULE_LABELS[m],
                group: groupOf(m),
              })),
              {
                id: "limit",
                label: <b>Approval limit (RWF)</b>,
                group: "Approvals",
              },
            ]}
            columns={ROLES.map((r) => ({
              id: r,
              label: ROLE_LABELS[r],
              sub: `${members(r).length} ${members(r).length === 1 ? "person" : "people"}`,
            }))}
            activeColumn={open}
            onColumnClick={(id) => void setPanel(id)}
            renderCell={(row, role) =>
              row === "limit" ? (
                <span className="text-sm font-semibold tabular-nums">
                  {limitOf(role as RoleSlug)}
                </span>
              ) : (
                levelMenu(role as RoleSlug, row as Module)
              )
            }
          />
        )}
      </div>

      {open ? (
        <RolePanel
          role={open}
          members={db.users.filter(
            (u) => u.role === open && u.status !== "suspended",
          )}
          grants={grants}
          canEdit={canEdit}
          mobile={mobile}
          limit={limitOf(open)}
          description={db.roles.find((r) => r.id === open)?.description ?? ""}
          onEdit={(m, patch) => edit(open, m, patch)}
          onSetExport={(on) => {
            let g = grants;
            for (const m of ORDER) {
              const c = cell(g, open, m);
              if (c.level !== "none" && !LOCKED(open, m))
                g = setCell(g, open, m, { ...c, export: on || undefined });
            }
            setDraft(g);
          }}
          onClose={() => void setPanel(null)}
          footer={
            mobile && changes.length ? (
              <>
                <Button variant="outline" onClick={discard}>
                  Discard
                </Button>
                <Button loading={saving} onClick={() => (losses.length ? setConfirm(true) : void save())}>
                  Save {changes.length} change{changes.length === 1 ? "" : "s"}
                </Button>
              </>
            ) : undefined
          }
        />
      ) : null}

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        danger
        loading={saving}
        title={`${affected} ${affected === 1 ? "person" : "people"} will lose access`}
        description={losses
          .slice(0, 4)
          .map(
            (c) =>
              `${ROLE_LABELS[c.role]}: loses ${c.from.export && !c.to.export && c.from.level === c.to.level ? "export on" : "access to"} ${MODULE_LABELS[c.m]}`,
          )
          .join(". ")}
        confirmLabel="Save changes"
        onConfirm={() => void save()}
      />
    </AdminSettingsLayout>
  );
}

/** Role SidePanel: description, members, limit, export toggle; on phones also every module's level. */
function RolePanel({
  role,
  members,
  grants,
  canEdit,
  mobile,
  limit,
  description,
  onEdit,
  onSetExport,
  onClose,
  footer,
}: {
  footer?: ReactNode;
  role: RoleSlug;
  members: User[];
  grants: Grants;
  canEdit: boolean;
  mobile: boolean;
  limit: string;
  description: string;
  onEdit: (m: Module, patch: Partial<Grant>) => void;
  onSetExport: (on: boolean) => void;
  onClose: () => void;
}) {
  const exportOn = ORDER.some((m) => cell(grants, role, m).export);
  return (
    <SidePanel
      open
      onOpenChange={(o) => !o && onClose()}
      title={ROLE_LABELS[role]}
      description={description}
      fullPageOnMobile
      footer={footer}
    >
      <div className="flex flex-col gap-5">
        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink">
            Members ({members.length})
          </h3>
          {members.length ? (
            <ul className="flex flex-col gap-2">
              {members.map((u) => (
                <li key={u.id}>
                  <Link
                    href={`/settings/users?edit=${u.slug}`}
                    className="block rounded-control p-1 hover:bg-sunken"
                  >
                    <PersonCell
                      name={u.name}
                      meta={
                        u.department
                          ? departments[u.department].label
                          : u.status === "invited"
                            ? "Invited"
                            : u.title
                      }
                    />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-4">No one has this role yet.</p>
          )}
        </section>
        <section>
          <h3 className="text-sm font-semibold text-ink">Approval limit</h3>
          <p className="mt-1 text-2xl font-semibold tabular-nums">{limit}</p>
          <p className="text-xs text-ink-4">
            Above this, requests go to the next approver.{" "}
            <Link
              href="/settings/approval-rules"
              className="font-medium text-brand-ink hover:underline"
            >
              See approval rules
            </Link>
          </p>
        </section>
        <div className="border-t border-line">
          <ToggleRow
            id="role-mfa"
            label="Require 2-step verification"
            description="Required for everyone"
            checked
            disabled
            onCheckedChange={() => {}}
          />
          <ToggleRow
            id="role-export"
            label="Can export data"
            description="CSV and PDF downloads on modules this role can see"
            checked={exportOn}
            disabled={!canEdit}
            onCheckedChange={onSetExport}
          />
        </div>
        {mobile ? (
          <section className="flex flex-col gap-3">
            {MODULE_GROUPS.map((g) => (
              <div key={g.label}>
                <h3 className="mb-1 text-[11px] font-semibold tracking-wide text-ink-4 uppercase">
                  {g.label}
                </h3>
                {g.modules.map((m) => {
                  const c = cell(grants, role, m);
                  return (
                    <div
                      key={m}
                      className="flex items-center justify-between gap-3 py-1.5"
                    >
                      <label htmlFor={`lv-${m}`} className="text-sm text-ink-2">
                        {MODULE_LABELS[m]}
                      </label>
                      <Select
                        value={c.level}
                        disabled={!canEdit || LOCKED(role, m)}
                        onValueChange={(v) => onEdit(m, { level: v as Level })}
                      >
                        <SelectTrigger id={`lv-${m}`} className="w-36">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {[...LEVELS].reverse().map((l) => (
                            <SelectItem key={l} value={l}>
                              {LEVEL_TEXT[l].short}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
              </div>
            ))}
          </section>
        ) : null}
      </div>
    </SidePanel>
  );
}
