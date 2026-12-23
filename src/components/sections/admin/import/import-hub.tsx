"use client";

import { createColumnHelper } from "@tanstack/react-table";
import {
  ChevronRightIcon,
  DownloadIcon,
  FileSpreadsheetIcon,
  SparklesIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/auth/session";
import {
  DataTable,
  type dataTableFeatures,
} from "@/components/blocks/data-table";
import { PageHeader } from "@/components/blocks/entity-header";
import { EmptyState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { RelativeTime } from "@/components/ui/date-text";
import { Callout } from "@/components/ui/feedback";
import { PersonCell } from "@/components/ui/rows";
import { importsApi } from "@/data/api";
import { nowIso } from "@/data/clock";
import { useCursorList } from "@/hooks/use-cursor-list";
import type { ImportJob, ImportType } from "@/domain/index";
import { canImport } from "@/domain/import";
import { IMPORT_TYPES } from "@/domain/import-rules";
import {
  IMPORT_ICONS,
  JobStatusBadge,
  jobResult,
  SAMPLE_FILE,
  templateHref,
} from "./import-parts";

type Row = ImportJob & { by: string; label: string };
const col = createColumnHelper<typeof dataTableFeatures, Row>();

/** S60 hub: what can be imported (by role) and the import history. */
export function ImportHub() {
  const { user } = useSession();
  const router = useRouter();
  const q = useCursorList(importsApi.listImportJobsPage, {});
  const now = nowIso();
  const types = (Object.keys(IMPORT_TYPES) as ImportType[]).filter(
    (t) => user && canImport(user, t),
  );
  const rows: Row[] = q.table.data.map((j) => ({
    ...j,
    by: j.byName,
    label: IMPORT_TYPES[j.type].label,
  }));
  const columns = [
    col.accessor("fileName", {
      header: "File",
      cell: (c) => (
        <span className="flex min-w-0 items-center gap-2">
          <FileSpreadsheetIcon
            aria-hidden
            className="size-4 shrink-0 text-ink-4"
          />
          <span className="truncate font-medium">{c.getValue()}</span>
        </span>
      ),
    }),
    col.accessor("label", { header: "Type", enableSorting: false }),
    col.accessor("by", {
      enableSorting: false,
      header: "By",
      cell: (c) => <PersonCell name={c.getValue()} />,
    }),
    col.accessor("at", {
      header: "When",
      cell: (c) => <RelativeTime value={c.getValue()} />,
    }),
    col.display({
      id: "result",
      header: "Result",
      cell: (c) => (
        <span className="tabular-nums">{jobResult(c.row.original)}</span>
      ),
    }),
    col.display({
      id: "status",
      header: "Status",
      cell: (c) => <JobStatusBadge job={c.row.original} now={now} />,
    }),
    col.display({
      id: "go",
      header: () => <span className="sr-only">Open</span>,
      cell: () => (
        <ChevronRightIcon aria-hidden className="size-4 text-ink-5" />
      ),
    }),
  ];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Import data"
        description="Bring your spreadsheets into PEC. Nothing is saved until you check the rows and press Import, and every import can be undone for 24 hours."
      />
      {types.length === 0 ? (
        <Callout tone="info">
          You can view import history. Only admins, Finance and department
          managers can import.
        </Callout>
      ) : (
        <section aria-labelledby="import-types" className="flex flex-col gap-3">
          <h2 id="import-types" className="text-sm font-semibold text-ink-2">
            What do you want to import?
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {types.map((t) => {
              const def = IMPORT_TYPES[t];
              const Icon = IMPORT_ICONS[t];
              return (
                <li
                  key={t}
                  className="group relative flex min-h-24 items-start gap-3 rounded-card border border-line bg-surface p-4 shadow-xs transition-colors focus-within:ring-3 focus-within:ring-brand-ring hover:border-brand/40"
                >
                  <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-brand-tint text-brand-ink">
                    <Icon aria-hidden className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/settings/import/${t}`}
                      className="font-medium text-ink outline-none after:absolute after:inset-0 after:rounded-card"
                    >
                      {def.label}
                    </Link>
                    <p className="mt-0.5 text-[13px] text-ink-4">
                      {def.description}
                    </p>
                    <a
                      href={templateHref(t)}
                      download
                      className="relative z-10 mt-2 inline-flex min-h-8 items-center gap-1 text-xs text-ink-3 underline decoration-dotted underline-offset-2 hover:text-brand-ink"
                    >
                      <DownloadIcon aria-hidden className="size-3" /> Template
                      (.csv)
                    </a>
                  </div>
                  <ChevronRightIcon
                    aria-hidden
                    className="mt-2 size-4 shrink-0 text-ink-5 group-hover:text-brand-ink"
                  />
                </li>
              );
            })}
          </ul>
          {types.includes("tenants") ? (
            <Callout tone="info">
              <span>
                Trying it out?{" "}
                <Link
                  href="/settings/import/tenants?sample=1"
                  className="font-medium text-brand-ink underline underline-offset-2"
                >
                  Import the sample tenants file
                </Link>{" "}
                (248 rows, a few with mistakes to fix) or{" "}
                <a
                  href={SAMPLE_FILE}
                  download
                  className="underline underline-offset-2"
                >
                  download it
                </a>
                .
              </span>
            </Callout>
          ) : null}
        </section>
      )}
      <section aria-labelledby="import-history" className="flex flex-col gap-3">
        <h2 id="import-history" className="text-sm font-semibold text-ink-2">
          Import history
        </h2>
        <DataTable
          caption="Import history"
          {...q.table}
          data={rows}
          columns={columns}
          getRowId={(r) => r.id}
          onRowClick={(r) =>
            router.push(`/settings/import/history/${r.id}`)
          }
          empty={
            <EmptyState
              icon={<SparklesIcon />}
              title="No imports yet"
              description="Pick what to import above."
            />
          }
          mobileCard={(r) => (
            <Link
              href={`/settings/import/history/${r.id}`}
              className="flex min-h-11 flex-col gap-1"
            >
              <span className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{r.fileName}</span>
                <JobStatusBadge job={r} now={now} />
              </span>
              <span className="text-xs text-ink-4">
                {r.label} · {jobResult(r)} · {r.by} ·{" "}
                <RelativeTime value={r.at} />
              </span>
            </Link>
          )}
        />
      </section>
      <Button asChild variant="ghost" className="self-start">
        <Link href="/settings">Back to settings</Link>
      </Button>
    </div>
  );
}
