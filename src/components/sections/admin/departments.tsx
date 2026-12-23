"use client";

import { IS_API } from "@/data/api/source";
import { useOrgDb } from "@/data/api/org-db";
import { createColumnHelper } from "@tanstack/react-table";
import { ArchiveIcon, ArchiveRestoreIcon, PencilIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useCan } from "@/components/auth/session";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { ConfirmDialog, SidePanel } from "@/components/blocks/overlays";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionMenu } from "@/components/ui/action-menu";
import { Callout } from "@/components/ui/feedback";
import { LockedInput } from "@/components/ui/field-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { PersonCell } from "@/components/ui/rows";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { settingsApi } from "@/data/api";
import { departmentUsage, type DepartmentInput } from "@/data/api/settings";
import type { Department } from "@/domain/index";
import { ROLE_LABELS } from "@/domain/people";
import { errorText, toastUndo } from "@/lib/feedback";
import { departments as deptTones } from "@/lib/tones";
import { SettingsHeader } from "./settings-parts";

type Row = Department & {
  manager?: string;
  managerRole?: string;
  people: number;
  openRequests: number;
};
const col = createColumnHelper<typeof dataTableFeatures, Row>();
const swatch = (d: Department) => deptTones[d.id]?.color ?? "var(--ink-4)";

