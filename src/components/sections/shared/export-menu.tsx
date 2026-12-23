"use client";

import { DownloadIcon, FileSpreadsheetIcon, PrinterIcon } from "lucide-react";
import { useCan } from "@/components/auth/session";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Module } from "@/domain/permissions";
import { csvFileName, downloadCsv, toCsv, type CsvColumn } from "@/lib/csv";
import { errorText, notify } from "@/lib/feedback";

/**
 * Export the rows currently shown (after filters) as CSV, or print the page.
 * Hidden when the user's role has no export flag for `module`.
 * Used by every ListPage toolbar (S09 S14 S16 S20 S27 S29–S33 S39 S41 S50 S52 S54).
 */
export function ExportMenu<T>({
  title,
  rows,
  columns,
  module,
  noun = "rows",
  compact,
  count,
}: {
  /** File name base, e.g. "Invoices Dec 2026". */
  title: string;
  /** A function fetches every matching row of a server-paged list; pass `count` when the server gives one. */
  rows: T[] | (() => Promise<T[]>);
  count?: number;
  columns: CsvColumn<T>[];
  module?: Module;
  noun?: string;
  /** Icon-only trigger (phones). */
  compact?: boolean;
}) {
  const allowed = useCan(module ?? "reports", "export");
  if (module && !allowed) return null;
  const total = typeof rows === "function" ? count : rows.length;
  const exportCsv = async () => {
    try {
      const all = typeof rows === "function" ? await rows() : rows;
      downloadCsv(csvFileName(title), toCsv(all, columns));
      notify.success(`Exported ${all.length} ${noun} to CSV`, csvFileName(title));
    } catch (e) {
      notify.error("Couldn't export.", { description: errorText(e) });
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size={compact ? "icon" : "default"} aria-label={compact ? "Export" : undefined}>
          <DownloadIcon />
          {compact ? null : "Export"}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="text-xs font-normal text-ink-4">
          {total ?? "All"} {noun} in the current view
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem disabled={total === 0} onSelect={() => void exportCsv()}>
          <FileSpreadsheetIcon /> Download CSV
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => window.print()}>
          <PrinterIcon /> Print
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
