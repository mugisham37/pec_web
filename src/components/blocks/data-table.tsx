"use client";

import {
  type ColumnDef,
  type RowData,
  type RowSelectionState,
  type SortingState,
  createSortedRowModel,
  flexRender,
  metaHelper,
  rowSelectionFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronLeftIcon,
  ChevronsUpDownIcon,
} from "lucide-react";
import { Fragment, useState, type ReactNode } from "react";
import { ListViews } from "@/components/blocks/list-views";
import { csvFileName, downloadCsv, toCsv } from "@/lib/csv";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export type PecColumnMeta = {
  /** Right-align (money, counts). */
  numeric?: boolean;
  /** Content of the total row for this column. */
  footer?: ReactNode;
  /** Hide below this breakpoint: low-priority columns on smaller screens. */
  hideBelow?: "md" | "lg" | "xl" | "2xl";
  className?: string;
};

export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  rowSelectionFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
  columnMeta: metaHelper<PecColumnMeta>(),
});

/** Column type for DataTable. Build with `createColumnHelper<typeof dataTableFeatures, Row>()`. */
export type DataColumn<T extends RowData> = ColumnDef<
  typeof dataTableFeatures,
  T,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- cell value type varies per column
  any
>;

const hideClass = {
  md: "max-md:hidden",
  lg: "max-lg:hidden",
  xl: "max-xl:hidden",
  "2xl": "max-2xl:hidden",
} as const;

type DataTableProps<T extends RowData> = {
  /** Name of the list: shows saved views (the page's filters must live in the address). */
  views?: string;
  /** Title of the list: adds checkboxes and "Download selected" for tables without their own bulk actions. */
  exportName?: string;
  data: T[];
  columns: DataColumn<T>[];
  getRowId: (row: T) => string;
  /** Row shown as open in a side panel: orange left bar + tint. */
  activeRowId?: string;
  onRowClick?: (row: T) => void;
  /** Checkbox column + controlled selection. */
  selection?: RowSelectionState;
  onSelectionChange?: (s: RowSelectionState) => void;
  /** Group header rows ("Mon 21 Dec", "December 2026"): label for each row; a header is drawn when it changes. */
  groupBy?: (row: T) => string;
  /** Group headers stick under the column header while scrolling (give the table a max height). */
  stickyGroupHeader?: boolean;
  /** Expandable detail under a row. */
  renderExpanded?: (row: T) => ReactNode;
  /** Bold total row from each column's meta.footer. */
  showFooter?: boolean;
  /** Muted rows (read / matched / archived). */
  isRowMuted?: (row: T) => boolean;
  /** Row tint for warnings, e.g. overdue (#FEF2F2) or due soon (#FFFBEB). */
  rowTone?: (row: T) => "danger" | "warning" | undefined;
  loading?: boolean;
  empty?: ReactNode;
  stickyFirstColumn?: boolean;
  initialSorting?: SortingState;
  caption?: string;
  className?: string;
  /** Below 768 px the table becomes a card list rendered by this (plan §5). */
  mobileCard?: (row: T) => ReactNode;
  /** Skeleton rows while loading (default 6). */
  skeletonRows?: number;
  /**
   * Client pagination: rows per page. With `pageCount` + `page` + `onPageChange` the table is
   * controlled (server-style): `data` is already the current page.
   */
  pageSize?: number;
  pageCount?: number;
  page?: number;
  onPageChange?: (page: number) => void;
  /** Server sort: controlled, `data` arrives already sorted (use with `useCursorList`). */
  sorting?: SortingState;
  onSortingChange?: (s: SortingState) => void;
  /** Server cursor pagination: previous/next without a page count. */
  cursor?: { hasPrev: boolean; hasNext: boolean; onPrev: () => void; onNext: () => void };
};

/**
 * The one table for every list in PEC. Horizontal scroll on small screens with a sticky
 * first column; lower-priority columns can hide via meta.hideBelow.
 */
