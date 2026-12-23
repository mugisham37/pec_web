"use client";

import { useOrgDb } from "@/data/api/org-db";
import { createColumnHelper } from "@tanstack/react-table";
import {
  CheckCircle2Icon,
  AlertTriangleIcon,
  LockIcon,
  MailIcon,
  PlusIcon,
  SendIcon,
  UserXIcon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useCan, useSession } from "@/components/auth/session";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { ConfirmDialog, SidePanel } from "@/components/blocks/overlays";
import { EmptyState } from "@/components/blocks/states";
import {
  ListPage,
  ListToolbar,
} from "@/components/sections/scaffold/list-page";
import { ExportMenu } from "@/components/sections/shared/export-menu";
import { ActionMenu, type ActionItem } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Chip, DepartmentChip } from "@/components/ui/chip";
import { Combobox } from "@/components/ui/combobox";
import { RelativeTime } from "@/components/ui/date-text";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { PersonAvatar } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { PersonCell, ToggleRow } from "@/components/ui/rows";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { guardPanel } from "@/lib/panel-guard";
import { cn } from "@/lib/utils";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { peopleApi, useQuery } from "@/data/api";
import { everyPage, useCursorList } from "@/hooks/use-cursor-list";
import {
  inviteErrors,
  inviteExpiry,
  needsDepartment,
  type InviteErrors,
  type InviteInput,
} from "@/data/api/people";
import { daysBetween, today } from "@/data/clock";
import type { OperatingDepartment } from "@/domain/common";
import { ROLE_LABELS, type RoleSlug, type User } from "@/domain/people";
import { userChangeError } from "@/domain/permissions";
import { approvalLimit } from "@/domain/rules";
import { errorText, notify, toastUndo } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { departments } from "@/lib/tones";
import {
  parseAsArrayOf,
  parseAsEnum,
  parseAsString,
  useQueryStates,
} from "@/lib/url-state";
import { GuardNote, PermissionPreview } from "./permission-bits";
import { AdminSettingsLayout } from "./settings-nav";

const TABS = ["all", "active", "invited", "deactivated"] as const;
type Tab = (typeof TABS)[number];
const SPEC = {
  status: { ...parseAsEnum(TABS), default: "all" as Tab },
  q: { ...parseAsString, default: "" },
  dept: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  role: { ...parseAsArrayOf(parseAsString), default: [] as string[] },
  invite: { ...parseAsString, default: "", history: "push" as const },
  edit: { ...parseAsString, default: "", history: "push" as const },
};
const ROLES = Object.keys(ROLE_LABELS) as RoleSlug[];
const DEPTS: OperatingDepartment[] = ["real-estate", "events", "ecommerce"];
const tabOf = (u: User): Exclude<Tab, "all"> =>
  u.status === "suspended" ? "deactivated" : u.status;
const col = createColumnHelper<typeof dataTableFeatures, User>();

/** Role default limit unless the user has an override; "No limit" for the CEO. */
function limitText(u: User) {
  const l = u.approvalLimit ?? approvalLimit(u.role);
  if (l === null) return "No limit";
  if (!l) return "—";
  return `${formatRWF(l)}${u.approvalLimit === undefined ? "" : " (override)"}`;
}

function TwoStep({ u }: { u: User }) {
  if (u.status === "invited") return <span className="text-ink-5">—</span>;
  return u.mfa ? (
    <span className="inline-flex items-center gap-1.5 text-sm text-ink-2">
      <CheckCircle2Icon className="size-4 text-success" /> On
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-sm text-warning">
      <AlertTriangleIcon className="size-4" /> Setup pending
    </span>
  );
}

function StatusLine({ u }: { u: User }) {
  if (u.status === "invited") {
    const left = daysBetween(today(), inviteExpiry(u));
    return (
      <Chip tone={left < 0 ? "danger" : "info"}>
        {left < 0
          ? "Invite expired"
          : `Invited · expires in ${left} day${left === 1 ? "" : "s"}`}
      </Chip>
    );
  }
  if (u.status === "suspended") return <Chip tone="neutral">Deactivated</Chip>;
  if (u.role === "auditor" && u.accessEndsAt)
    return (
      <span
        className={
          u.accessEndsAt < today()
            ? "text-sm text-danger"
            : "text-sm text-ink-3"
        }
      >
        {u.accessEndsAt < today() ? "Access ended" : "Access ends"}{" "}
        {formatDate(u.accessEndsAt)}
      </span>
    );
  return u.lastLoginAt ? (
    <RelativeTime value={u.lastLoginAt} className="text-sm text-ink-3" />
  ) : (
    <span className="text-ink-5">Never</span>
  );
}

