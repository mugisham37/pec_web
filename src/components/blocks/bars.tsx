"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlertCircleIcon, XIcon } from "lucide-react";
import { ConfirmDialog } from "@/components/blocks/overlays";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { DirtyGuard } from "@/hooks/use-dirty-form";
import { transition } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** Sticky bottom action bar for long forms: summary on the left, actions on the right. */
export function StickyFooterBar({
  children,
  summary,
  className,
}: {
  children: ReactNode;
  summary?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "sticky bottom-(--bottom-nav) z-10 -mx-4 mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8",
        "pb-[max(0.75rem,env(safe-area-inset-bottom))]",
        className,
      )}
    >
      <div className="text-sm text-ink-3">{summary}</div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

function FloatingBar({
  show,
  children,
}: {
  show: boolean;
  children: ReactNode;
}) {
  return (
    <AnimatePresence>
      {show ? (
        <motion.div
          role="region"
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={transition.base}
          className="fixed inset-x-3 bottom-[max(1rem,env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-2xl items-center gap-3 rounded-panel bg-ink px-4 py-3 text-sm text-white shadow-dialog"
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

/**
 * "You have unsaved changes · Discard · Save".
 * `floating` (default): dark pill at the bottom (wide editors).
 * `inline`: warning-soft bar stuck under the page header on md+ ("1 unsaved change · Phone number"),
 * a sticky footer above the safe area on phones.
 */
export function UnsavedChangesBar({
  show,
  onDiscard,
  onSave,
  saving,
  summary,
  variant = "floating",
  saveLabel = "Save changes",
}: {
  show: boolean;
  onDiscard: () => void;
  onSave: () => void;
  saving?: boolean;
  /** From `useDirtyForm().summary`. */
  summary?: string;
  variant?: "floating" | "inline";
  saveLabel?: string;
}) {
  if (variant === "inline") {
    const [count, fields] = (summary ?? "You have unsaved changes").split(" · ");
    return (
      <AnimatePresence initial={false}>
        {show ? (
          <motion.div
            role="region"
            aria-label="Unsaved changes"
            aria-live="polite"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={transition.base}
            className={cn(
              "z-30 flex flex-wrap items-center gap-x-3 gap-y-2 border-warning/25 bg-warning-soft text-sm",
              "max-md:fixed max-md:inset-x-0 max-md:bottom-(--bottom-nav) max-md:border-t max-md:px-4 max-md:pt-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))] max-md:shadow-raised",
              "md:sticky md:top-20 md:rounded-card md:border md:px-4 md:py-2.5",
            )}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2 text-warning">
              <AlertCircleIcon aria-hidden className="size-4 shrink-0" />
              <span className="truncate">
                <span className="font-semibold">{count}</span>
                {fields ? <span className="text-ink-3"> · {fields}</span> : null}
              </span>
            </span>
            <div className="flex gap-2 max-md:w-full [&>button]:max-md:h-11 [&>button]:max-md:flex-1">
              <Button size="sm" variant="outline" onClick={onDiscard} disabled={saving}>
                Discard
              </Button>
              <Button size="sm" loading={saving} onClick={onSave}>
                {saveLabel}
              </Button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    );
  }
  return (
    <FloatingBar show={show}>
      <span className="flex-1">{summary || "You have unsaved changes"}</span>
      <Button
        size="sm"
        variant="ghost"
        className="text-white hover:bg-white/10 hover:text-white"
        onClick={onDiscard}
      >
        Discard
      </Button>
      <Button size="sm" loading={saving} onClick={onSave}>
        {saveLabel}
      </Button>
    </FloatingBar>
  );
}

/** The "Discard changes?" confirm for a `useDirtyForm` page (same copy as a dirty SidePanel). */
export function DiscardChangesDialog({ guard }: { guard: DirtyGuard }) {
  return (
    <ConfirmDialog
      open={guard.open}
      onOpenChange={(o) => !o && guard.cancel()}
      title="Discard changes?"
      description="Your edits on this page haven't been saved."
      confirmLabel="Discard"
      danger
      onConfirm={guard.confirm}
    />
  );
}

/** "3 selected · Approve · Export · ×" when table rows are checked. */
export function BulkActionBar({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  children: ReactNode;
}) {
  return (
    <FloatingBar show={count > 0}>
      <span className="flex-1 font-medium tabular-nums">{count} selected</span>
      <div className="flex items-center gap-2 [&_button]:h-8">{children}</div>
      <button
        type="button"
        aria-label="Clear selection"
        onClick={onClear}
        className="rounded-full p-1 hover:bg-white/10"
      >
        <XIcon className="size-4" />
      </button>
    </FloatingBar>
  );
}
