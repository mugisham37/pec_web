"use client";

/**
 * One feedback system (plan §6). Success: past tense naming the thing.
 * Error: what failed + why + what to do. Undo for reversible actions, 10 s.
 */
import { toast } from "sonner";

const UNDO_MS = 10_000;

type ErrorOptions = { description?: string; retry?: () => void };

export const notify = {
  /** "Payment of 450,000 RWF recorded for Unit A-102". */
  success(message: string, description?: string) {
    return toast.success(message, { description });
  },
  /** "Couldn't record payment." + "MoMo timed out. Try again or record as cash." */
  error(message: string, opts: ErrorOptions = {}) {
    return toast.error(message, {
      description: opts.description,
      ...(opts.retry && { action: { label: "Try again", onClick: opts.retry } }),
    });
  },
  info(message: string, description?: string) {
    return toast.info(message, { description });
  },
  /** "Ceramic mug set is now below reorder point" + optional follow-up action. */
  warning(message: string, opts: { description?: string; action?: { label: string; onClick: () => void } } = {}) {
    return toast.warning(message, { description: opts.description, ...(opts.action && { action: opts.action }) });
  },
  /** "Sending 12 reminders…" → "12 reminders sent" or the error text. */
  promise<T>(p: Promise<T>, msg: { loading: string; success: string | ((v: T) => string); error: string | ((e: unknown) => string) }) {
    toast.promise(p, msg);
    return p;
  },
};

/** Success toast with an Undo button that stays 10 s. */
export function toastUndo(message: string, onUndo: () => void | Promise<unknown>, duration = UNDO_MS) {
  return toast.success(message, {
    duration,
    action: { label: "Undo", onClick: () => void onUndo() },
  });
}

/** Message of an unknown error, for toasts. */
export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong. Try again.";
}