/** S54 `/settings/users`: people, invites, roles and departments. Changes go through the admin guards. */
export function UsersPage() {
  const { user: me } = useSession();
  const canEdit = useCan("users", "edit");
  const [q, setQ] = useQueryStates(SPEC);
  const needle = q.q.trim().toLowerCase();
  const filters = {
    q: needle || undefined,
    department: q.dept.join(",") || undefined,
    role: q.role.join(",") || undefined,
    status: q.status === "all" ? undefined : q.status === "deactivated" ? "suspended" : q.status,
  };
  const data = useCursorList(peopleApi.pageUsers, filters, 25);
  const shown = data.table.data;
  // The last-admin guard needs every admin, not just this page.
  const admins = useQuery(() => peopleApi.listUsers({ role: "system-admin" }), []);
  const users = useMemo(
    () => [...new Map([...shown, ...(admins.data ?? []), ...(me ? [me] : [])].map((u) => [u.id, u])).values()],
    [shown, admins.data, me],
  );
  const [confirm, setConfirm] = useState<{
    kind: "deactivate" | "revoke";
    u: User;
  }>();
  const [busy, setBusy] = useState(false);

  const counts = data.data?.counts;
  const countOf = (status?: string) => (counts ?? []).filter((c) => !status || c.status === status).reduce((sum, c) => sum + c.count, 0);
  const totals = {
    all: countOf(),
    active: countOf("active"),
    invited: countOf("invited"),
    deactivated: countOf("suspended"),
  };
  // A deep link (`?edit=slug`) may point past this page.
  const onPage = q.edit ? users.find((u) => u.slug === q.edit) : undefined;
  const linked = useQuery(async () => (q.edit && !onPage ? (await peopleApi.pageUsers({ slug: q.edit })).items[0] : undefined), [q.edit, !!onPage]);
  const editing = onPage ?? (linked.data?.slug === q.edit ? linked.data : undefined);

  const guardFor = (u: User, next: Partial<Pick<User, "role" | "status">>) =>
    me ? userChangeError(users.some((x) => x.id === u.id) ? users : [...users, u], me.id, u.id, next) : undefined;

  const run = async <T,>(p: Promise<T>, ok: (r: T) => void) => {
    setBusy(true);
    try {
      ok(await p);
    } catch (e) {
      notify.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const resend = (u: User) =>
    run(peopleApi.resendInvite(u.id), () =>
      notify.success(
        `Invite resent to ${u.email}`,
        "By email and SMS. It works for 7 days.",
      ),
    );
  const reactivate = (u: User) =>
    run(peopleApi.setUserStatus(u.id, "active"), () =>
      toastUndo(`${u.name} reactivated`, () =>
        peopleApi.setUserStatus(u.id, "suspended"),
      ),
    );
  const doConfirm = () => {
    if (!confirm) return;
    const { kind, u } = confirm;
    if (kind === "deactivate")
      void run(peopleApi.setUserStatus(u.id, "suspended"), () => {
        setConfirm(undefined);
        toastUndo(`${u.name} deactivated`, () =>
          peopleApi.setUserStatus(u.id, "active"),
        );
      });
    else
      void run(peopleApi.revokeInvite(u.id), (rec) => {
        setConfirm(undefined);
        toastUndo(`Invite for ${u.name} revoked`, () =>
          peopleApi.restoreUser(rec),
        );
      });
  };

  const menu = (u: User): ActionItem[] => {
    const deactivateBlock = guardFor(u, { status: "suspended" });
    return [
      {
        label: "Edit role & department",
        onSelect: () => guardPanel(() => setQ({ edit: u.slug }, "push")),
      },
      ...(u.status === "invited"
        ? [
            {
              label: "Resend invite",
              icon: <SendIcon />,
              onSelect: () => void resend(u),
            },
            "separator" as const,
            {
              label: "Revoke invite",
              danger: true,
              onSelect: () => setConfirm({ kind: "revoke", u }),
            },
          ]
        : u.status === "suspended"
          ? [{ label: "Reactivate", onSelect: () => void reactivate(u) }]
          : [
              "separator" as const,
              deactivateBlock
                ? {
                    label:
                      u.id === me?.id
                        ? "Deactivate (that's you)"
                        : "Deactivate (last admin)",
                    disabled: true,
                    onSelect: () => {},
                  }
                : {
                    label: "Deactivate",
                    icon: <UserXIcon />,
                    danger: true,
                    onSelect: () => setConfirm({ kind: "deactivate", u }),
                  },
            ]),
    ];
  };

  const columns = col.columns([
    col.accessor("name", {
      header: "Person",
      cell: (c) => (
        <PersonCell
          className="min-w-52"
          name={
            c.row.original.name + (c.row.original.id === me?.id ? " (you)" : "")
          }
          meta={c.row.original.email}
        />
      ),
    }),
    col.accessor("role", {
      header: "Role",
      cell: (c) => <Chip tone="brand">{ROLE_LABELS[c.getValue()]}</Chip>,
    }),
    col.accessor((u) => u.department ?? "", {
      id: "dept",
      header: "Department",
      enableSorting: false,
      cell: (c) =>
        c.row.original.department ? (
          <DepartmentChip department={c.row.original.department} />
        ) : (
          <Chip tone="neutral">All</Chip>
        ),
      meta: { hideBelow: "md" },
    }),
    col.accessor("mfa", {
      header: "2-step",
      enableSorting: false,
      cell: (c) => <TwoStep u={c.row.original} />,
      meta: { hideBelow: "lg" },
    }),
    col.display({
      id: "limit",
      header: "Approval limit",
      cell: (c) => (
        <span className="text-sm whitespace-nowrap tabular-nums">
          {limitText(c.row.original)}
        </span>
      ),
      meta: { hideBelow: "xl" },
    }),
    col.accessor((u) => u.lastLoginAt ?? "", {
      id: "last",
      header: "Last active",
      enableSorting: false,
      cell: (c) => (
        <div className="flex items-center gap-2 whitespace-nowrap">
          <StatusLine u={c.row.original} />
          {canEdit && c.row.original.status === "invited" ? (
            <Button
              variant="link"
              size="sm"
              onClick={(e) => (
                e.stopPropagation(),
                void resend(c.row.original)
              )}
            >
              Resend
            </Button>
          ) : null}
        </div>
      ),
      meta: { hideBelow: "lg" },
    }),
    ...(canEdit
      ? [
          col.display({
            id: "actions",
            header: () => <span className="sr-only">Actions</span>,
            cell: (c) => (
              <div onClick={(e) => e.stopPropagation()}>
                <ActionMenu
                  label={`Actions for ${c.row.original.name}`}
                  items={menu(c.row.original)}
                />
              </div>
            ),
          }),
        ]
      : []),
  ]);

  return (
    <AdminSettingsLayout>
      <ListPage
        title="Users"
        description={
          counts
            ? `${totals.all} people · ${totals.active} active · ${totals.invited} invited · ${totals.deactivated} deactivated`
            : "People who can sign in to PEC"
        }
        error={data.error && !data.data ? data.error : undefined}
        onRetry={data.retry}
        actions={
          <>
            <ExportMenu
              title="PEC users"
              noun="people"
              rows={() => everyPage(peopleApi.pageUsers, filters)}
              count={q.status === "all" ? totals.all : totals[q.status]}
              columns={[
                { header: "Name", value: (u) => u.name },
                { header: "Email", value: (u) => u.email },
                { header: "Role", value: (u) => ROLE_LABELS[u.role] },
                {
                  header: "Department",
                  value: (u) =>
                    u.department ? departments[u.department].label : "All",
                },
                { header: "Status", value: (u) => tabOf(u) },
                { header: "2-step", value: (u) => (u.mfa ? "On" : "Off") },
                { header: "Approval limit", value: (u) => limitText(u) },
              ]}
            />
            {canEdit ? (
              <Button onClick={() => setQ({ invite: "1" }, "push")}>
                <PlusIcon /> Invite people
              </Button>
            ) : null}
          </>
        }
        toolbar={
          <ListToolbar
            search={{
              value: q.q,
              onChange: (v) => setQ({ q: v }),
              placeholder: "Search name or email…",
            }}
            chips={{
              options: TABS.map((t) => ({
                value: t,
                label: t[0]!.toUpperCase() + t.slice(1),
                count: totals[t],
              })),
              value: q.status,
              onChange: (v) => setQ({ status: v }),
            }}
            filters={[
              {
                key: "dept",
                label: "Department",
                options: [
                  ...DEPTS.map((d) => ({
                    value: d,
                    label: departments[d].label,
                  })),
                  { value: "all", label: "All departments (company-wide)" },
                ],
                value: q.dept,
                onChange: (v) => setQ({ dept: v }),
              },
              {
                key: "role",
                label: "Role",
                options: ROLES.map((r) => ({
                  value: r,
                  label: ROLE_LABELS[r],
                })),
                value: q.role,
                onChange: (v) => setQ({ role: v }),
              },
            ]}
            resultCount={counts ? (q.status === "all" ? totals.all : totals[q.status]) : undefined}
            noun="people"
          />
        }
        panel={
          canEdit ? (
            <>
              <InvitePanel
                open={q.invite === "1"}
                prefillName={q.invite === "1" && !shown.length ? q.q : ""}
                onClose={() => setQ({ invite: null })}
              />
              {editing ? (
                <EditUserPanel
                  key={editing.id}
                  user={editing}
                  guardFor={guardFor}
                  onClose={() => setQ({ edit: null })}
                />
              ) : null}
              <ConfirmDialog
                open={!!confirm}
                onOpenChange={(o) => !o && setConfirm(undefined)}
                danger
                loading={busy}
                title={
                  confirm?.kind === "revoke"
                    ? `Revoke the invite for ${confirm.u.name}?`
                    : `Deactivate ${confirm?.u.name}?`
                }
                description={
                  confirm?.kind === "revoke"
                    ? "The link in their email and SMS stops working."
                    : `${confirm?.u.name.split(" ")[0]} will be signed out everywhere. Their records stay.`
                }
                confirmLabel={
                  confirm?.kind === "revoke" ? "Revoke invite" : "Deactivate"
                }
                confirmText={
                  confirm?.kind === "deactivate" ? confirm.u.name : undefined
                }
                onConfirm={doConfirm}
              />
            </>
          ) : null
        }
      >
        <DataTable
          views="users"
          exportName="Users"
          {...data.table}
          columns={columns}
          getRowId={(u) => u.id}
          skeletonRows={9}
          activeRowId={me?.id}
          isRowMuted={(u) => u.status === "suspended"}
          onRowClick={
            canEdit ? (u) => guardPanel(() => setQ({ edit: u.slug }, "push")) : undefined
          }
          caption="Users"
          empty={
            <EmptyState
              title={needle ? `No one matches “${q.q}”` : "No one here"}
              description={
                needle
                  ? "Check the spelling, or invite them."
                  : "Try another status or filter."
              }
              action={
                canEdit && needle ? (
                  <Button onClick={() => setQ({ invite: "1" }, "push")}>
                    <MailIcon /> Invite {q.q.split(" ")[0]}?
                  </Button>
                ) : undefined
              }
            />
          }
          mobileCard={(u) => (
            <div className="flex items-start gap-3">
              <PersonAvatar name={u.name} size="md" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink">
                  {u.name}
                  {u.id === me?.id ? " (you)" : ""}
                </div>
                <div className="truncate text-xs text-ink-4">{u.email}</div>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <Chip tone="brand">{ROLE_LABELS[u.role]}</Chip>
                  {u.department ? (
                    <DepartmentChip department={u.department} />
                  ) : (
                    <Chip tone="neutral">All</Chip>
                  )}
                  {u.status !== "active" ? (
                    <StatusLine u={u} />
                  ) : !u.mfa ? (
                    <TwoStep u={u} />
                  ) : null}
                </div>
              </div>
              {canEdit ? (
                <div onClick={(e) => e.stopPropagation()}>
                  <ActionMenu label={`Actions for ${u.name}`} items={menu(u)} />
                </div>
              ) : null}
            </div>
          )}
        />
      </ListPage>
    </AdminSettingsLayout>
  );
}

/* ------------------------------------------------------------------ forms */

type Draft = InviteInput & { message: string };

function RoleAndScopeFields({
  draft,
  set,
  errors,
  managers,
  idPrefix,
}: {
  draft: Draft;
  set: (p: Partial<Draft>) => void;
  errors: InviteErrors;
  managers: User[];
  idPrefix: string;
}) {
  return (
    <>
      {/* S54: roles as buttons, not a dropdown. */}
      <div className="flex flex-col gap-1.5">
        <span id={`${idPrefix}-role`} className="text-sm font-medium">
          Role <span className="text-danger">*</span>
        </span>
        <div
          role="radiogroup"
          aria-labelledby={`${idPrefix}-role`}
          className="flex flex-wrap gap-2"
        >
          {ROLES.map((r) => {
            const on = draft.role === r;
            return (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => set({ role: r })}
                className={cn(
                  "inline-flex h-8 items-center rounded-control border px-3 text-[13px] font-medium transition-colors",
                  on
                    ? "border-ink bg-ink text-white shadow-button"
                    : "border-line bg-surface text-ink-2 shadow-xs hover:border-line-strong",
                )}
              >
                {ROLE_LABELS[r]}
              </button>
            );
          })}
        </div>
      </div>
      {needsDepartment(draft.role) ? (
        <FormField
          label="Department"
          htmlFor={`${idPrefix}-dept`}
          required
          error={errors.department}
        >
          <Select
            value={draft.department ?? ""}
            onValueChange={(v) => set({ department: v as OperatingDepartment })}
          >
            <SelectTrigger
              id={`${idPrefix}-dept`}
              className="w-full"
              aria-invalid={!!errors.department}
            >
              <SelectValue placeholder="Choose a department" />
            </SelectTrigger>
            <SelectContent>
              {DEPTS.map((d) => (
                <SelectItem key={d} value={d}>
                  {departments[d].label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      ) : null}
      {draft.role === "auditor" ? (
        <FormField
          label="Access ends"
          htmlFor={`${idPrefix}-ends`}
          required
          error={errors.accessEndsAt}
          helper="Auditors are signed out automatically after this day."
        >
          <IsoDatePicker
            id={`${idPrefix}-ends`}
            value={draft.accessEndsAt}
            onChange={(d) => set({ accessEndsAt: d || undefined })}
          />
        </FormField>
      ) : null}
      <FormField label="Reports to" htmlFor={`${idPrefix}-mgr`}>
        <Combobox
          id={`${idPrefix}-mgr`}
          value={draft.managerId}
          onChange={(v) => set({ managerId: v })}
          placeholder="No manager"
          options={managers.map((m) => ({
            value: m.id,
            label: m.name,
            hint: m.title,
            leading: <PersonAvatar name={m.name} size="xs" />,
          }))}
        />
      </FormField>
    </>
  );
}

function useManagers(excludeId?: string) {
  const db = useOrgDb();
  return db.users.filter(
    (u) =>
      u.status === "active" &&
      u.id !== excludeId &&
      ["ceo", "finance-manager", "department-manager", "system-admin"].includes(
        u.role,
      ),
  );
}

/** Invite people SidePanel (S54). Validates on blur/submit; toast.promise on send. */
function InvitePanel({
  open,
  onClose,
  prefillName,
}: {
  open: boolean;
  onClose: () => void;
  prefillName: string;
}) {
  const db = useOrgDb();
  const managers = useManagers();
  const empty: Draft = {
    name: prefillName,
    email: "",
    phone: "",
    role: "department-staff",
    message: "",
  };
  const [draft, setDraft] = useState<Draft>(empty);
  const [touched, setTouched] = useState(false);
  const [sending, setSending] = useState(false);
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const all = inviteErrors(draft, db.users);
  const errors = touched ? all : {};
  const first = draft.name.trim().split(" ")[0];
  const emailOk = !all.email && draft.email.includes("@");

  const close = () => {
    setDraft(empty);
    setTouched(false);
    onClose();
  };
  const send = async () => {
    setTouched(true);
    if (Object.keys(all).length) return;
    setSending(true);
    const p = peopleApi.inviteUser(draft);
    notify.promise(p, {
      loading: "Sending invite…",
      success: `Invite sent to ${draft.email.trim().toLowerCase()} by email and SMS`,
      error: (e) => errorText(e),
    });
    try {
      await p;
      close();
    } catch {
      /* toast shows it */
    } finally {
      setSending(false);
    }
  };

  const dirty = JSON.stringify(draft) !== JSON.stringify(empty);
  return (
    <SidePanel
      open={open}
      dirty={dirty}
      onOpenChange={(o) => !o && close()}
      title="Invite people"
      description="They get an email and SMS with a one-time link."
      fullPageOnMobile
      footer={
        <>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button onClick={() => void send()} loading={sending}>
            <SendIcon /> Send invite
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        onBlur={() => draft.name && draft.email && setTouched(true)}
      >
        <FormField
          label="Full name"
          htmlFor="inv-name"
          required
          error={errors.name}
        >
          <Input
            id="inv-name"
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
            autoComplete="off"
            placeholder="e.g. Divine Uwera"
            aria-invalid={!!errors.name}
          />
        </FormField>
        <FormField
          label="Work email"
          htmlFor="inv-email"
          required
          error={errors.email}
          helper={
            emailOk ? (
              <span className="inline-flex items-center gap-1 text-success">
                <CheckCircle2Icon className="size-3.5" /> Valid company email
              </span>
            ) : undefined
          }
        >
          <Input
            id="inv-email"
            type="email"
            value={draft.email}
            onChange={(e) => set({ email: e.target.value })}
            placeholder={`name@${db.company.email?.split("@")[1] ?? "company.rw"}`}
            aria-invalid={!!errors.email}
          />
        </FormField>
        <FormField
          label="Phone (optional)"
          htmlFor="inv-phone"
          error={errors.phone}
          helper="For the SMS link"
        >
          <Input
            id="inv-phone"
            type="tel"
            inputMode="tel"
            value={draft.phone}
            onChange={(e) => set({ phone: e.target.value })}
            placeholder="078 300 3307"
            aria-invalid={!!errors.phone}
          />
        </FormField>
        <RoleAndScopeFields
          draft={draft}
          set={set}
          errors={errors}
          managers={managers}
          idPrefix="inv"
        />
        <PermissionPreview
          firstName={first}
          role={draft.role}
          department={draft.department}
        />
        <div className="flex items-center gap-2 text-sm text-ink-3">
          <LockIcon className="size-4" /> 2-step verification is required for
          everyone. They set it up on first sign-in.
        </div>
        <FormField label="Welcome message (optional)" htmlFor="inv-msg">
          <Textarea
            id="inv-msg"
            rows={3}
            value={draft.message}
            onChange={(e) => set({ message: e.target.value })}
            placeholder={
              first ? `Welcome to PEC, ${first}!` : "Welcome to PEC!"
            }
          />
        </FormField>
      </form>
    </SidePanel>
  );
}

/** Edit role, department, manager, auditor end date. The guard note explains a blocked save. */
function EditUserPanel({
  user,
  onClose,
  guardFor,
}: {
  user: User;
  onClose: () => void;
  guardFor: (
    u: User,
    next: Partial<Pick<User, "role" | "status">>,
  ) => string | undefined;
}) {
  const db = useOrgDb();
  const managers = useManagers(user.id);
  const [draft, setDraft] = useState<Draft>({
    name: user.name,
    email: user.email,
    role: user.role,
    department: user.department,
    managerId: user.managerId,
    accessEndsAt: user.accessEndsAt,
    message: "",
  });
  const [saving, setSaving] = useState(false);
  const set = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const errors = inviteErrors(draft, db.users, user.id);
  const guard =
    draft.role !== user.role ? guardFor(user, { role: draft.role }) : undefined;
  const dirty =
    draft.role !== user.role ||
    draft.department !== user.department ||
    draft.managerId !== user.managerId ||
    draft.accessEndsAt !== user.accessEndsAt;

  const save = async () => {
    setSaving(true);
    try {
      const before = await peopleApi.updateUser(user.id, draft);
      onClose();
      toastUndo(
        `${user.name} is now ${ROLE_LABELS[draft.role]}${draft.department && needsDepartment(draft.role) ? ` · ${departments[draft.department].label}` : ""}`,
        () =>
          peopleApi.updateUser(user.id, {
            role: before.role,
            department: before.department,
            managerId: before.managerId,
            accessEndsAt: before.accessEndsAt,
          }),
      );
    } catch (e) {
      notify.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SidePanel
      open
      onOpenChange={(o) => !o && onClose()}
      dirty={dirty}
      title={user.name}
      description={user.email}
      fullPageOnMobile
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Tooltip>
            <TooltipTrigger asChild>
              <span tabIndex={guard || !dirty ? 0 : -1}>
                <Button
                  onClick={() => void save()}
                  loading={saving}
                  disabled={!dirty || !!guard || Object.keys(errors).length > 0}
                >
                  Save changes
                </Button>
              </span>
            </TooltipTrigger>
            {guard ? <TooltipContent>{guard}</TooltipContent> : null}
          </Tooltip>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
          <TwoStep u={user} />
          <span aria-hidden>·</span>
          <StatusLine u={user} />
        </div>
        <RoleAndScopeFields
          draft={draft}
          set={set}
          errors={errors}
          managers={managers}
          idPrefix="edit"
        />
        <GuardNote text={guard} />
        <PermissionPreview
          firstName={user.name.split(" ")[0]}
          role={draft.role}
          department={draft.department}
        />
        <ToggleRow
          id="edit-mfa"
          label="Require 2-step verification"
          description="Required for everyone"
          checked
          disabled
          onCheckedChange={() => {}}
        />
      </div>
    </SidePanel>
  );
}
