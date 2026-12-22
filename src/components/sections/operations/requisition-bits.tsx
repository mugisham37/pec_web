"use client";

import { Chip } from "@/components/ui/chip";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { StepDot } from "@/data/selectors/home";
import type { RequisitionStatus } from "@/domain/operations";
import type { StatusTone } from "@/lib/tones";
import { cn } from "@/lib/utils";

const STATUS: Record<RequisitionStatus, { label: string; tone: StatusTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  "pending-approval": { label: "In approval", tone: "warning" },
  "changes-requested": { label: "Info requested", tone: "danger" },
  approved: { label: "Approved · to pay", tone: "info" },
  rejected: { label: "Rejected", tone: "danger" },
  paid: { label: "Paid · receipts due", tone: "warning" },
  "receipts-submitted": { label: "Receipts to check", tone: "info" },
  reconciled: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};
export const requisitionStatusLabel = (s: RequisitionStatus) => STATUS[s].label;

/** Requisition status as dot + word + colour. Used by My work and the requisitions list. */
export function RequisitionStatusChip({
  status,
}: {
  status: RequisitionStatus;
}) {
  return (
    <Chip tone={STATUS[status].tone} dot>
      {STATUS[status].label}
    </Chip>
  );
}

/** Compact lifecycle dots (Submitted → approvers → Paid → Receipts) with a label per step on hover and for screen readers. */
export function RequestProgress({
  steps,
  className,
}: {
  steps: (Omit<StepDot, "state"> & { state: StepDot["state"] | "skipped" })[];
  className?: string;
}) {
  const current = steps.find(
    (s) => s.state === "current" || s.state === "blocked",
  );
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <ol
          tabIndex={0}
          className={cn(
            "flex items-center rounded-full outline-offset-4",
            className,
          )}
          aria-label={`Progress: ${steps.filter((s) => s.state === "done").length} of ${steps.length} steps done${current ? `, now at ${current.label}` : ""}`}
        >
          {steps.map((s, i) => (
            <li key={i} className="flex items-center">
              {i > 0 ? (
                <span
                  aria-hidden
                  className={cn(
                    "h-0.5 w-3",
                    s.state === "done" || s.state === "current"
                      ? "bg-brand"
                      : "bg-line",
                  )}
                />
              ) : null}
              <span
                aria-hidden
                className={cn(
                  "block size-2.5 rounded-full border-2",
                  s.state === "done" && "border-brand bg-brand",
                  s.state === "current" &&
                    "border-brand bg-surface ring-2 ring-brand-ring",
                  s.state === "upcoming" && "border-line-strong bg-surface",
                  s.state === "blocked" && "border-danger bg-danger",
                  s.state === "skipped" &&
                    "border-dashed border-line-strong bg-surface",
                )}
              />
            </li>
          ))}
        </ol>
      </TooltipTrigger>
      <TooltipContent>
        <ul className="grid gap-0.5">
          {steps.map((s, i) => (
            <li key={i}>
              {s.state === "done"
                ? "✓"
                : s.state === "current"
                  ? "→"
                  : s.state === "blocked"
                    ? "✕"
                    : s.state === "skipped"
                      ? "–"
                      : "·"}{" "}
              {s.label}
              {s.state === "skipped" ? " (skipped)" : ""}
            </li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}
