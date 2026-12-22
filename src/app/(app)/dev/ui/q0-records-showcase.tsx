"use client";

/** Q0 kit gallery: records (S56), tax (S61), import (S60), search (S65) parts in all states. */

import { createColumnHelper } from "@tanstack/react-table";
import { FileTextIcon, PlusIcon, ZapIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { KpiCard } from "@/components/blocks/cards";
import { DataTable, dataTableFeatures } from "@/components/blocks/data-table";
import {
  ColumnMapper,
  ImportCheckTable,
  ImportSummaryTiles,
  ValidatedCell,
  type ColumnMapping,
  type ImportFilter,
  type ImportRow,
} from "@/components/blocks/import";
import {
  AuditEventDetail,
  AuditFilterBar,
  DiffRow,
  IntegritySeal,
  MetaList,
  SavedViewsMenu,
  type AuditFilters,
  type SavedView,
} from "@/components/blocks/records";
import {
  KeyHintBar,
  ScopeTabs,
  SearchPreview,
  SearchResultRow,
  SearchResults,
  type SearchGroup,
} from "@/components/blocks/search";
import {
  PayrollTaxTable,
  RateVersionTable,
  StackedMoneyCell,
  SummaryLine,
  TaxBandsEditor,
  TaxDueSummary,
  type PayrollTaxGroup,
} from "@/components/blocks/tax";
import { Callout } from "@/components/ui/feedback";
import { Highlight } from "@/components/ui/highlight";
import {
  IssueChip,
  ModuleBadge,
  RiskBadge,
  StatusDot,
  type RiskLevel,
} from "@/components/ui/indicators";
import { PersonCell } from "@/components/ui/rows";
import { dayGroupLabel, type TaxBand } from "@/lib/records-kit";

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="mb-4 border-b border-line pb-2 text-lg font-semibold">
        {title}
      </h2>
      <div className="flex flex-col gap-6">{children}</div>
    </section>
  );
}
const Row = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-3">{children}</div>
);
const Label = ({ children }: { children: ReactNode }) => (
  <p className="text-xs font-medium tracking-wide text-ink-4 uppercase">
    {children}
  </p>
);

/* ------------------------------------------------------------- data */

const NOW = new Date("2026-12-21T13:00:00Z");

type Ev = {
  id: string;
  at: string;
  person: string;
  action: string;
  record: string;
  module: "settings" | "finance" | "operations" | "security" | "real-estate";
  risk: RiskLevel;
};
const events: Ev[] = [
  {
    id: "e1",
    at: "2026-12-21T09:24:00Z",
    person: "Diane Kamanzi",
    action: "changed permission",
    record: "Role: Department manager",
    module: "settings",
    risk: "high",
  },
  {
    id: "e2",
    at: "2026-12-21T09:02:00Z",
    person: "Diane Kamanzi",
    action: "approved",
    record: "REQ-2026-0066 · 1,850,000",
    module: "operations",
    risk: "medium",
  },
  {
    id: "e3",
    at: "2026-12-21T08:40:00Z",
    person: "Patrick Nshuti",
    action: "edited lease rent",
    record: "LS-2025-0042 · date only",
    module: "real-estate",
    risk: "low",
  },
  {
    id: "e4",
    at: "2026-12-21T07:12:00Z",
    person: "system",
    action: "failed sign-in ×3",
    record: "new device",
    module: "security",
    risk: "high",
  },
  {
    id: "e5",
    at: "2026-12-20T16:45:00Z",
    person: "Eric Mugabo",
    action: "exported report",
    record: "Annual tax summary 2026",
    module: "finance",
    risk: "medium",
  },
];
const ch = createColumnHelper<typeof dataTableFeatures, Ev>();
const evColumns = ch.columns([
  ch.accessor("at", {
    header: "Time",
    cell: (c) => (
      <span className="tabular-nums">
        {new Date(c.getValue()).toLocaleTimeString("en-GB", {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Africa/Kigali",
        })}
      </span>
    ),
  }),
  ch.accessor("person", {
    header: "Person",
    cell: (c) => <PersonCell name={c.getValue()} />,
  }),
  ch.accessor("action", { header: "Action" }),
  ch.accessor("record", { header: "Record", meta: { hideBelow: "lg" } }),
  ch.accessor("module", {
    header: "Module",
    cell: (c) => <ModuleBadge module={c.getValue()} />,
    meta: { hideBelow: "lg" },
  }),
  ch.accessor("risk", {
    header: "Risk",
    cell: (c) => <RiskBadge level={c.getValue()} />,
  }),
]);

