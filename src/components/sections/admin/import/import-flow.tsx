"use client";

import {
  DownloadIcon,
  EllipsisVerticalIcon,
  FileSpreadsheetIcon,
  InfoIcon,
  UndoIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { StickyFooterBar } from "@/components/blocks/bars";
import { PageHeader } from "@/components/blocks/entity-header";
import {
  ColumnMapper,
  ImportCheckTable,
  ImportSummaryTiles,
  type CellIssue,
  type ColumnMapping,
  type ImportFilter,
  type ImportRow,
} from "@/components/blocks/import";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { ProcessingState, SuccessReceipt } from "@/components/blocks/states";
import { Tracker } from "@/components/blocks/timeline";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Banner, Callout } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { ProgressBar } from "@/components/ui/progress-bar";
import { SearchInput } from "@/components/ui/search-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { UploadDropzone } from "@/components/ui/upload-dropzone";
import { importsApi, useQuery } from "@/data/api";
import { IS_API } from "@/data/api/source";
import type { ImportJob, ImportType } from "@/domain/index";
import {
  autoMatch,
  checkRows,
  errorRows,
  fixAll,
  IMPORT_TYPES,
  importable,
  importCounts,
  type CheckedRow,
} from "@/domain/import-rules";
import { useOnline } from "@/hooks/use-online";
import { downloadCsv, parseCsv } from "@/lib/csv";
import { errorText } from "@/lib/feedback";
import { formatDate, formatFileSize } from "@/lib/format";
import { parseAsString, useQueryState } from "@/lib/url-state";
import { cn } from "@/lib/utils";
import { IMPORT_DEST, SAMPLE_FILE, templateHref } from "./import-parts";

const STEPS = ["upload", "match", "check", "run"] as const;
type StepId = (typeof STEPS)[number];
const STEP_LABEL: Record<StepId, string> = {
  upload: "Upload",
  match: "Match columns",
  check: "Check rows",
  run: "Import",
};
const MAX_ROWS = 5000;
// The server takes the whole file as one job; demo mode sends it in chunks to show progress.
const CHUNK = IS_API ? MAX_ROWS : 50;

