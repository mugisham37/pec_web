"use client";

import { useOrgDb } from "@/data/api/org-db";
import { createColumnHelper } from "@tanstack/react-table";
import { useState } from "react";
import { toast } from "sonner";
import { useCan } from "@/components/auth/session";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { SidePanel } from "@/components/blocks/overlays";
import { NumberPatternPreview } from "@/components/blocks/settings";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { settingsApi } from "@/data/api";
import {
  numberFormatErrors,
  numberingState,
  type NumberFormatInput,
} from "@/data/api/settings";
import { today } from "@/data/clock";
import { formatDocNumber, type NumberFormat } from "@/domain/settings";
import { errorText } from "@/lib/feedback";
import { SettingsHeader } from "./settings-parts";

type Row = NumberFormat & { last: number; nextNo: number; example: string };
const col = createColumnHelper<typeof dataTableFeatures, Row>();
const YEAR_TEXT = {
  YYYY: "Year (2026)",
  YY: "Short year (26)",
  none: "No year",
} as const;

/** S57-b `/settings/numbering`: one pattern per document type, live preview, never below the last number used. */
export function NumberingPage() {
  const db = useOrgDb();
  const canEdit = useCan("settings.company", "edit");
  const [editing, setEditing] = useState<string>();
  const rows: Row[] = db.numberFormats.map((f) => {
    const s = numberingState(db, f);
    return {
      ...f,
      last: s.last,
      nextNo: s.next,
      example: formatDocNumber(f, today(), s.next),
    };
  });
  const open = rows.find((r) => r.id === editing);
  const columns = col.columns([
    col.accessor("label", {
      header: "Document",
      cell: (c) => <span className="font-medium">{c.getValue()}</span>,
    }),
    col.accessor("example", {
      header: "Next number",
      cell: (c) => (
        <span className="font-mono text-[13px] font-semibold tabular-nums">
          {c.getValue()}
        </span>
      ),
    }),
    col.accessor((r) => YEAR_TEXT[r.year], {
      id: "year",
      header: "Year",
      meta: { hideBelow: "xl" },
    }),
    col.accessor("reset", {
      header: "Restarts",
      meta: { hideBelow: "lg" },
      cell: (c) => (c.getValue() === "yearly" ? "Every January" : "Never"),
    }),
    col.accessor("last", {
      header: "Last used",
      meta: { numeric: true, hideBelow: "lg" },
      cell: (c) => <span className="tabular-nums">{c.getValue() || "—"}</span>,
    }),
    col.display({
      id: "edit",
      header: () => <span className="sr-only">Edit</span>,
      cell: (c) =>
        canEdit ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={(e) => (
              e.stopPropagation(),
              setEditing(c.row.original.id)
            )}
          >
            Edit
          </Button>
        ) : null,
      meta: { className: "w-16" },
    }),
  ]);
  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader
        title="Document numbering"
        description="How new invoices, bills, requests and receipts are numbered. Existing numbers never change."
        types={["number-format"]}
        module="settings.company"
      />
      {!canEdit ? (
        <Callout tone="info">
          Only Admins and the CEO can change numbering.
        </Callout>
      ) : null}
      <DataTable
        data={rows}
        columns={columns}
        getRowId={(r) => r.id}
        activeRowId={editing}
        onRowClick={canEdit ? (r) => setEditing(r.id) : undefined}
        caption="Number formats"
        mobileCard={(r) => (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <div className="font-medium">{r.label}</div>
              <div className="font-mono text-[13px] font-semibold tabular-nums">
                {r.example}
              </div>
              <div className="text-xs text-ink-4">
                {r.reset === "yearly"
                  ? "Restarts every January"
                  : "Never restarts"}{" "}
                · last used {r.last || "—"}
              </div>
            </div>
          </div>
        )}
      />
      {open ? (
        <FormatPanel
          key={open.id}
          row={open}
          onClose={() => setEditing(undefined)}
        />
      ) : null}
    </div>
  );
}