const people = ["Diane Kamanzi", "Patrick Nshuti", "Eric Mugabo"];
const filterOptions = {
  person: people.map((p) => ({ value: p, label: p })),
  module: ["Finance", "Operations", "Real estate", "Security", "Settings"].map(
    (m) => ({ value: m.toLowerCase(), label: m }),
  ),
  action: ["approved", "changed permission", "exported", "signed in"].map(
    (a) => ({ value: a, label: a }),
  ),
  risk: [
    { value: "high", label: "High" },
    { value: "medium", label: "Medium" },
    { value: "low", label: "Low" },
  ],
};

// Rwanda PAYE bands; RSSB pension 6%/6%, maternity 0.3%/0.3%, CBHI 0.5% of net before CBHI.
const bands: TaxBand[] = [
  { lower: 0, upper: 60_000, rate: 0 },
  { lower: 60_000, upper: 100_000, rate: 0.1 },
  { lower: 100_000, upper: 200_000, rate: 0.2 },
  { lower: 200_000, upper: null, rate: 0.3 },
];
const payroll: PayrollTaxGroup[] = [
  {
    label: "Finance",
    rows: [
      {
        id: "p1",
        name: "Diane Kamanzi",
        gross: 1_200_000,
        paye: 324_000,
        pensionEE: 72_000,
        pensionER: 72_000,
        maternityEE: 3_600,
        maternityER: 3_600,
        cbhi: 4_002,
        net: 796_398,
      },
    ],
  },
  {
    label: "Real estate",
    rows: [
      {
        id: "p2",
        name: "Patrick Nshuti",
        gross: 450_000,
        paye: 99_000,
        pensionEE: 27_000,
        pensionER: 27_000,
        maternityEE: 1_350,
        maternityER: 1_350,
        cbhi: 1_613,
        net: 321_037,
        warning: "No RSSB number",
      },
    ],
  },
  {
    label: "Admin",
    collapseAfter: 1,
    rows: [
      {
        id: "p3",
        name: "Eric Mugabo",
        gross: 800_000,
        paye: 204_000,
        pensionEE: 48_000,
        pensionER: 48_000,
        maternityEE: 2_400,
        maternityER: 2_400,
        cbhi: 2_728,
        net: 542_872,
      },
      {
        id: "p4",
        name: "Aline Uwase",
        gross: 450_000,
        paye: 99_000,
        pensionEE: 27_000,
        pensionER: 27_000,
        maternityEE: 1_350,
        maternityER: 1_350,
        cbhi: 1_613,
        net: 321_037,
      },
      {
        id: "p5",
        name: "Jean Habimana",
        gross: 450_000,
        paye: 99_000,
        pensionEE: 27_000,
        pensionER: 27_000,
        maternityEE: 1_350,
        maternityER: 1_350,
        cbhi: 1_613,
        net: 321_037,
      },
    ],
  },
];
const all = payroll.flatMap((g) => g.rows);
const sum = (
  k:
    "paye" | "pensionEE" | "pensionER" | "maternityEE" | "maternityER" | "cbhi",
) => all.reduce((s, r) => s + r[k], 0);

const importCols = [
  { key: "name", label: "Full name" },
  { key: "phone", label: "Phone" },
  { key: "unit", label: "Unit" },
  { key: "rent", label: "Rent (RWF)", numeric: true },
];
const importRowsSeed: ImportRow[] = [
  {
    id: "r3",
    rowNumber: 3,
    values: {
      name: "Eric Mugabo",
      phone: "+250 783 900 412",
      unit: "C-12",
      rent: "520,000",
    },
  },
  {
    id: "r14",
    rowNumber: 14,
    values: {
      name: "Diane Kamanzi",
      phone: "+250 788 214 560",
      unit: "B-9",
      rent: "650,000",
    },
    issues: {
      unit: { kind: "error", message: "Unit not found", suggestion: "B-09" },
    },
    status: { kind: "error", message: "Unit not found" },
  },
  {
    id: "r37",
    rowNumber: 37,
    values: {
      name: "Patrick Nshuti",
      phone: "0788 33 41",
      unit: "A-03",
      rent: "480,000",
    },
    issues: { phone: { kind: "warning", message: "Phone looks short" } },
    status: { kind: "warning", message: "Phone looks short" },
  },
  {
    id: "r141",
    rowNumber: 141,
    values: {
      name: "Aline Uwase",
      phone: "+250 789 001 774",
      unit: "2F-04",
      rent: "1.150.000 Frw",
    },
    issues: { rent: { kind: "error", message: "Rent is text" } },
    status: { kind: "error", message: "Rent is text: '1.150.000 Frw'" },
  },
];
const pecFields = [
  { value: "name", label: "Full name", required: true },
  { value: "phone", label: "Phone", required: true },
  { value: "nid", label: "National ID", required: true },
  { value: "unit", label: "Unit", required: true },
  { value: "rent", label: "Monthly rent" },
];

