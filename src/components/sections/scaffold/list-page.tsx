"use client";

import { ArrowUpDownIcon, XIcon } from "lucide-react";
import type { ReactNode } from "react";
import { PageHeader } from "@/components/blocks/entity-header";
import { ErrorState } from "@/components/blocks/states";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  FilterChipGroup,
  FilterDropdown,
  type FilterChipOption,
} from "@/components/ui/filters";
import { SearchInput } from "@/components/ui/search-input";
import {
  SegmentedControl,
  type Segment,
} from "@/components/ui/segmented-control";
import { cn } from "@/lib/utils";
import type { AsyncProps } from "./overview-page";

export type ToolbarFilter = {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (value: string[]) => void;
};

/**
 * Search · status chips · filter dropdowns · sort · view toggle · export, then the active
 * filters as removable chips with the result count. State is owned by the page (URL).
 * Used by every list (S09 S14 S16 S20 S27 S29–S33 S39 S41 S50 S52 S54).
 */
export function ListToolbar<
  S extends string,
  V extends string,
  O extends string,
>({
  search,
  chips,
  filters = [],
  sort,
  view,
  exportMenu,
  resultCount,
  noun = "results",
  className,
}: {
  search?: {
    value: string;
    onChange: (v: string) => void;
    placeholder?: string;
  };
  chips?: {
    options: FilterChipOption<S>[];
    value: S;
    onChange: (v: S) => void;
    label?: string;
  };
  filters?: ToolbarFilter[];
  sort?: {
    options: { value: O; label: string }[];
    value: O;
    onChange: (v: O) => void;
  };
  view?: { options: Segment<V>[]; value: V; onChange: (v: V) => void };
  /** Usually an ExportMenu of the filtered rows. */
  exportMenu?: ReactNode;
  resultCount?: number;
  noun?: string;
  className?: string;
}) {
  const active = filters.flatMap((f) =>
    f.value.map((v) => ({
      id: `${f.key}:${v}`,
      label: `${f.label}: ${f.options.find((o) => o.value === v)?.label ?? v}`,
      remove: () => f.onChange(f.value.filter((x) => x !== v)),
    })),
  );
  if (search?.value)
    active.unshift({
      id: "q",
      label: `“${search.value}”`,
      remove: () => search.onChange(""),
    });
  const clearAll = () => {
    search?.onChange("");
    filters.forEach((f) => f.value.length && f.onChange([]));
  };
  const sortLabel = sort?.options.find((o) => o.value === sort.value)?.label;

  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center gap-2">
        {search ? (
          <SearchInput
            aria-label={search.placeholder ?? "Search"}
            placeholder={search.placeholder ?? "Search"}
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            className="w-full sm:w-72"
          />
        ) : null}
        {filters.map((f) => (
          <FilterDropdown
            key={f.key}
            label={f.label}
            options={f.options}
            value={f.value}
            onChange={f.onChange}
          />
        ))}
        <div className="ml-auto flex items-center gap-2">
          {sort ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" aria-label={`Sort: ${sortLabel}`}>
                  <ArrowUpDownIcon />
                  <span className="max-sm:hidden">{sortLabel}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel>Sort by</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuRadioGroup
                  value={sort.value}
                  onValueChange={(v) => sort.onChange(v as O)}
                >
                  {sort.options.map((o) => (
                    <DropdownMenuRadioItem key={o.value} value={o.value}>
                      {o.label}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null}
          {view ? (
            <SegmentedControl
              aria-label="View"
              size="sm"
              value={view.value}
              onChange={view.onChange}
              segments={view.options}
            />
          ) : null}
          {exportMenu}
        </div>
      </div>
      {chips ? (
        <div className="-mx-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
          <FilterChipGroup
            options={chips.options}
            value={chips.value}
            onChange={chips.onChange}
            className="flex-nowrap md:flex-wrap"
          />
        </div>
      ) : null}
      {active.length > 0 || resultCount !== undefined ? (
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-4">
          {resultCount !== undefined ? (
            <span aria-live="polite" className="tabular-nums">
              {resultCount.toLocaleString("en-US")} {noun}
            </span>
          ) : null}
          {active.map((a) => (
            <Chip key={a.id} tone="outline" onRemove={a.remove}>
              {a.label}
            </Chip>
          ))}
          {active.length > 0 ? (
            <Button variant="link" size="sm" onClick={clearAll}>
              <XIcon /> Clear filters
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * List page scaffold: header (+ KPI strip, route tabs), toolbar, the table or card list,
 * bulk bar and side panel. Load errors replace the list with ErrorState + retry; the table
 * shows its own skeleton and empty state. Used by S09 S14 S16 S20 S27 S29–S33 S39 S41 S50
 * S52 S54, customers, suppliers, landlords.
 */
export function ListPage({
  title,
  count,
  description,
  actions,
  kpis,
  tabs,
  toolbar,
  banner,
  children,
  bulkBar,
  panel,
  error,
  onRetry,
}: Pick<AsyncProps, "error" | "onRetry"> & {
  title: ReactNode;
  count?: number;
  description?: ReactNode;
  actions?: ReactNode;
  kpis?: ReactNode;
  tabs?: ReactNode;
  toolbar?: ReactNode;
  /** PeriodLockBanner or similar page-level message. */
  banner?: ReactNode;
  children: ReactNode;
  bulkBar?: ReactNode;
  panel?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={title}
        count={count}
        description={description}
        actions={actions}
        tabs={tabs}
        kpis={kpis}
      />
      {banner}
      {toolbar}
      {error ? (
        <div className="rounded-card border border-line bg-surface shadow-xs">
          <ErrorState
            title="Couldn't load this list"
            description={typeof error === "string" ? error : error.message}
            onRetry={onRetry}
          />
        </div>
      ) : (
        children
      )}
      {bulkBar}
      {panel}
    </div>
  );
}