export function DataTable<T extends RowData>({
  data,
  columns,
  getRowId,
  activeRowId,
  onRowClick,
  selection,
  onSelectionChange,
  groupBy,
  stickyGroupHeader,
  renderExpanded,
  showFooter,
  isRowMuted,
  rowTone,
  loading,
  empty,
  stickyFirstColumn,
  initialSorting = [],
  caption,
  className,
  mobileCard,
  skeletonRows = 6,
  pageSize,
  pageCount: controlledPageCount,
  page: controlledPage,
  onPageChange,
  views,
  exportName,
  sorting: serverSorting,
  onSortingChange,
  cursor,
}: DataTableProps<T>) {
  const [localSorting, setSorting] = useState<SortingState>(initialSorting);
  const sorting = serverSorting ?? localSorting;
  const [localPage, setLocalPage] = useState(0);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [picked, setPicked] = useState<RowSelectionState>({});
  const chosen = selection ?? picked;
  const onChoose = onSelectionChange ?? (exportName ? setPicked : undefined);
  const selectable = Boolean(onChoose);
  const exported = exportName && !onSelectionChange ? data.filter((row) => picked[getRowId(row)]) : [];

  const selectColumn: DataColumn<T> = {
    id: "__select",
    enableSorting: false,
    header: ({ table }) => (
      <Checkbox
        aria-label="Select all"
        checked={
          table.getIsAllRowsSelected()
            ? true
            : table.getIsSomeRowsSelected()
              ? "indeterminate"
              : false
        }
        onCheckedChange={(v) => table.toggleAllRowsSelected(Boolean(v))}
      />
    ),
    cell: ({ row }) => (
      <Checkbox
        aria-label="Select row"
        checked={row.getIsSelected()}
        onClick={(e) => e.stopPropagation()}
        onCheckedChange={(v) => row.toggleSelected(Boolean(v))}
      />
    ),
    meta: { className: "w-10" },
  };

  const table = useTable({
    features: dataTableFeatures,
    data,
    columns: selectable ? [selectColumn, ...columns] : columns,
    getRowId,
    state: { sorting, rowSelection: chosen },
    manualSorting: Boolean(onSortingChange),
    onSortingChange: (updater: SortingState | ((old: SortingState) => SortingState)) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      if (onSortingChange) onSortingChange(next);
      else setSorting(next);
    },
    onRowSelectionChange: (
      updater:
        RowSelectionState | ((old: RowSelectionState) => RowSelectionState),
    ) =>
      onChoose?.(typeof updater === "function" ? updater(chosen) : updater),
    enableRowSelection: selectable,
  });

  const colCount = table.getAllLeafColumns().length + (renderExpanded ? 1 : 0);
  const allRows = table.getRowModel().rows;
  const controlled = controlledPageCount !== undefined;
  const pageCount = controlled
    ? controlledPageCount
    : pageSize
      ? Math.max(1, Math.ceil(allRows.length / pageSize))
      : 1;
  // Clamp when data shrinks (filters) so we never show an empty page.
  const page = Math.min(
    controlled ? (controlledPage ?? 0) : localPage,
    pageCount - 1,
  );
  const setPage = (p: number) =>
    controlled ? onPageChange?.(p) : setLocalPage(p);
  const rows =
    !controlled && pageSize
      ? allRows.slice(page * pageSize, (page + 1) * pageSize)
      : allRows;
  const stickyCell = "sticky left-0 z-[1] bg-inherit";

  return (
    <div
      className={cn(
        "overflow-hidden rounded-card border border-line bg-surface shadow-xs",
        className,
      )}
    >
      {views || exported.length ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-b border-line px-4 py-2">
          {exported.length ? (
            <>
              <span className="mr-auto text-sm text-ink-3" aria-live="polite">{exported.length} selected</span>
              <Button variant="outline" size="sm" onClick={() => downloadCsv(csvFileName(exportName!), rowsCsv(exported))}>
                Download selected
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setPicked({})}>
                Clear
              </Button>
            </>
          ) : null}
          {views ? <ListViews list={views} /> : null}
        </div>
      ) : null}
      {mobileCard ? (
        <ul aria-label={caption} className="divide-y divide-divider md:hidden">
          {loading ? (
            Array.from({ length: skeletonRows }, (_, r) => (
              <li key={r} className="flex flex-col gap-2 p-4">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-3 w-1/3" />
              </li>
            ))
          ) : rows.length === 0 ? (
            <li className="px-4 py-12 text-center text-sm text-ink-4">
              {empty ?? "Nothing here yet."}
            </li>
          ) : (
            rows.map((row, idx) => {
              const group = groupBy?.(row.original);
              const showGroup =
                group !== undefined &&
                (idx === 0 || groupBy?.(rows[idx - 1]!.original) !== group);
              return (
                <Fragment key={row.id}>
                  {showGroup ? (
                    <li
                      role="presentation"
                      className={cn(
                        "bg-sunken px-4 py-2 text-[13px] font-semibold text-ink",
                        stickyGroupHeader && "sticky top-0 z-[1]",
                      )}
                    >
                      {group}
                    </li>
                  ) : null}
                  <li
                    aria-current={activeRowId === row.id || undefined}
                    className={cn(
                      activeRowId === row.id && "bg-brand-tint",
                      isRowMuted?.(row.original) && "text-ink-4",
                    )}
                  >
                    {onRowClick ? (
                      // div, not <button>: cards may contain their own buttons
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => onRowClick(row.original)}
                        onKeyDown={(e) =>
                          (e.key === "Enter" || e.key === " ") &&
                          e.target === e.currentTarget &&
                          (e.preventDefault(), onRowClick(row.original))
                        }
                        className="block w-full cursor-pointer p-4 text-left hover:bg-subtle"
                      >
                        {mobileCard(row.original)}
                      </div>
                    ) : (
                      <div className="p-4">{mobileCard(row.original)}</div>
                    )}
                  </li>
                </Fragment>
              );
            })
          )}
        </ul>
      ) : null}
      <div className={cn("overflow-x-auto", mobileCard && "max-md:hidden")}>
        <table className="w-full border-collapse text-sm">
          {caption ? <caption className="sr-only">{caption}</caption> : null}
          <thead className="sticky top-0 z-[2] bg-sunken">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id} className="border-b border-line">
                {renderExpanded ? <th className="w-8" /> : null}
                {hg.headers.map((h, i) => {
                  const meta = h.column.columnDef.meta;
                  const sorted = h.column.getIsSorted();
                  const canSort = h.column.getCanSort();
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      aria-sort={
                        sorted === "asc"
                          ? "ascending"
                          : sorted === "desc"
                            ? "descending"
                            : undefined
                      }
                      className={cn(
                        "h-11 px-4 text-left text-[12px] font-medium whitespace-nowrap text-ink-4",
                        meta?.numeric && "text-right",
                        meta?.hideBelow && hideClass[meta.hideBelow],
                        stickyFirstColumn &&
                          i === 0 &&
                          "sticky left-0 z-[3] bg-sunken",
                        meta?.className,
                      )}
                    >
                      {h.isPlaceholder ? null : canSort ? (
                        <button
                          type="button"
                          onClick={h.column.getToggleSortingHandler()}
                          className={cn(
                            "inline-flex items-center gap-1 hover:text-ink-2",
                            meta?.numeric && "flex-row-reverse",
                          )}
                        >
                          {flexRender(
                            h.column.columnDef.header,
                            h.getContext(),
                          )}
                          {sorted === "asc" ? (
                            <ArrowUpIcon className="size-3" />
                          ) : sorted === "desc" ? (
                            <ArrowDownIcon className="size-3" />
                          ) : (
                            <ChevronsUpDownIcon className="size-3 opacity-40" />
                          )}
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {loading ? (
              Array.from({ length: skeletonRows }, (_, r) => (
                <tr key={r} className="border-b border-divider">
                  {Array.from({ length: colCount }, (_, c) => (
                    <td key={c} className="h-14 px-4">
                      <Skeleton className="h-4 w-full max-w-40" />
                    </td>
                  ))}
                </tr>
              ))
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={colCount}
                  className="px-4 py-12 text-center text-sm text-ink-4"
                >
                  {empty ?? "Nothing here yet."}
                </td>
              </tr>
            ) : (
              rows.map((row, idx) => {
                const group = groupBy?.(row.original);
                const prevGroup =
                  idx > 0 && groupBy
                    ? groupBy(rows[idx - 1]!.original)
                    : undefined;
                const active = activeRowId === row.id;
                const tone = rowTone?.(row.original);
                const isOpen = expanded[row.id];
                return (
                  <Fragment key={row.id}>
                    {group && group !== prevGroup ? (
                      <tr
                        className={cn(
                          "bg-surface",
                          stickyGroupHeader &&
                            "sticky top-11 z-[1] bg-sunken shadow-[inset_0_-1px_0_var(--line)]",
                        )}
                      >
                        <th
                          colSpan={colCount}
                          scope="rowgroup"
                          className={cn(
                            "px-4 pt-4 pb-2 text-left text-[13px] font-semibold text-ink",
                            stickyGroupHeader && "py-2",
                          )}
                        >
                          {group}
                        </th>
                      </tr>
                    ) : null}
                    <tr
                      data-state={row.getIsSelected() ? "selected" : undefined}
                      aria-current={active || undefined}
                      onClick={
                        onRowClick ? () => onRowClick(row.original) : undefined
                      }
                      className={cn(
                        "group/row border-b border-divider bg-surface transition-colors",
                        onRowClick && "cursor-pointer hover:bg-subtle",
                        tone === "danger" && "bg-danger-soft",
                        tone === "warning" && "bg-warning-soft",
                        (active || row.getIsSelected()) &&
                          "bg-brand-tint hover:bg-brand-tint",
                        isRowMuted?.(row.original) && "text-ink-4",
                      )}
                    >
                      {renderExpanded ? (
                        <td className="w-8 pl-3">
                          <button
                            type="button"
                            aria-label={isOpen ? "Collapse row" : "Expand row"}
                            aria-expanded={isOpen}
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpanded((x) => ({
                                ...x,
                                [row.id]: !x[row.id],
                              }));
                            }}
                            className="rounded p-1 text-ink-4 hover:bg-line"
                          >
                            {isOpen ? (
                              <ChevronDownIcon className="size-4" />
                            ) : (
                              <ChevronRightIcon className="size-4" />
                            )}
                          </button>
                        </td>
                      ) : null}
                      {row.getAllCells().map((cell, i) => {
                        const meta = cell.column.columnDef.meta;
                        return (
                          <td
                            key={cell.id}
                            className={cn(
                              "h-14 px-4 align-middle",
                              meta?.numeric && "text-right tabular-nums",
                              meta?.hideBelow && hideClass[meta.hideBelow],
                              stickyFirstColumn && i === 0 && stickyCell,
                              i === 0 &&
                                active &&
                                "shadow-[inset_3px_0_0_var(--brand)]",
                              meta?.className,
                            )}
                          >
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </td>
                        );
                      })}
                    </tr>
                    {renderExpanded && isOpen ? (
                      <tr className="border-b border-divider bg-subtle">
                        <td colSpan={colCount} className="px-4 py-3">
                          {renderExpanded(row.original)}
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })
            )}
          </tbody>
          {showFooter && !loading && rows.length > 0 ? (
            <tfoot>
              <tr className="border-t border-line bg-subtle font-semibold">
                {renderExpanded ? <td /> : null}
                {table.getAllLeafColumns().map((col, i) => (
                  <td
                    key={col.id}
                    className={cn(
                      "h-12 px-4",
                      col.columnDef.meta?.numeric && "text-right tabular-nums",
                      col.columnDef.meta?.hideBelow &&
                        hideClass[col.columnDef.meta.hideBelow],
                      stickyFirstColumn && i === 0 && "sticky left-0 bg-subtle",
                    )}
                  >
                    {col.columnDef.meta?.footer ?? null}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {pageCount > 1 && !loading ? (
        <TablePager page={page} pageCount={pageCount} onPage={setPage} />
      ) : null}
      {cursor && !loading ? <CursorPager {...cursor} className="border-t border-line px-4 py-2.5" /> : null}
    </div>
  );
}

/** The plain values of each row and of its nested records. */
export function rowsCsv(rows: unknown[]): string {
  const flat = rows.map((row) =>
    Object.fromEntries(
      Object.entries(row as Record<string, unknown>).flatMap(([key, value]) =>
        value && typeof value === "object" && !Array.isArray(value)
          ? Object.entries(value as Record<string, unknown>).map(([inner, v]) => [`${key}.${inner}`, v])
          : [[key, value]],
      ),
    ),
  );
  const keys = [...new Set(flat.flatMap((r) => Object.keys(r)))].filter((k) => !/(^|\.)id$|Id$/.test(k) && flat.some((r) => ["string", "number", "boolean"].includes(typeof r[k])));
  return toCsv(flat, keys.map((key) => ({ header: key, value: (r: Record<string, unknown>) => (typeof r[key] === "object" ? "" : (r[key] as string)) })));
}

/** Previous/next for a server cursor list; also under card grids. */
export function CursorPager({ hasPrev, hasNext, onPrev, onNext, className }: { hasPrev: boolean; hasNext: boolean; onPrev: () => void; onNext: () => void; className?: string }) {
  if (!hasPrev && !hasNext) return null;
  return (
    <nav aria-label="Pagination" className={cn("flex justify-end gap-1", className)}>
      <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={!hasPrev} onClick={onPrev}>
        <ChevronLeftIcon />
      </Button>
      <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={!hasNext} onClick={onNext}>
        <ChevronRightIcon />
      </Button>
    </nav>
  );
}

/** "Page 2 of 7" with previous/next; used by DataTable's pagination. */
function TablePager({
  page,
  pageCount,
  onPage,
}: {
  page: number;
  pageCount: number;
  onPage: (page: number) => void;
}) {
  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-[13px] text-ink-4"
    >
      <span className="tabular-nums" aria-live="polite">
        Page {page + 1} of {pageCount}
      </span>
      <div className="flex gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Previous page"
          disabled={page === 0}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label="Next page"
          disabled={page >= pageCount - 1}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRightIcon />
        </Button>
      </div>
    </nav>
  );
}