const q = "kigali stage";
const searchGroups: SearchGroup[] = [
  {
    label: "Top result",
    hits: [
      {
        id: "s1",
        kind: "supplier",
        title: "Kigali Stage Co Ltd",
        tag: "supplier",
        meta: "TIN 109 887 214 · 6 bills",
      },
    ],
  },
  {
    label: "Requests",
    hits: [
      {
        id: "s2",
        kind: "request",
        title: "Countdown stage build – Kigali Jazz Night",
        refCode: "REQ-2026-0066",
        amount: 1_850_000,
        status: { label: "Paid", tone: "success" },
      },
      {
        id: "s3",
        kind: "request",
        title: "Stage lighting hire",
        refCode: "REQ-2026-0041",
        amount: 640_000,
        status: { label: "Closed", tone: "neutral" },
      },
    ],
  },
  {
    label: "Actions",
    hits: [
      {
        id: "s4",
        kind: "action",
        title: "Record a payment to Kigali Stage Co",
        icon: <ZapIcon />,
        shortcut: ["Ctrl", "⇧", "Y"],
      },
      {
        id: "s5",
        kind: "action",
        title: "New requisition for Kigali Stage Co",
        icon: <PlusIcon />,
      },
    ],
  },
];

/* ----------------------------------------------------------- showcase */

