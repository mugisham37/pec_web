"use client";

import { cn } from "@/lib/utils";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group";

export type Segment<T extends string> = { value: T; label: React.ReactNode };

/** Month / Quarter / Year · Invoice / Email / SMS · Income / Expense / Transfer. Exactly one active. */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  segments,
  size = "md",
  className,
  "aria-label": ariaLabel,
}: {
  value: T;
  onChange: (value: T) => void;
  segments: Segment<T>[];
  size?: "sm" | "md";
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as T)}
      aria-label={ariaLabel}
      className={cn(
        "rounded-control border border-line bg-sunken p-0.5 inset-shadow-[0_1px_2px_rgb(68_66_65/0.06)]",
        className,
      )}
    >
      {segments.map((s) => (
        <ToggleGroupItem
          key={s.value}
          value={s.value}
          className={cn(
            "rounded-[6px] border border-transparent px-3 font-medium text-ink-4 hover:text-ink data-[state=on]:border-line data-[state=on]:bg-surface data-[state=on]:text-ink data-[state=on]:shadow-button",
            size === "sm" ? "h-7 text-xs" : "h-8 text-[13px]",
          )}
        >
          {s.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