type FileInfo = { name: string; size: number; at: string; grid: string[][] };
type Filter = "all" | "errors" | "warnings" | "ready" | "duplicates";
const csvText = (grid: string[][]) =>
  grid
    .map((r) =>
      r
        .map((c) => (/[",\r\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c))
        .join(","),
    )
    .join("\r\n");
const memoKey = (t: ImportType, headers: string[]) =>
  `pec:import-map:${t}:${headers.join("|")}`;

async function readFile(file: File | Blob, name: string): Promise<string[][]> {
  if (/\.xlsx$/i.test(name)) {
    const { readXlsx } = await import("@/lib/excel");
    return readXlsx(file);
  }
  if (/\.xls$/i.test(name))
    throw new Error(
      "Old .xls files aren't supported. In Excel: File › Save as › .xlsx.",
    );
  return parseCsv((await file.text()).replace(/^\uFEFF/, ""));
}

/** S60 `/settings/import/[type]?step=`: Upload → Match columns → Check rows → Import. Everything before Import stays in the browser. */
export function ImportFlow({ type }: { type: ImportType }) {
  const def = IMPORT_TYPES[type];
  const router = useRouter();
  const params = useSearchParams();
  const online = useOnline();
  const [stepParam, setStep] = useQueryState("step", {
    ...parseAsString,
    default: "upload",
    history: "push",
  });
  const [file, setFile] = useState<FileInfo>();
  const [headerRow, setHeaderRow] = useState(1);
  const [mapping, setMapping] = useState<
    Record<string, { field?: string; confidence?: number }>
  >({});
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [edited, setEdited] = useState<Set<string>>(new Set());
  const [reading, setReading] = useState<string>();
  const [readError, setReadError] = useState<string>();
  const [cancel, setCancel] = useState(false);
  const [confirmRun, setConfirmRun] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [job, setJob] = useState<ImportJob>();
  const [runError, setRunError] = useState<string>();
  const [undoAsk, setUndoAsk] = useState(false);
  const [undoing, setUndoing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);

  // Without a file only Upload makes sense (reload, deep link).
  const step: StepId =
    !file && !job
      ? "upload"
      : (STEPS as readonly string[]).includes(stepParam)
        ? (stepParam as StepId)
        : "upload";
  const headers = useMemo(
    () =>
      file
        ? (file.grid[headerRow - 1] ?? []).map(
            (h, i) => h.trim() || `Column ${i + 1}`,
          )
        : [],
    [file, headerRow],
  );
  const body = useMemo(
    () =>
      file
        ? file.grid
            .slice(headerRow)
            .filter((r) => r.some((c) => String(c ?? "").trim()))
        : [],
    [file, headerRow],
  );
  const context = useQuery(() => importsApi.getImportContext(type), [type]);
  const ctx = context.data;
  const checked = useMemo(
    () =>
      ctx && (step === "check" || step === "run") ? checkRows(type, rows, ctx) : [],
    [step, type, rows, ctx],
  );
  const counts = importCounts(checked);
  const toImport = counts.ready + counts.warnings;

  const load = async (blob: File | Blob, name: string) => {
    setReadError(undefined);
    setReading(name);
    try {
      const grid = (await readFile(blob, name)).map((r) =>
        r.map((c) => String(c ?? "")),
      );
      const data = grid.slice(1).filter((r) => r.some((c) => c.trim()));
      if (!grid.length) throw new Error("This file is empty.");
      if (!data.length) throw new Error("This sheet has headers but no rows.");
      if (data.length > MAX_ROWS)
        throw new Error(
          `Split files over ${MAX_ROWS.toLocaleString("en-GB")} rows.`,
        );
      const hs = grid[0]!.map((h, i) => h.trim() || `Column ${i + 1}`);
      const remembered =
        typeof localStorage !== "undefined"
          ? localStorage.getItem(memoKey(type, hs))
          : null;
      if (remembered) {
        setMapping(JSON.parse(remembered));
        toast.info("Column matches kept from your last upload");
      } else setMapping(autoMatch(hs, def.fields));
      setFile({ name, size: blob.size, at: new Date().toISOString(), grid });
      setHeaderRow(1);
      setEdited(new Set());
      setJob(undefined);
      void setStep("match");
    } catch (e) {
      setReadError(
        e instanceof Error && e.message.length < 120
          ? e.message
          : "We couldn't read this file. Save it as .xlsx or .csv and try again.",
      );
    } finally {
      setReading(undefined);
    }
  };

  // ?sample=1 loads the demo tenants file.
  const sampleLoaded = useRef(false);
  useEffect(() => {
    if (
      type !== "tenants" ||
      params.get("sample") !== "1" ||
      sampleLoaded.current
    )
      return;
    sampleLoaded.current = true;
    void fetch(SAMPLE_FILE)
      .then((r) => r.blob())
      .then((b) => load(b, "tenants_kacyiru_2026.csv"));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per visit
  }, [type, params]);

  useEffect(() => heading.current?.focus(), [step]);

  const mappings: ColumnMapping[] = headers.map((h, i) => ({
    source: h,
    samples: body
      .map((r) => r[i] ?? "")
      .filter((v) => v.trim())
      .slice(0, 3),
    field: mapping[h]?.field,
    confidence: mapping[h]?.confidence,
  }));
  const missing = def.fields.filter(
    (f) => f.required && !Object.values(mapping).some((m) => m.field === f.key),
  );

  const toCheck = () => {
    localStorage.setItem(memoKey(type, headers), JSON.stringify(mapping));
    const idx = Object.fromEntries(headers.map((h, i) => [h, i]));
    setRows(
      body.map((r) =>
        Object.fromEntries(
          Object.entries(mapping)
            .filter(([, m]) => m.field)
            .map(([h, m]) => [m.field!, r[idx[h]!] ?? ""]),
        ),
      ),
    );
    setEdited(new Set());
    void setStep("check");
  };

  const run = async () => {
    setConfirmRun(false);
    setRunError(undefined);
    void setStep("run");
    const ok = importable(checked).map((c) => rows[c.row - 1]!);
    setProgress({ done: 0, total: ok.length });
    let current: ImportJob | undefined;
    try {
      for (let i = 0; i < ok.length || (i === 0 && !current); i += CHUNK) {
        current = await importsApi.runImport({
          type,
          fileName: file!.name,
          rows: ok.slice(i, i + CHUNK),
          fileRows: rows.length,
          mapping: Object.fromEntries(
            Object.entries(mapping)
              .filter(([, m]) => m.field)
              .map(([h, m]) => [h, m.field!]),
          ),
          jobId: current?.id,
        });
        setProgress({ done: Math.min(i + CHUNK, ok.length), total: ok.length });
        if (ok.length === 0) break;
      }
      setJob(current);
      const skipped = rows.length - ok.length;
      toast.success(
        `${ok.length.toLocaleString("en-GB")} ${ok.length === 1 ? def.one : def.many} imported${skipped ? ` · ${skipped} skipped` : ""}`,
        {
          duration: 10_000,
          action: { label: "Undo", onClick: () => setUndoAsk(true) },
        },
      );
    } catch (e) {
      if (current) setJob({ ...current, status: "partial" });
      setRunError(errorText(e));
    }
  };

  const undo = async () => {
    if (!job) return;
    setUndoing(true);
    try {
      const r = await importsApi.undoImport(job.id);
      setUndoAsk(false);
      toast.success(
        `Import of ${job.results.created.toLocaleString("en-GB")} ${def.many} undone`,
      );
      if (r.kept.length)
        toast.warning(
          `${r.kept.length} ${r.kept.length === 1 ? def.one : def.many} weren't removed because they're in use`,
        );
      router.push(`/settings/import/history/${job.id}`);
    } catch (e) {
      toast.error("Couldn't undo the import.", { description: errorText(e) });
    } finally {
      setUndoing(false);
    }
  };

  const tracker = STEPS.map((s, i) => ({
    label: STEP_LABEL[s],
    state:
      (job && !runError) || i < STEPS.indexOf(step)
        ? ("done" as const)
        : s === step
          ? ("current" as const)
          : ("upcoming" as const),
  }));
  const title = `Import ${def.label.toLowerCase()}`;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={
          <span ref={heading} tabIndex={-1} className="outline-none">
            {title}
          </span>
        }
        description={
          file
            ? `${file.name} · ${formatFileSize(file.size)} · ${body.length.toLocaleString("en-GB")} rows · uploaded ${formatDate(file.at, "time")}`
            : def.description
        }
        actions={
          <>
            <Button asChild variant="outline" className="max-sm:hidden">
              <a href={templateHref(type)} download>
                <DownloadIcon aria-hidden /> Download template
              </a>
            </Button>
            {file && !job ? (
              <Button variant="ghost" onClick={() => setCancel(true)}>
                Cancel import
              </Button>
            ) : null}
          </>
        }
      />
      <div className="rounded-card border border-line bg-surface px-3 py-3 shadow-xs md:px-6">
        <Tracker steps={tracker} />
      </div>

      {step === "upload" ? (
        <section aria-label="Upload" className="flex flex-col gap-4">
          {reading ? (
            <ProcessingState title={`Reading ${reading}…`} />
          ) : (
            <UploadDropzone
              multiple={false}
              accept=".csv,.xlsx,.xls,text/csv"
              title="Drop your spreadsheet here or browse"
              hint=".xlsx or .csv, up to 10 MB, one sheet, first row = column names"
              onFiles={(fs) => fs[0] && void load(fs[0], fs[0].name)}
              onReject={() =>
                setReadError(
                  "We couldn't read this file. Save it as .xlsx or .csv and try again.",
                )
              }
            />
          )}
          {readError ? (
            <Banner tone="danger" onDismiss={() => setReadError(undefined)}>
              {readError}
            </Banner>
          ) : null}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-ink-3">
            <a
              href={templateHref(type)}
              download
              className="inline-flex min-h-11 items-center gap-1.5 underline decoration-dotted underline-offset-2 hover:text-brand-ink"
            >
              <FileSpreadsheetIcon aria-hidden className="size-4" /> Start from
              our {def.label.toLowerCase()} template
            </a>
            {type === "tenants" ? (
              <Button
                variant="link"
                className="min-h-11 px-0"
                onClick={() =>
                  void fetch(SAMPLE_FILE)
                    .then((r) => r.blob())
                    .then((b) => load(b, "tenants_kacyiru_2026.csv"))
                }
              >
                Use the sample file (248 rows)
              </Button>
            ) : null}
          </div>
          <Callout tone="info">
            Fields PEC needs:{" "}
            {def.fields
              .filter((f) => f.required)
              .map((f) => f.label)
              .join(", ")}
            . Optional:{" "}
            {def.fields
              .filter((f) => !f.required)
              .map((f) => f.label)
              .join(", ") || "none"}
            .
          </Callout>
        </section>
      ) : null}

      {step === "match" && file ? (
        <section aria-label="Match columns" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <p className="max-w-prose text-sm text-ink-3">
              We matched what we could. Check each column, and pick
              &quot;Don&apos;t import&quot; for anything PEC doesn&apos;t need.
            </p>
            <label className="flex items-center gap-2 text-sm text-ink-3">
              Column names are in row
              <Input
                type="number"
                min={1}
                max={10}
                value={headerRow}
                onChange={(e) =>
                  setHeaderRow(
                    Math.max(1, Math.min(10, Number(e.target.value) || 1)),
                  )
                }
                className="h-11 w-16 md:h-9"
              />
            </label>
          </div>
          <ColumnMapper
            mappings={mappings}
            fields={def.fields.map((f) => ({
              value: f.key,
              label: f.label,
              required: f.required,
            }))}
            onChange={(source, field) =>
              setMapping((m) => ({ ...m, [source]: { field } }))
            }
          />
          <StickyFooterBar
            summary={
              missing.length
                ? `Map ${missing.map((f) => f.label).join(", ")} to continue`
                : `${mappings.filter((m) => m.field).length} columns will import`
            }
          >
            <Button variant="outline" onClick={() => void setStep("upload")}>
              Back
            </Button>
            <Button
              disabled={missing.length > 0}
              onClick={toCheck}
              className="max-sm:flex-1"
            >
              Check {body.length.toLocaleString("en-GB")} rows
            </Button>
          </StickyFooterBar>
        </section>
      ) : null}

      {step === "check" && file ? (
        <CheckStep
          type={type}
          rows={rows}
          checked={checked}
          edited={edited}
          online={online}
          onEdit={(row, key, v) => {
            setRows((rs) =>
              rs.map((r, i) => (i === row - 1 ? { ...r, [key]: v } : r)),
            );
            setEdited((s) => new Set(s).add(`${row}:${key}`));
          }}
          onFixAll={(key, code) => {
            const touched = checked
              .filter((c) => c.issues[key]?.code === code)
              .map((c) => `${c.row}:${key}`);
            setRows((rs) => fixAll(rs, checked, key, code));
            setEdited((s) => new Set([...s, ...touched]));
          }}
          onBack={() => void setStep("match")}
          onImport={() =>
            counts.warnings > 0 ? setConfirmRun(true) : void run()
          }
        />
      ) : null}

      {step === "run" ? (
        <section
          aria-label="Import"
          className="rounded-card border border-line bg-surface px-4 shadow-xs md:px-8"
        >
          {runError ? (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <p className="font-semibold text-danger">
                {job
                  ? `Imported ${job.results.created} of ${progress?.total}. The rest didn't go through.`
                  : "Couldn't import. Nothing was saved."}
              </p>
              <p className="text-sm text-ink-4">{runError}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={() => void setStep("check")}>
                  Back to the rows
                </Button>
                {job ? (
                  <Button variant="outline" onClick={() => setUndoAsk(true)}>
                    Undo the {job.results.created}
                  </Button>
                ) : null}
              </div>
            </div>
          ) : !job ? (
            <ProcessingState
              title={`Importing ${progress?.done ?? 0} of ${progress?.total ?? toImport}…`}
              description="Keep this page open."
              progress={
                <ProgressBar
                  value={
                    progress?.total ? (progress.done / progress.total) * 100 : 0
                  }
                />
              }
            />
          ) : (
            <SuccessReceipt
              title={`${job.results.created.toLocaleString("en-GB")} ${job.results.created === 1 ? def.one : def.many} imported`}
              description={`From ${job.fileName}. You can undo this until ${formatDate(job.undoUntil, "datetime")}.`}
              actions={
                <>
                  <Button asChild>
                    <Link href={IMPORT_DEST[type].href}>
                      {IMPORT_DEST[type].label}
                    </Link>
                  </Button>
                  {job.results.skipped ? (
                    <Button
                      variant="outline"
                      onClick={() =>
                        downloadCsv(
                          `${file?.name.replace(/\.\w+$/, "")}-skipped.csv`,
                          csvText(errorRows(type, checked)),
                        )
                      }
                    >
                      <DownloadIcon aria-hidden /> Skipped rows
                    </Button>
                  ) : null}
                  <Button variant="ghost" onClick={() => setUndoAsk(true)}>
                    <UndoIcon aria-hidden /> Undo import
                  </Button>
                </>
              }
            >
              <dl className="mx-auto grid w-full max-w-sm gap-1 text-sm">
                {[
                  [
                    def.label,
                    job.created.filter(
                      (l) => l.type !== "lease" && l.type !== "unit",
                    ).length || job.results.created,
                  ],
                  ...(job.created.some((l) => l.type === "lease")
                    ? [
                        [
                          "Leases",
                          job.created.filter((l) => l.type === "lease").length,
                        ],
                      ]
                    : []),
                  ...(job.created.some((l) => l.type === "unit")
                    ? [
                        [
                          "Units",
                          job.created.filter((l) => l.type === "unit").length,
                        ],
                      ]
                    : []),
                  ["Skipped (errors, duplicates)", job.results.skipped],
                ].map(([k, v]) => (
                  <div
                    key={String(k)}
                    className="flex justify-between border-b border-divider py-1.5"
                  >
                    <dt className="text-ink-4">{k}</dt>
                    <dd className="font-medium tabular-nums">
                      {Number(v).toLocaleString("en-GB")}
                    </dd>
                  </div>
                ))}
              </dl>
              <Link
                href={`/settings/import/history/${job.id}`}
                className="text-sm text-ink-3 underline underline-offset-2"
              >
                See this import in history
              </Link>
            </SuccessReceipt>
          )}
        </section>
      ) : null}

      <ConfirmDialog
        open={cancel}
        onOpenChange={setCancel}
        title="Discard this import?"
        description="Your file isn't saved. Fixes you made here will be lost."
        confirmLabel="Discard"
        danger
        onConfirm={() => router.push("/settings/import")}
      />
      <ConfirmDialog
        open={confirmRun}
        onOpenChange={setConfirmRun}
        title={`${counts.warnings} rows have warnings. Import them anyway?`}
        description="Warnings were fixed automatically (for example rent written as text). Rows with errors are skipped."
        confirmLabel={`Import ${toImport.toLocaleString("en-GB")} ${def.many}`}
        onConfirm={() => void run()}
      />
      <ConfirmDialog
        open={undoAsk}
        onOpenChange={setUndoAsk}
        title={`Undo import of ${job?.results.created.toLocaleString("en-GB")} ${def.many}?`}
        description="Records created by this import are removed. Anything used since (payments, orders, matched lines) is kept."
        confirmLabel="Undo import"
        danger
        loading={undoing}
        onConfirm={() => void undo()}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ Check rows */

function CheckStep({
  type,
  rows,
  checked,
  edited,
  online,
  onEdit,
  onFixAll,
  onBack,
  onImport,
}: {
  type: ImportType;
  rows: Record<string, string>[];
  checked: CheckedRow[];
  edited: Set<string>;
  online: boolean;
  onEdit: (row: number, key: string, value: string) => void;
  onFixAll: (key: string, code: string) => void;
  onBack: () => void;
  onImport: () => void;
}) {
  const def = IMPORT_TYPES[type];
  const counts = importCounts(checked);
  const toImport = counts.ready + counts.warnings;
  const skipped = counts.errors + counts.duplicates;
  const [filter, setFilter] = useState<Filter>(
    counts.errors ? "errors" : "all",
  );
  const [q, setQ] = useState("");
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [limit, setLimit] = useState(100);
  const columns = def.fields
    .filter((f) => rows.some((r) => f.key in r))
    .map((f) => ({ key: f.key, label: f.label, numeric: f.numeric }));

  // "Fix all like this (n)": warnings with an automatic fix, grouped by column + code.
  const fixGroups = new Map<string, number>();
  for (const c of checked)
    for (const [k, i] of Object.entries(c.issues))
      if (i.fix !== undefined && i.kind === "warning")
        fixGroups.set(
          `${k}|${i.code}`,
          (fixGroups.get(`${k}|${i.code}`) ?? 0) + 1,
        );

  const status: Record<Filter, (c: CheckedRow) => boolean> = {
    all: () => true,
    errors: (c) => c.status === "error",
    warnings: (c) => c.status === "warning",
    ready: (c) => c.status === "ready",
    duplicates: (c) => c.status === "duplicate",
  };
  const needle = q.trim().toLowerCase();
  const visible = checked.filter(
    (c) =>
      status[filter](c) &&
      (!needle ||
        String(c.row) === needle ||
        Object.values(c.raw).some((v) => v.toLowerCase().includes(needle))) &&
      (!onlyChanged ||
        columns.some((col) => edited.has(`${c.row}:${col.key}`))),
  );
  const tableRows: ImportRow[] = visible.slice(0, limit).map((c) => {
    const issues: Record<string, CellIssue> = {};
    for (const [k, i] of Object.entries(c.issues))
      issues[k] = {
        kind: i.kind,
        message: i.message,
        suggestion: i.suggestion,
      };
    for (const col of columns)
      if (!issues[col.key] && edited.has(`${c.row}:${col.key}`))
        issues[col.key] = { kind: "fixed", message: "Changed here" };
    const fix = Object.entries(c.issues).find(
      ([k, i]) =>
        i.fix !== undefined && (fixGroups.get(`${k}|${i.code}`) ?? 0) > 1,
    );
    return {
      id: String(c.row),
      rowNumber: c.row,
      values: c.raw,
      issues,
      status:
        c.status === "ready"
          ? undefined
          : {
              kind: c.status === "error" ? "error" : "warning",
              message: c.message ?? "",
            },
      fixAll: fix
        ? {
            count: fixGroups.get(`${fix[0]}|${fix[1].code}`)!,
            onApply: () => onFixAll(fix[0], fix[1].code),
          }
        : undefined,
    };
  });
  const showing =
    filter === "all" && counts.ready === checked.length
      ? `All ${checked.length.toLocaleString("en-GB")} rows are ready`
      : `Showing ${Math.min(visible.length, limit).toLocaleString("en-GB")}${visible.length > limit ? ` of ${visible.length.toLocaleString("en-GB")}` : ""} ${filter === "all" ? "rows" : filter}`;
  const count = (n: number, tone?: string) => (
    <span
      className={cn(
        "ml-1.5 rounded-full px-1.5 text-[11px] tabular-nums",
        tone ?? "bg-sunken text-ink-4",
      )}
    >
      {n.toLocaleString("en-GB")}
    </span>
  );
  const importLabel = `Import ${toImport.toLocaleString("en-GB")} ${toImport === 1 ? def.one : def.many}`;
  const importButton = (
    <Button
      disabled={toImport === 0 || !online}
      onClick={onImport}
      className="max-sm:w-full"
    >
      {importLabel}
    </Button>
  );

  return (
    <section aria-label="Check rows" className="flex flex-col gap-4">
      {!online ? (
        <Banner tone="warning">
          You&apos;re offline. Import when you&apos;re back; your fixes are
          kept.
        </Banner>
      ) : null}
      <ImportSummaryTiles
        counts={counts}
        selected={filter === "all" ? undefined : (filter as ImportFilter)}
        onSelect={(f) => setFilter(f ?? "all")}
        duplicateHint={def.duplicateHint}
        className="max-sm:flex max-sm:snap-x max-sm:overflow-x-auto max-sm:pb-1 max-sm:[&>*]:min-w-40 max-sm:[&>*]:snap-start"
      />
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl
          aria-label="Show rows"
          value={filter}
          onChange={(v) => setFilter(v)}
          className="max-md:w-full max-md:overflow-x-auto"
          segments={[
            { value: "all", label: <>All{count(checked.length)}</> },
            {
              value: "errors",
              label: (
                <>
                  Errors
                  {count(
                    counts.errors,
                    counts.errors ? "bg-danger text-white" : undefined,
                  )}
                </>
              ),
            },
            {
              value: "warnings",
              label: (
                <>
                  Warnings
                  {count(
                    counts.warnings,
                    counts.warnings
                      ? "bg-warning-tint text-warning"
                      : undefined,
                  )}
                </>
              ),
            },
            {
              value: "ready",
              label: (
                <>Ready{count(counts.ready, "bg-success-tint text-success")}</>
              ),
            },
          ]}
        />
        <SearchInput
          aria-label="Find a row"
          placeholder="Find a row"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="h-11 w-full sm:w-64 md:h-9"
        />
        {edited.size ? (
          <label className="flex min-h-11 items-center gap-2 text-sm text-ink-3 md:ml-auto">
            <Switch checked={onlyChanged} onCheckedChange={setOnlyChanged} />
            Show only changed rows
          </label>
        ) : null}
      </div>
      <ImportCheckTable
        caption={`Rows from your file, ${showing}`}
        columns={columns}
        rows={tableRows}
        onEdit={(id, key, v) => onEdit(Number(id), key, v)}
        empty="No rows match."
        footer={
          <div
            className="flex flex-wrap items-center justify-between gap-2"
            aria-live="polite"
          >
            <span>{showing}</span>
            {visible.length > limit ? (
              <Button
                variant="link"
                size="sm"
                className="min-h-11 px-0"
                onClick={() => setLimit((l) => l + 200)}
              >
                Show more
              </Button>
            ) : null}
          </div>
        }
      />
      {counts.errors + counts.warnings > 0 ? (
        <Callout tone="info">
          <strong className="font-medium">How fixes work:</strong> edit a cell
          here and it&apos;s checked again. Or fix the file and upload it again;
          we&apos;ll keep your column matches. Rows with errors are skipped
          unless fixed.
        </Callout>
      ) : null}
      <StickyFooterBar
        summary={
          <span className="inline-flex items-center gap-1.5 font-medium text-ink tabular-nums">
            {toImport.toLocaleString("en-GB")} rows will import
            {skipped ? ` · ${skipped} skipped` : ""}
            {skipped ? (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    aria-label="Why rows are skipped"
                    className="grid size-11 place-items-center text-ink-4 md:size-6"
                  >
                    <InfoIcon aria-hidden className="size-4" />
                  </button>
                </TooltipTrigger>
                <TooltipContent>
                  Rows with errors or duplicates are never imported. Fix them
                  here or download them as CSV.
                </TooltipContent>
              </Tooltip>
            ) : null}
          </span>
        }
        className="max-sm:flex-col max-sm:items-stretch"
      >
        <Button variant="outline" onClick={onBack} className="max-sm:hidden">
          Back
        </Button>
        <Button
          variant="outline"
          disabled={!skipped}
          onClick={() =>
            downloadCsv(`${type}-errors.csv`, csvText(errorRows(type, checked)))
          }
          className="max-sm:hidden"
        >
          <DownloadIcon aria-hidden /> Download errors (CSV)
        </Button>
        <div className="flex w-full items-center gap-2 sm:hidden">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="size-11 shrink-0"
                aria-label="More"
              >
                <EllipsisVerticalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem className="min-h-11" onSelect={onBack}>
                Back to columns
              </DropdownMenuItem>
              <DropdownMenuItem
                className="min-h-11"
                disabled={!skipped}
                onSelect={() =>
                  downloadCsv(
                    `${type}-errors.csv`,
                    csvText(errorRows(type, checked)),
                  )
                }
              >
                Download errors (CSV)
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {importButton}
        </div>
        <span className="max-sm:hidden">
          {toImport === 0 ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <span tabIndex={0}>{importButton}</span>
              </TooltipTrigger>
              <TooltipContent>Fix at least one row to import</TooltipContent>
            </Tooltip>
          ) : (
            importButton
          )}
        </span>
      </StickyFooterBar>
      <p className="sr-only" aria-live="polite">
        {counts.ready} ready, {counts.warnings} warnings, {counts.errors} errors
        {counts.duplicates ? `, ${counts.duplicates} duplicates` : ""}.
      </p>
    </section>
  );
}
