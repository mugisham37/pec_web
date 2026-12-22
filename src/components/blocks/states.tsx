"use client";

import { motion } from "motion/react";
import {
  AlertTriangleIcon,
  CheckIcon,
  CopyIcon,
  FileQuestionIcon,
  InboxIcon,
  LockIcon,
  RefreshCwIcon,
  SearchIcon,
  WifiOffIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Banner, Callout } from "@/components/ui/feedback";
import { Kbd } from "@/components/ui/kbd";
import { StateIcon, type StateTone } from "@/components/ui/mobile";
import { Spinner } from "@/components/ui/spinner";
import { useOnline } from "@/hooks/use-online";
import { cn } from "@/lib/utils";

type StateProps = {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** The one primary action. */
  action?: ReactNode;
  /** At most one quieter action beside it. */
  secondary?: ReactNode;
  /** Mono support line: path, error id, who sets access. */
  meta?: ReactNode;
  /** page = centred in the content area (icon 48/56/64); panel = inside a card (default). */
  size?: "page" | "panel";
  className?: string;
};

/** One message, one action (S62). Phone: actions stack full width, primary first. */
export function StateBlock({
  icon,
  title,
  description,
  action,
  secondary,
  meta,
  size = "panel",
  className,
  tone = "brand",
}: StateProps & { tone?: StateTone }) {
  return (
    <Empty className={cn(size === "page" ? "py-16 md:py-20" : "py-12", className)}>
      <EmptyHeader>
        <EmptyMedia className="mb-3">
          <StateIcon tone={tone} size={size === "page" ? "lg" : "md"}>
            {icon}
          </StateIcon>
        </EmptyMedia>
        <EmptyTitle className={cn("font-semibold", size === "page" ? "text-lg" : "text-base")}>{title}</EmptyTitle>
        {description ? <EmptyDescription className="text-ink-3">{description}</EmptyDescription> : null}
      </EmptyHeader>
      {action || secondary ? (
        <EmptyContent className="w-full max-w-sm flex-col gap-2 sm:w-auto sm:max-w-none sm:flex-row sm:justify-center [&>*]:w-full sm:[&>*]:w-auto">
          {action}
          {secondary}
        </EmptyContent>
      ) : null}
      {meta ? (
        <p className="max-w-full font-mono text-xs text-balance [overflow-wrap:anywhere] text-ink-4 select-all">{meta}</p>
      ) : null}
    </Empty>
  );
}

/** Nothing here yet: icon, one line why, one primary action. */
export function EmptyState(p: StateProps) {
  return <StateBlock icon={p.icon ?? <InboxIcon />} {...p} />;
}

/** Filters or search hide everything. One quiet action: Clear filters. */
export function NoResultsState({
  what = "results",
  onClear,
  ...p
}: Partial<StateProps> & { what?: string; onClear?: () => void }) {
  return (
    <StateBlock
      tone="neutral"
      icon={p.icon ?? <SearchIcon />}
      title={p.title ?? `No ${what} match these filters`}
      description={p.description ?? "Try removing a filter."}
      action={
        p.action ??
        (onClear ? (
          <Button variant="outline" onClick={onClear}>
            Clear filters
          </Button>
        ) : null)
      }
      size={p.size}
      className={p.className}
    />
  );
}

/** 404: the link is old or the record moved. Nothing changed in their data. */
export function NotFoundState({
  path,
  homeHref = "/",
  onSearch,
  ...p
}: Partial<StateProps> & { path?: string; homeHref?: string; onSearch?: () => void }) {
  return (
    <StateBlock
      tone="brand"
      size={p.size ?? "page"}
      icon={p.icon ?? <FileQuestionIcon />}
      title={p.title ?? "We can't find that page"}
      description={p.description ?? "The link may be old or the record was moved. Nothing has changed in your data."}
      action={
        p.action ?? (
          <Button asChild>
            <Link href={homeHref}>Go to My work</Link>
          </Button>
        )
      }
      secondary={
        p.secondary ??
        (onSearch ? (
          <Button variant="outline" onClick={onSearch}>
            Search instead <Kbd className="max-sm:hidden">Ctrl K</Kbd>
          </Button>
        ) : null)
      }
      meta={p.meta ?? path}
      className={p.className}
    />
  );
}

export function ErrorState({
  onRetry,
  errorId,
  onCopy,
  retrying,
  failures = 0,
  supportName,
  ...p
}: Partial<StateProps> & {
  onRetry?: () => void;
  /** Shown as "Error ID …" so support can find it. */
  errorId?: string;
  /** "Copy error details" (secondary). */
  onCopy?: () => void;
  /** Spinner on Try again while the retry runs. */
  retrying?: boolean;
  /** Failed retries so far; from 2 on the copy says to share the error id. */
  failures?: number;
  supportName?: string;
}) {
  const still = failures >= 2;
  return (
    <StateBlock
      tone="danger"
      icon={p.icon ?? <AlertTriangleIcon />}
      title={p.title ?? "Something went wrong"}
      description={
        <span aria-live="polite">
          {p.description ?? "We couldn't load this. Your data is safe."}
          {still ? ` Still failing. Share the error ID with ${supportName ?? "your system admin"}.` : null}
        </span>
      }
      action={
        p.action ??
        (onRetry ? (
          <Button variant={onCopy || p.size === "page" ? "default" : "outline"} loading={retrying} onClick={onRetry}>
            {retrying ? null : <RefreshCwIcon />} Try again
          </Button>
        ) : null)
      }
      secondary={
        p.secondary ??
        (onCopy ? (
          <Button variant="outline" onClick={onCopy}>
            <CopyIcon /> Copy error details
          </Button>
        ) : null)
      }
      meta={p.meta ?? (errorId ? `Error ID ${errorId}` : undefined)}
      size={p.size}
      className={p.className}
    />
  );
}