/** S57-a `/settings/departments`: names, codes, managers; archive only when nothing is open. */
export function DepartmentsPage() {
  const db = useOrgDb();
  const canEdit = useCan("settings.company", "edit");
  const [editing, setEditing] = useState<Row>();
  const [archive, setArchive] = useState<Row>();
  const [busy, setBusy] = useState(false);

  const rows: Row[] = db.departments.map((d) => {
    const m = db.users.find((u) => u.id === d.headId);
    return {
      ...d,
      manager: m?.name,
      managerRole: m ? ROLE_LABELS[m.role] : undefined,
      ...(IS_API ? (d as typeof d & ReturnType<typeof departmentUsage>) : departmentUsage(db, d.id)),
    };
  });

  const setArchived = async (d: Row, archived: boolean) => {
    setBusy(true);
    try {
      await settingsApi.setDepartmentArchived(d.id, archived);
      setArchive(undefined);
      if (archived)
        toastUndo(`${d.name} archived`, () =>
          settingsApi.setDepartmentArchived(d.id, false),
        );
      else toast.success(`${d.name} restored`);
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const actions = (d: Row) =>
    canEdit ? (
      <ActionMenu
        label={`Actions for ${d.name}`}
        items={[
          {
            label: "Edit",
            icon: <PencilIcon />,
            onSelect: () => setEditing(d),
          },
          d.archived
            ? {
                label: "Restore",
                icon: <ArchiveRestoreIcon />,
                onSelect: () => void setArchived(d, false),
              }
            : {
                label: "Archive",
                icon: <ArchiveIcon />,
                danger: true,
                onSelect: () => setArchive(d),
              },
        ]}
      />
    ) : null;

  const columns = col.columns([
    col.accessor("name", {
      header: "Department",
      cell: (c) => (
        <span className="flex items-center gap-2.5 font-medium">
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-full"
            style={{ background: swatch(c.row.original) }}
          />
          {c.getValue()}
        </span>
      ),
    }),
    col.accessor((d) => d.code ?? "", {
      id: "code",
      header: "Code",
      cell: (c) => (
        <span className="font-mono text-[13px] tabular-nums">
          {c.getValue()}
        </span>
      ),
    }),
    col.accessor((d) => d.manager ?? "", {
      id: "manager",
      header: "Manager",
      cell: (c) =>
        c.row.original.manager ? (
          <PersonCell
            name={c.row.original.manager}
            meta={c.row.original.managerRole}
          />
        ) : (
          <span className="text-ink-4">No manager</span>
        ),
    }),
    col.accessor("people", {
      header: "People",
      meta: { numeric: true },
      cell: (c) => <span className="tabular-nums">{c.getValue()}</span>,
    }),
    col.accessor("openRequests", {
      header: "Open requests",
      meta: { numeric: true, hideBelow: "lg" },
      cell: (c) => <span className="tabular-nums">{c.getValue()}</span>,
    }),
    col.accessor((d) => (d.archived ? "Archived" : "Active"), {
      id: "status",
      header: "Status",
      cell: (c) => (
        <Badge variant={c.row.original.archived ? "neutral" : "success"}>
          {c.getValue()}
        </Badge>
      ),
    }),
    col.display({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: (c) => actions(c.row.original),
      meta: { className: "w-12" },
    }),
  ]);

  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader
        title="Departments"
        description="Who runs each part of PEC. Department managers approve their team's requests."
        types={["department"]}
        module="settings.company"
      />
      {!canEdit ? (
        <Callout tone="info">
          Only Admins and the CEO can change departments.
        </Callout>
      ) : null}
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(d) => d.id}
        onRowClick={canEdit ? (d) => setEditing(d) : undefined}
        activeRowId={editing?.id}
        isRowMuted={(d) => !!d.archived}
        caption="Departments"
        mobileCard={(d) => (
          <div className="flex items-start gap-3">
            <span
              aria-hidden
              className="mt-1.5 size-2.5 shrink-0 rounded-full"
              style={{ background: swatch(d) }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-medium">
                {d.name}{" "}
                <span className="font-mono text-xs text-ink-4">{d.code}</span>
              </div>
              <div className="text-sm text-ink-3">
                {d.manager ?? "No manager"}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-4">
                <span>{d.people} people</span>·
                <span>{d.openRequests} open requests</span>
                <Badge variant={d.archived ? "neutral" : "success"}>
                  {d.archived ? "Archived" : "Active"}
                </Badge>
              </div>
            </div>
            <span onClick={(e) => e.stopPropagation()}>{actions(d)}</span>
          </div>
        )}
      />
      <p className="text-xs text-ink-4">
        The five departments are built into PEC&apos;s modules, permissions and
        ledger. Adding a new one needs a system update; ask your PEC partner.
      </p>
      {editing ? (
        <DepartmentPanel
          key={editing.id}
          dept={editing}
          onClose={() => setEditing(undefined)}
        />
      ) : null}
      <ConfirmDialog
        open={!!archive}
        onOpenChange={(o) => !o && setArchive(undefined)}
        title={`Archive ${archive?.name}?`}
        description={
          archive && (archive.people || archive.openRequests)
            ? `${archive.name} still has ${archive.people} people and ${archive.openRequests} open requests. Move or close them first.`
            : "It disappears from pickers. Past records keep it."
        }
        confirmLabel="Archive"
        danger
        loading={busy}
        onConfirm={() => archive && void setArchived(archive, true)}
      />
    </div>
  );
}

function DepartmentPanel({
  dept,
  onClose,
}: {
  dept: Row;
  onClose: () => void;
}) {
  const db = useOrgDb();
  const initial: DepartmentInput = {
    name: dept.name,
    code: dept.code ?? "",
    headId: dept.headId,
    colour: dept.colour,
  };
  const [v, setV] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  const managers = db.users.filter(
    (u) => u.status === "active" && !["door-staff", "auditor"].includes(u.role),
  );
  const save = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await settingsApi.saveDepartment(dept.id, v);
      toast.success(`${v.name} saved`);
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <SidePanel
      open
      onOpenChange={(o) => !o && onClose()}
      dirty={dirty}
      fullPageOnMobile
      title={`Edit ${dept.name}`}
      description="Changes show everywhere this department appears."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} loading={saving} disabled={!dirty}>
            Save department
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <FormField label="Name" htmlFor="dep-name" required>
          <Input
            id="dep-name"
            value={v.name}
            onChange={(e) => setV({ ...v, name: e.target.value })}
            className="h-11 md:h-9"
          />
        </FormField>
        <FormField
          label="Code"
          htmlFor="dep-code"
          required
          helper="2–4 letters, used on cost centres and reports"
        >
          <Input
            id="dep-code"
            value={v.code}
            maxLength={4}
            onChange={(e) =>
              setV({
                ...v,
                code: e.target.value.toUpperCase().replace(/[^A-Z]/g, ""),
              })
            }
            className="h-11 font-mono md:h-9"
          />
        </FormField>
        <FormField label="Manager" htmlFor="dep-head">
          <Select
            value={v.headId ?? ""}
            onValueChange={(headId) =>
              setV({ ...v, headId: headId || undefined })
            }
          >
            <SelectTrigger id="dep-head" className="h-11 w-full md:h-9">
              <SelectValue placeholder="Choose a person" />
            </SelectTrigger>
            <SelectContent>
              {managers.map((u) => (
                <SelectItem key={u.id} value={u.id} className="min-h-10">
                  {u.name} · {ROLE_LABELS[u.role]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Parent" htmlFor="dep-parent">
          <LockedInput
            id="dep-parent"
            value={dept.id === "admin" ? "None (top level)" : "Administration"}
            why="Every department reports to Administration"
          />
        </FormField>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : null}
      </div>
    </SidePanel>
  );
}
