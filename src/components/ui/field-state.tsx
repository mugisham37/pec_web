"use client";

import { LockIcon } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

/**
 * Read-only value someone else controls (country, currency, role, work email):
 * sunken fill, lock icon, and a "why" line saying who can change it. Stays focusable
 * so screen readers reach it; never looks clickable.
 */
export function LockedInput({
  value,
  why,
  className,
  id,
  ...rest
}: Omit<
  ComponentProps<"input">,
  "value" | "defaultValue" | "readOnly" | "onChange"
> & {
  value: string;
  /** "Ask an admin to change" / "Set by system admin". */
  why?: ReactNode;
}) {
  const auto = useId();
  const inputId = id ?? auto;
  const whyId = `${inputId}-why`;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <div className="relative">
        <input
          {...rest}
          id={inputId}
          value={value}
          readOnly
          aria-readonly
          aria-describedby={why ? whyId : undefined}
          className="h-11 w-full min-w-0 cursor-default truncate rounded-control border border-line bg-sunken pr-9 pl-3 text-base text-ink-3 outline-none focus-visible:ring-3 focus-visible:ring-brand-ring md:h-9 md:text-sm"
        />
        <LockIcon
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-4"
        />
      </div>
      {why ? (
        <p id={whyId} className="text-xs text-ink-4">
          {why}
        </p>
      ) : null}
    </div>
  );
}

/** "• changed" chip on a dirty field (InputGroup trailing addon or next to a label). `was` shows the saved value on hover/focus. */
export function ChangedMarker({
  was,
  className,
}: {
  was?: string;
  className?: string;
}) {
  const chip = (
    <span
      tabIndex={was ? 0 : undefined}
      className={cn(
        "inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-info-tint px-2 text-[11px] font-medium text-info outline-none focus-visible:ring-2 focus-visible:ring-info/40",
        className,
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-info" />
      changed
      {was ? <span className="sr-only">, was {was}</span> : null}
    </span>
  );
  if (!was) return chip;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{chip}</TooltipTrigger>
      <TooltipContent>was {was}</TooltipContent>
    </Tooltip>
  );
}