export function NoAccess({
  owner,
  module,
  role,
  adminName,
  onRequest,
  requestedLabel,
  onBack,
  ...p
}: Partial<StateProps> & {
  /** Legacy: who to ask. */
  owner?: string;
  /** Module label, e.g. "Bank accounts": names the title. */
  module?: string;
  /** The user's role label, e.g. "Department Manager". */
  role?: string;
  /** Who sets access: "Access is set by your system admin · Eric Mugabo". */
  adminName?: string;
  /** "Ask for access" (primary). */
  onRequest?: () => void;
  /** Already asked: button shows this, disabled ("Requested · 2 h ago"). */
  requestedLabel?: string;
  onBack?: () => void;
}) {
  return (
    <StateBlock
      tone="neutral"
      icon={p.icon ?? <LockIcon />}
      title={p.title ?? (module ? `You don't have access to ${module}` : "You don't have access to this")}
      description={
        p.description ??
        [
          role ? `Your role, ${role}, can't open ${module ?? "this"}.` : null,
          owner ? `Ask ${owner} to give you access.` : onRequest ? null : "Ask an admin to give you access.",
        ]
          .filter(Boolean)
          .join(" ")
      }
      action={
        p.action ??
        (onRequest || requestedLabel ? (
          <Button disabled={!!requestedLabel} onClick={onRequest}>
            {requestedLabel ?? "Ask for access"}
          </Button>
        ) : null)
      }
      secondary={
        p.secondary ??
        (onBack ? (
          <Button variant="outline" onClick={onBack}>
            Back
          </Button>
        ) : null)
      }
      meta={p.meta ?? (adminName ? `Access is set by your system admin · ${adminName}` : undefined)}
      size={p.size}
      className={p.className}
    />
  );
}

/** Whole page that can't work offline. For app-wide notice use OfflineBanner. */
export function OfflineState(p: Partial<StateProps>) {
  return (
    <StateBlock
      tone="neutral"
      icon={p.icon ?? <WifiOffIcon />}
      title={p.title ?? "You're offline"}
      description={p.description ?? "Changes are saved on this device and sent when you're back online."}
      action={p.action}
      size={p.size}
      className={p.className}
    />
  );
}

/**
 * App-wide strip under the top bar while offline (reads `useOnline`; pass `offline` to force in demos).
 * Sticky and compact on phone. "Send now" is disabled until the connection is back.
 */
export function OfflineBanner({
  offline,
  queued = 0,
  onSendNow,
  className,
}: {
  offline?: boolean;
  /** Changes waiting to send. */
  queued?: number;
  onSendNow?: () => void;
  className?: string;
}) {
  const online = useOnline();
  const isOff = offline ?? !online;
  if (!isOff) return null;
  return (
    <Banner
      tone="warning"
      className={cn("sticky top-0 z-20 rounded-none border-x-0 border-t-0 px-4 py-2 sm:rounded-[12px] sm:border", className)}
      action={
        onSendNow ? (
          <Button size="sm" variant="outline" disabled className="max-sm:hidden" title="Connect to send">
            Send now
          </Button>
        ) : undefined
      }
    >
      <span className="font-medium">You&apos;re offline.</span>{" "}
      <span className="max-sm:hidden">Changes are saved on this device and sent when you&apos;re back.</span>
      <span className="sm:hidden">Changes saved on this device.</span>
      {queued > 0 ? (
        <span className="text-ink-3"> · {queued} waiting to send</span>
      ) : null}
    </Banner>
  );
}

/** Inline note inside a panel/form: what can't be done offline right here. */
export function OfflineNote({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <Callout tone="warning" className={className}>
      <span className="sr-only">Offline. </span>
      {children ?? "You're offline. This will be sent when you're back."}
    </Callout>
  );
}

/** Long-running job (import, report, payroll run). */
export function ProcessingState({
  title,
  description,
  progress,
}: {
  title: ReactNode;
  description?: ReactNode;
  progress?: ReactNode;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center gap-3 py-12 text-center"
    >
      <Spinner className="size-8 text-brand-ink" />
      <div className="text-base font-semibold">{title}</div>
      {description ? (
        <p className="max-w-sm text-sm text-ink-4">{description}</p>
      ) : null}
      {progress ? <div className="w-full max-w-sm">{progress}</div> : null}
    </div>
  );
}

/** Done screen after a payment/submit: animated check, headline, receipt lines, next actions. */
export function SuccessReceipt({
  title,
  description,
  children,
  actions,
}: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div
      role="status"
      className="flex flex-col items-center gap-4 py-8 text-center"
    >
      <motion.span
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", duration: 0.45, bounce: 0.3 }}
        className="grid size-16 place-items-center rounded-full bg-success-tint text-success"
      >
        <CheckIcon className="size-8" strokeWidth={2.5} />
      </motion.span>
      <div>
        <h2 className="text-xl font-semibold">{title}</h2>
        {description ? (
          <p className="mt-1 text-sm text-ink-4">{description}</p>
        ) : null}
      </div>
      {children ? (
        <div className="w-full max-w-sm rounded-card border border-line bg-subtle p-4 text-left">
          {children}
        </div>
      ) : null}
      {actions ? (
        <div className="flex flex-wrap justify-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
