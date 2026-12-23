"use client";

import { CheckIcon } from "lucide-react";
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type ChoiceTile<T extends string> = { value: T; label: string; description?: ReactNode; icon?: ReactNode; disabled?: boolean; badge?: ReactNode };

/**
 * Big selectable tiles (property type, lease type, event type). A radio group with roving
 * focus: arrows move and select, like native radios. Used by S10 S12 S21.
 */
export function ChoiceTileGroup<T extends string>({
  label,
  options,
  value,
  onChange,
  columns = 3,
  error,
}: {
  label: string;
  options: ChoiceTile<T>[];
  value: T | undefined;
  onChange: (v: T) => void;
  columns?: 2 | 3 | 4;
  error?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const enabled = options.filter((o) => !o.disabled);
  const focusIndex = Math.max(0, enabled.findIndex((o) => o.value === value));
  const onKey = (e: KeyboardEvent) => {
    const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const cur = enabled.findIndex((o) => o.value === value);
    const next = enabled[(Math.max(cur, 0) + d + enabled.length) % enabled.length]!;
    onChange(next.value);
    ref.current?.querySelector<HTMLButtonElement>(`[data-value="${next.value}"]`)?.focus();
  };
  return (
    <div className="flex flex-col gap-2">
      <div
        ref={ref}
        role="radiogroup"
        tabIndex={-1}
        aria-label={label}
        aria-invalid={Boolean(error)}
        onKeyDown={onKey}
        className={cn("grid grid-cols-1 gap-3", columns === 2 ? "sm:grid-cols-2" : columns === 3 ? "sm:grid-cols-2 lg:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4")}
      >
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              data-value={o.value}
              aria-checked={on}
              disabled={o.disabled}
              tabIndex={o.disabled ? -1 : enabled[focusIndex]?.value === o.value ? 0 : -1}
              onClick={() => onChange(o.value)}
              className={cn(
                "relative flex min-h-20 items-start gap-3 rounded-[14px] border bg-surface p-4 text-left transition-[border-color,box-shadow] disabled:cursor-not-allowed disabled:opacity-50",
                on ? "border-brand ring-3 ring-brand-ring" : "border-line hover:border-line-strong",
                error && !on && "border-danger/40",
                // 4 across is too narrow for icon | label | radio in one row: stack, radio in the corner.
                columns === 4 && "lg:flex-col lg:pr-10",
              )}
            >
              {o.icon ? <span className={cn("grid size-10 shrink-0 place-items-center rounded-[10px] [&_svg]:size-5", on ? "bg-brand-tint text-brand-ink" : "bg-subtle text-ink-3")}>{o.icon}</span> : null}
              <span className="min-w-0 flex-1 lg:w-full">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  {o.label}
                  {o.badge}
                </span>
                {o.description ? <span className="mt-0.5 block text-xs text-ink-4">{o.description}</span> : null}
              </span>
              <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-full border-2", columns === 4 && "lg:absolute lg:top-4 lg:right-4", on ? "border-brand bg-brand text-white" : "border-line-strong")}>
                {on ? <CheckIcon className="size-3" strokeWidth={3} /> : null}
              </span>
            </button>
          );
        })}
      </div>
      {error ? <p className="text-[13px] text-danger">{error}</p> : null}
    </div>
  );
}