function FormatPanel({ row, onClose }: { row: Row; onClose: () => void }) {
  const db = useOrgDb();
  const initial: NumberFormatInput = {
    prefix: row.prefix,
    sep: row.sep,
    year: row.year,
    pad: row.pad,
    reset: row.reset,
    next: row.nextNo,
  };
  const [v, setV] = useState(initial);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(v) !== JSON.stringify(initial);
  const errors = numberFormatErrors(db, row.id, v);
  const set = (p: Partial<NumberFormatInput>) => setV((x) => ({ ...x, ...p }));
  const save = async () => {
    setSaving(true);
    try {
      await settingsApi.updateNumberFormat(row.id, v);
      toast.success(`${row.label} numbering saved`, {
        description: `Next: ${formatDocNumber(v, today(), v.next)}`,
      });
      onClose();
    } catch (e) {
      toast.error(errorText(e));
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
      title={`${row.label} numbering`}
      description="Applies to new documents only."
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            onClick={save}
            loading={saving}
            disabled={!dirty || Object.keys(errors).length > 0}
          >
            Save numbering
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div
          className="rounded-card border border-line bg-subtle p-4"
          aria-live="polite"
        >
          <NumberPatternPreview
            pattern={v}
            next={v.next}
            year={Number(today().slice(0, 4))}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <FormField
            label="Prefix"
            htmlFor="nf-prefix"
            required
            error={errors.prefix}
          >
            <Input
              id="nf-prefix"
              value={v.prefix}
              maxLength={4}
              aria-invalid={errors.prefix ? true : undefined}
              onChange={(e) =>
                set({
                  prefix: e.target.value.toUpperCase().replace(/[^A-Z]/g, ""),
                })
              }
              className="h-11 font-mono md:h-9"
            />
          </FormField>
          <FormField label="Separator" htmlFor="nf-sep">
            <Select
              value={v.sep || "none"}
              onValueChange={(s) =>
                set({ sep: s === "none" ? "" : (s as "-" | "/") })
              }
            >
              <SelectTrigger id="nf-sep" className="h-11 w-full md:h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="-">Dash –</SelectItem>
                <SelectItem value="/">Slash /</SelectItem>
                <SelectItem value="none">None</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>
        <FormField label="Year in the number" htmlFor="nf-year">
          <SegmentedControl
            aria-label="Year in the number"
            value={v.year}
            onChange={(year) =>
              set({ year, ...(year === "none" && { reset: "never" as const }) })
            }
            segments={[
              { value: "YYYY", label: "2026" },
              { value: "YY", label: "26" },
              { value: "none", label: "None" },
            ]}
          />
        </FormField>
        <div className="grid grid-cols-2 gap-4">
          <FormField
            label="Digits"
            htmlFor="nf-pad"
            error={errors.pad}
            helper="Grows past 9999, never cuts"
          >
            <Input
              id="nf-pad"
              type="number"
              inputMode="numeric"
              min={1}
              max={8}
              value={v.pad}
              onChange={(e) => set({ pad: Number(e.target.value) })}
              className="h-11 tabular-nums md:h-9"
            />
          </FormField>
          <FormField label="Restart numbering" htmlFor="nf-reset">
            <Select
              value={v.reset}
              onValueChange={(reset) =>
                set({ reset: reset as "yearly" | "never" })
              }
              disabled={v.year === "none"}
            >
              <SelectTrigger id="nf-reset" className="h-11 w-full md:h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="yearly">Every January</SelectItem>
                <SelectItem value="never">Never</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </div>
        <FormField
          label="Next number"
          htmlFor="nf-next"
          required
          error={errors.next}
          helper={
            row.last ? `Last used: ${row.last}` : "None used yet this year"
          }
        >
          <Input
            id="nf-next"
            type="number"
            inputMode="numeric"
            min={1}
            value={v.next}
            aria-invalid={errors.next ? true : undefined}
            onChange={(e) => set({ next: Number(e.target.value) })}
            className="h-11 tabular-nums md:h-9"
          />
        </FormField>
      </div>
    </SidePanel>
  );
}