export function Q0RecordsShowcase() {
  const [kpi, setKpi] = useState<string>();
  const [fq, setFq] = useState("");
  const [filters, setFilters] = useState<AuditFilters>({
    person: [],
    module: [],
    action: [],
    risk: ["high", "medium"],
  });
  const [views, setViews] = useState<SavedView[]>([
    { id: "v1", label: "High risk this week", builtIn: true },
    { id: "v2", label: "Money moves", builtIn: true },
    { id: "v3", label: "Diane's approvals" },
  ]);
  const [view, setView] = useState<string>();
  const [activeEv, setActiveEv] = useState("e1");
  const [editBands, setEditBands] = useState(bands);
  const [from, setFrom] = useState<Date>();
  const [rows, setRows] = useState(importRowsSeed);
  const [tile, setTile] = useState<ImportFilter>();
  const [mapping, setMapping] = useState<ColumnMapping[]>([
    {
      source: "Tenant name",
      samples: ["Diane Kamanzi", "Eric Mugabo"],
      field: "name",
      confidence: 0.98,
    },
    {
      source: "Tel",
      samples: ["+250 788 214 560", "0788 33 41"],
      field: "phone",
      confidence: 0.91,
    },
    { source: "ID number", samples: ["1 1990 8 0012345 6 01"] },
    {
      source: "House",
      samples: ["B-09", "A-03"],
      field: "unit",
      confidence: 0.72,
    },
  ]);
  const [scope, setScope] = useState("all");
  const [activeHit, setActiveHit] = useState("s1");
  const [cell, setCell] = useState("B-9");

  const edit = (id: string, key: string, value: string) =>
    setRows((rs) =>
      rs.map((r) => {
        if (r.id !== id) return r;
        const issues = { ...r.issues };
        if (issues[key]) issues[key] = { kind: "fixed", message: "Fixed" };
        const left = Object.values(issues).find((i) => i.kind !== "fixed");
        return {
          ...r,
          values: { ...r.values, [key]: value },
          issues,
          status: left ? r.status : { kind: "fixed", message: "Fixed" },
        };
      }),
    );
  const counts = {
    errors: rows.filter((r) => r.status?.kind === "error").length,
    warnings: rows.filter((r) => r.status?.kind === "warning").length,
    ready: rows.filter((r) => !r.status || r.status.kind === "fixed").length,
    duplicates: 0,
  };
  const shownRows = rows.filter((r) =>
    !tile
      ? true
      : tile === "errors"
        ? r.status?.kind === "error"
        : tile === "warnings"
          ? r.status?.kind === "warning"
          : tile === "ready"
            ? !r.status || r.status.kind === "fixed"
            : false,
  );

  return (
    <div className="flex flex-col gap-12">
      <Section
        id="q0-atoms"
        title="Q0 atoms: status, risk, module, issue, highlight"
      >
        <Label>StatusDot</Label>
        <Row>
          <StatusDot tone="success" label="Active" />
          <StatusDot tone="warning" label="Expiring" />
          <StatusDot tone="danger" label="Signed out" />
          <StatusDot tone="neutral" label="Idle" />
          <StatusDot tone="live" label="Live now" />
          <StatusDot tone="success" srLabel="Online" />
        </Row>
        <Label>RiskBadge</Label>
        <Row>
          <RiskBadge level="high" /> <RiskBadge level="medium" />{" "}
          <RiskBadge level="low" /> <RiskBadge level="high" long />
        </Row>
        <Label>ModuleBadge</Label>
        <Row>
          {(
            [
              "finance",
              "real-estate",
              "events",
              "ecommerce",
              "admin",
              "tax",
              "operations",
              "settings",
              "security",
              "people",
            ] as const
          ).map((m) => (
            <ModuleBadge key={m} module={m} />
          ))}
        </Row>
        <Label>IssueChip</Label>
        <Row>
          <IssueChip kind="error">Unit not found</IssueChip>
          <IssueChip kind="warning">Phone looks short</IssueChip>
          <IssueChip kind="fixed" />
          <IssueChip kind="error" />
        </Row>
        <Label>Highlight (safe: tags render as text)</Label>
        <Row>
          <Highlight text="Kigali Stage Co Ltd" query="kigali stage" />
          <Highlight text="<b>Eric Mugabo</b>" query="mugabo" />
          <Highlight text="No match here" query="xyz" />
        </Row>
        <Label>KpiCard tone / selected / onSelect (click to toggle)</Label>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
          {(["success", "warning", "danger", "info", "neutral"] as const).map(
            (t) => (
              <KpiCard
                key={t}
                label={t}
                value={t === "danger" ? 2 : 12}
                tone={t}
                selected={kpi === t}
                onSelect={() => setKpi(kpi === t ? undefined : t)}
              />
            ),
          )}
        </div>
      </Section>

      <Section id="q0-records" title="Records: audit log parts (S56)">
        <Label>IntegritySeal</Label>
        <div className="grid gap-3 md:grid-cols-3">
          <IntegritySeal hash="a91f3c0e88d27c2e" state="verified" />
          <IntegritySeal hash="a91f3c0e88d27c2e" state="checking" />
          <IntegritySeal hash="a91f3c0e88d27c2e" state="broken" entry={1042} />
        </div>
        <Label>MetaList + DiffRow (unchanged row stays neutral)</Label>
        <div className="grid gap-4 md:grid-cols-2">
          <MetaList
            items={[
              { label: "Who", value: "Diane Kamanzi · Finance manager" },
              {
                label: "Where",
                value: (
                  <span className="font-mono tabular-nums">
                    197.243.xx.xx · Kigali · Chrome
                  </span>
                ),
              },
              { label: "When", value: "21 Dec 2026, 11:24" },
            ]}
          />
          <div className="divide-y divide-divider rounded-[12px] border border-line px-3">
            <DiffRow
              field="Expenses › Department manager"
              before="View"
              after="Own department"
            />
            <DiffRow field="Approval limit" after="2,000,000 RWF" unchanged />
            <DiffRow field="Note" after="Added" />
          </div>
        </div>
        <Label>AuditFilterBar + SavedViewsMenu</Label>
        <div className="flex flex-col gap-3">
          <div className="flex justify-end">
            <SavedViewsMenu
              views={views}
              activeId={view}
              onSelect={setView}
              onSave={(name) =>
                setViews((v) => [...v, { id: `v${v.length + 1}`, label: name }])
              }
              onDelete={(id) => setViews((v) => v.filter((x) => x.id !== id))}
            />
          </div>
          <AuditFilterBar
            query={fq}
            onQueryChange={setFq}
            options={filterOptions}
            value={filters}
            onChange={(k, v) => setFilters((f) => ({ ...f, [k]: v }))}
            onClear={() => {
              setFq("");
              setFilters({ person: [], module: [], action: [], risk: [] });
            }}
          />
        </div>
        <Label>
          DataTable groupBy day + sticky group header · AuditEventDetail
        </Label>
        <div className="grid gap-4 lg:grid-cols-[1fr_22rem]">
          <DataTable
            data={events}
            columns={evColumns}
            getRowId={(r) => r.id}
            groupBy={(r) => dayGroupLabel(r.at, NOW)}
            stickyGroupHeader
            activeRowId={activeEv}
            onRowClick={(r) => setActiveEv(r.id)}
            caption="Audit events"
            className="max-h-96 [&>div]:max-h-96 [&>div]:overflow-y-auto"
            mobileCard={(r) => (
              <div className="flex items-start gap-3">
                <span className="text-xs text-ink-4 tabular-nums">
                  {new Date(r.at).toLocaleTimeString("en-GB", {
                    hour: "2-digit",
                    minute: "2-digit",
                    timeZone: "Africa/Kigali",
                  })}
                </span>
                <span className="flex-1 text-sm">
                  {r.person} {r.action}{" "}
                  <span className="text-ink-4">{r.record}</span>
                </span>
                <RiskBadge level={r.risk} />
              </div>
            )}
          />
          <div className="rounded-card border border-line bg-surface p-4 shadow-xs">
            <AuditEventDetail
              event={{
                id: activeEv,
                risk: events.find((e) => e.id === activeEv)!.risk,
                title: `${events.find((e) => e.id === activeEv)!.action} · ${events.find((e) => e.id === activeEv)!.record}`,
                at: events.find((e) => e.id === activeEv)!.at,
                actor: {
                  name: events.find((e) => e.id === activeEv)!.person,
                  role: "Finance manager",
                  system:
                    events.find((e) => e.id === activeEv)!.person === "system",
                },
                meta: [
                  {
                    label: "IP",
                    value: (
                      <span className="font-mono tabular-nums">
                        197.243.xx.xx
                      </span>
                    ),
                  },
                  { label: "Place", value: "Kigali, RW · Chrome on Windows" },
                  { label: "Session", value: "Started 08:02 · 2-step ✓" },
                ],
                changes: [
                  {
                    field: "Expenses › Department manager",
                    before: "View",
                    after: "Own department",
                  },
                  {
                    field: "Approval limit",
                    after: "2,000,000 RWF",
                    unchanged: true,
                  },
                ],
                reason:
                  "Managers need to see their own department's expenses for budget follow-up.",
                affects: people,
                seal: { hash: "a91f3c0e88d27c2e", state: "verified" },
              }}
              onClose={() => toast("Closed")}
              onOpenRecord={() => toast("Open record")}
              openLabel="Open role"
              onCopyLink={() => toast.success("Link copied")}
            />
          </div>
        </div>
        <Label>Empty and loading</Label>
        <div className="grid gap-4 md:grid-cols-2">
          <DataTable
            data={[]}
            columns={evColumns}
            getRowId={(r) => r.id}
            empty="No events match these filters"
          />
          <DataTable
            data={[]}
            columns={evColumns}
            getRowId={(r) => r.id}
            loading
            skeletonRows={3}
          />
        </div>
      </Section>

      <Section id="q0-tax" title="Tax: PAYE & RSSB return parts (S61)">
        <Label>StackedMoneyCell · SummaryLine</Label>
        <Row>
          <StackedMoneyCell employee={72_000} employer={72_000} />
          <StackedMoneyCell employee={3_600} employer={3_600} showTags />
        </Row>
        <div className="max-w-md">
          <SummaryLine label="PAYE to RRA" amount={324_000} />
          <SummaryLine
            label="Late penalty"
            sub="Due 15 Dec deadline"
            amount={100_000}
            estimate
            hint="RRA assesses the penalty after filing; it isn't paid with this return."
          />
        </div>
        <Label>
          PayrollTaxTable (Admin group collapsed) + TaxDueSummary (penalty not
          in total)
        </Label>
        <div className="grid items-start gap-4 xl:grid-cols-[1fr_22rem]">
          <PayrollTaxTable groups={payroll} onRowClick={(r) => toast(r.name)} />
          <TaxDueSummary
            lines={[
              { id: "paye", label: "PAYE to RRA", amount: sum("paye") },
              {
                id: "pen",
                label: "RSSB pension (employee + employer)",
                sub: `EE ${sum("pensionEE").toLocaleString("en-GB")} + ER ${sum("pensionER").toLocaleString("en-GB")}`,
                amount: sum("pensionEE") + sum("pensionER"),
              },
              {
                id: "mat",
                label: "Maternity (employee + employer)",
                amount: sum("maternityEE") + sum("maternityER"),
              },
              { id: "cbhi", label: "CBHI (0.5%)", amount: sum("cbhi") },
              {
                id: "late",
                label: "Late penalty",
                sub: "Due 15 Dec deadline",
                amount: 100_000,
                estimate: true,
              },
            ]}
            notice={
              <Callout tone="success">
                Payroll expense posted for Nov: 3,350,000 RWF
              </Callout>
            }
            footer={
              <span className="flex items-center gap-1.5">
                <FileTextIcon className="size-3.5" /> Oct 2026 · filed 14 Nov ·{" "}
                <span className="font-mono">RRA-PAYE-2026-10-00412</span>
              </span>
            }
          />
        </div>
        <Label>TaxBandsEditor (editable, with live check) · read-only</Label>
        <div className="grid gap-4 lg:grid-cols-2">
          <TaxBandsEditor
            bands={editBands}
            onChange={setEditBands}
            effectiveFrom={from}
            onEffectiveFromChange={setFrom}
          />
          <TaxBandsEditor bands={bands} readOnly />
        </div>
        <Label>RateVersionTable</Label>
        <RateVersionTable
          onView={(id) => toast(id)}
          versions={[
            {
              id: "v3",
              effectiveFrom: "2027-01-01",
              summary: "Pension 6% / 6% · maternity 0.3% / 0.3%",
              changedBy: "Eric Mugabo",
              status: "scheduled",
            },
            {
              id: "v2",
              effectiveFrom: "2025-01-01",
              effectiveTo: "2026-12-31",
              summary: "0% to 60,000 · 10% · 20% · 30% above 200,000",
              changedBy: "Diane Kamanzi",
              status: "current",
            },
            {
              id: "v1",
              effectiveFrom: "2023-01-01",
              effectiveTo: "2024-12-31",
              summary: "Pension 3% / 3%",
              status: "past",
            },
          ]}
        />
      </Section>

      <Section
        id="q0-import"
        title="Import: check rows and match columns (S60)"
      >
        <Label>
          ImportSummaryTiles (click filters) · ImportCheckTable (errors first,
          edit a cell)
        </Label>
        <ImportSummaryTiles
          counts={counts}
          selected={tile}
          onSelect={setTile}
        />
        <ImportCheckTable
          columns={importCols}
          rows={shownRows.map((r) =>
            r.id === "r14" && r.status?.kind === "error"
              ? {
                  ...r,
                  fixAll: {
                    count: 3,
                    onApply: () => toast("Fix 3 rows: B-9 → B-09?"),
                  },
                }
              : r,
          )}
          onEdit={edit}
          footer={`Showing ${shownRows.length} of ${rows.length} rows`}
        />
        <Label>ValidatedCell alone</Label>
        <div className="flex max-w-sm flex-col gap-2">
          <ValidatedCell
            value={cell}
            label="Unit, row 14"
            issue={
              cell === "B-09"
                ? undefined
                : {
                    kind: "error",
                    message: "Unit not found",
                    suggestion: "B-09",
                  }
            }
            onCommit={setCell}
          />
          <ValidatedCell value="650,000" label="Rent, row 14" numeric />
        </div>
        <Label>ColumnMapper (National ID still needed)</Label>
        <ColumnMapper
          mappings={mapping}
          fields={pecFields}
          onChange={(source, field) =>
            setMapping((m) =>
              m.map((x) =>
                x.source === source
                  ? { ...x, field, confidence: undefined }
                  : x,
              ),
            )
          }
        />
      </Section>

      <Section id="q0-search" title="Search: palette parts (S65)">
        <Label>ScopeTabs (People 0 is disabled; ←/→)</Label>
        <ScopeTabs
          value={scope}
          onChange={setScope}
          scopes={[
            { value: "all", label: "All", count: 5 },
            { value: "money", label: "Money", count: 2 },
            { value: "records", label: "Records", count: 1 },
            { value: "people", label: "People", count: 0 },
            { value: "actions", label: "Actions", count: 2 },
          ]}
        />
        <Label>SearchResults + SearchPreview + KeyHintBar</Label>
        <div className="overflow-hidden rounded-card border border-line bg-surface shadow-xs">
          <div className="grid md:grid-cols-[3fr_2fr]">
            <SearchResults
              groups={searchGroups}
              query={q}
              activeId={activeHit}
              onActiveChange={setActiveHit}
              onSelect={(h) => toast(`Open ${h.title}`)}
              totalCount={14}
              onShowAll={() => toast("Show all")}
              className="max-h-[26rem]"
            />
            <div className="border-l border-line max-md:hidden">
              <SearchPreview
                data={{
                  kind: "supplier",
                  name: "Kigali Stage Co Ltd",
                  subtitle: "Supplier · Events & Ticketing",
                  tin: "109 887 214",
                  tinVerified: true,
                  paysTo: "MTN MoMo 078x xxx 431",
                  openBills: { count: 1, amount: 1_180_000 },
                  lastPaid: "21 Dec",
                }}
                actions={[
                  {
                    label: "Open",
                    primary: true,
                    onClick: () => toast("Open"),
                  },
                  { label: "New bill", onClick: () => toast("New bill") },
                ]}
              />
            </div>
          </div>
          <KeyHintBar
            hints={[
              { keys: ["↑", "↓"], label: "Move" },
              { keys: ["↵"], label: "Open" },
              { keys: ["Tab"], label: "Actions" },
              { keys: ["Ctrl", "K"], label: "Close" },
            ]}
            note="Only shows what you're allowed to see"
          />
        </div>
        <Label>No results</Label>
        <SearchResults
          groups={[]}
          query="xyzq"
          onActiveChange={() => {}}
          onSelect={() => {}}
        />
        <Label>SearchResultRow states · one SearchPreview per kind</Label>
        <div className="rounded-card border border-line bg-surface">
          <SearchResultRow hit={searchGroups[1]!.hits[0]!} query={q} />
          <SearchResultRow hit={searchGroups[1]!.hits[0]!} query={q} active />
          <SearchResultRow hit={searchGroups[2]!.hits[0]!} query={q} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 [&>*]:rounded-card [&>*]:border [&>*]:border-line [&>*]:bg-surface">
          <SearchPreview
            data={{
              kind: "person",
              name: "Diane Kamanzi",
              role: "Finance manager",
              department: "Finance",
              email: "diane@pec.rw",
              phone: "+250 788 000 111",
            }}
            actions={[
              { label: "Open profile", primary: true, onClick: () => {} },
            ]}
          />
          <SearchPreview
            data={{
              kind: "request",
              title: "Countdown stage build",
              refCode: "REQ-2026-0066",
              amount: 1_850_000,
              status: { label: "Paid", tone: "success" },
              party: "Kigali Stage Co Ltd",
              owner: "Patrick Nshuti",
            }}
          />
          <SearchPreview
            data={{
              kind: "bill",
              title: "Stage build",
              refCode: "BILL-2026-0091",
              amount: 1_180_000,
              status: { label: "Receipts due 28 Dec", tone: "warning" },
              party: "Kigali Stage Co Ltd",
              due: "28 Dec",
            }}
          />
          <SearchPreview
            data={{
              kind: "document",
              name: "Quote_A – Kigali Stage Co.pdf",
              size: "214 KB",
              attachedTo: "REQ-2026-0066",
            }}
          />
          <SearchPreview
            data={{
              kind: "event",
              name: "Kigali Jazz Night",
              refCode: "EVT-2026-0018",
              date: "27 Dec",
              ticketsSold: 1284,
              status: { label: "Upcoming", tone: "info" },
            }}
          />
          <SearchPreview
            data={{
              kind: "action",
              title: "Record a payment",
              description: "To Kigali Stage Co · Ctrl ⇧ Y",
            }}
          />
        </div>
      </Section>
    </div>
  );
}
