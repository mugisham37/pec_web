"use client";

import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";

export type FilterChipOption<T extends string> = {
  value: T;
  label: string;
  count?: number;
  tone?: "warning";
};

/** "All 42 · Draft 1 · Pending 1 · Receipts to check 3": one active chip, counts beside labels. */
export function FilterChipGroup<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: FilterChipOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("flex flex-wrap gap-2", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center whitespace-nowrap gap-1.5 rounded-control border px-3 text-[13px] font-medium transition-colors",
              active
                ? "border-ink bg-ink text-white shadow-button"
                : o.tone === "warning"
                  ? "border-warning/40 bg-warning-soft text-warning hover:bg-warning-tint"
                  : "border-line bg-surface text-ink-2 shadow-xs hover:border-line-strong",
            )}
          >
            {o.label}
            {o.count !== undefined ? (
              <span
                className={cn(
                  "rounded-full px-1.5 text-[11px] tabular-nums",
                  active ? "bg-white/20" : "bg-neutral-tint text-ink-4",
                )}
              >
                {o.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** "Department ▾" filter: multi-check menu; label shows how many are picked. */
export function FilterDropdown({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (value: string[]) => void;
}) {
  const active = value.length > 0;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          className={cn(active && "border-brand text-brand-ink")}
        >
          {label}
          {active ? (
            <span className="rounded-full bg-brand-tint px-1.5 text-xs">
              {value.length}
            </span>
          ) : null}
          <ChevronDownIcon className="text-ink-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {options.map((o) => (
          <DropdownMenuCheckboxItem
            key={o.value}
            checked={value.includes(o.value)}
            onSelect={(e) => e.preventDefault()}
            onCheckedChange={(c) =>
              onChange(
                c ? [...value, o.value] : value.filter((v) => v !== o.value),
              )
            }
          >
            {o.label}
          </DropdownMenuCheckboxItem>
        ))}
        {active ? (
          <>
            <DropdownMenuSeparator />
            <button
              type="button"
              onClick={() => onChange([])}
              className="w-full px-2 py-1.5 text-left text-sm text-brand-ink"
            >
              <CheckIcon className="mr-1 inline size-3.5" /> Clear
            </button>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
