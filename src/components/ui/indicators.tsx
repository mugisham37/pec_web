import {
  AlertTriangleIcon,
  CheckIcon,
  CircleCheckIcon,
  CircleXIcon,
  LockIcon,
  MinusIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  XIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { type Department, type StatusTone, toneBg, toneTint } from "@/lib/tones";
import type { ReactNode } from "react";
import { formatDelta } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Status / legend / unread dot. */
export function Dot({
  tone = "brand",
  className,
}: {
  tone?: StatusTone;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        toneBg[tone],
        className,
      )}
    />
  );
}

/** Red number badge (sidebar, bell). Hidden when 0. */
export function CountBadge({
  count,
  tone = "danger",
  className,
}: {
  count: number;
  tone?: StatusTone;
  className?: string;
}) {
  if (count <= 0) return null;
  return (
    <span
      className={cn(
        "inline-grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-semibold text-white tabular-nums",
        toneBg[tone],
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

/** ▲ +12% / ▼ −4%. `goodWhenUp=false` for costs: rising expenses are amber. */
export function DeltaChip({
  value,
  goodWhenUp = true,
  suffix,
  digits,
}: {
  value: number;
  goodWhenUp?: boolean;
  suffix?: string;
  digits?: number;
}) {
  const up = value >= 0;
  const flat = Number(Math.abs(value * 100).toFixed(digits ?? 0)) === 0;
  const tone: StatusTone = flat ? "neutral" : up === goodWhenUp ? "success" : "warning";
  const Icon = flat ? null : up ? TrendingUpIcon : TrendingDownIcon;
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-xs font-medium",
        toneTint[tone],
      )}
    >
      {Icon ? <Icon className="size-3" aria-hidden /> : null}
      {formatDelta(value, digits)}
      {suffix ? <span className="font-normal opacity-80">{suffix}</span> : null}
    </span>
  );
}

export type CircleState = "done" | "progress" | "todo" | "blocked" | "locked" | "skipped";

/** Checklist status circle (S47). */
export function StatusCircle({
  state,
  className,
}: {
  state: CircleState;
  className?: string;
}) {
  const base = "grid size-5 shrink-0 place-items-center rounded-full";
  const label = {
    done: "Done",
    progress: "In progress",
    todo: "Not started",
    blocked: "Blocked",
    locked: "Locked",
    skipped: "Skipped",
  }[state];
  return (
    <span
      role="img"
      aria-label={label}
      className={cn(base, className, {
        "bg-success text-white": state === "done",
        "bg-[conic-gradient(var(--info)_50%,var(--info-tint)_0)]":
          state === "progress",
        "border-[1.5px] border-line-strong": state === "todo",
        "bg-danger text-white": state === "blocked",
        "text-ink-4": state === "locked",
        "border-[1.5px] border-dashed border-line-strong bg-subtle text-ink-4": state === "skipped",
      })}
    >
      {state === "done" ? (
        <CheckIcon className="size-3" strokeWidth={3} />
      ) : null}
      {state === "blocked" ? (
        <XIcon className="size-3" strokeWidth={3} />
      ) : null}
      {state === "locked" ? <LockIcon className="size-4" /> : null}
      {state === "skipped" ? <MinusIcon className="size-3" strokeWidth={3} /> : null}
    </span>
  );
}

/** "auto" (read by PEC) or "96% match" tags. */
export function ConfidenceTag({ value }: { value?: number }) {
  return (
    <span className="rounded-full bg-neutral-tint px-1.5 py-px text-[10px] font-medium text-ink-4">
      {value === undefined ? "auto" : `${Math.round(value * 100)}% match`}
    </span>
  );
}

/* ------------------------------------------------------------ Q0 atoms */

export type StatusDotTone = "success" | "warning" | "danger" | "neutral" | "live";

const dotTone: Record<StatusDotTone, string> = {
  success: "bg-success",
  warning: "bg-warning-fill",
  danger: "bg-danger",
  neutral: "bg-ink-5",
  live: "bg-success",
};

/**
 * Dot + word ("● Active", "● Live"). Colour never carries meaning alone: pass `label`, or an
 * `aria-label` via `srLabel` when the word sits elsewhere. `live` pulses (not under reduced motion).
 */
export function StatusDot({
  tone = "neutral",
  label,
  srLabel,
  className,
}: {
  tone?: StatusDotTone;
  label?: ReactNode;
  srLabel?: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-[13px] text-ink-2",
        className,
      )}
    >
      <span
        aria-hidden
        className="relative inline-flex size-2 shrink-0"
      >
        {tone === "live" ? (
          <span className="absolute inset-0 rounded-full bg-success opacity-60 motion-safe:animate-ping" />
        ) : null}
        <span className={cn("relative size-2 rounded-full", dotTone[tone])} />
      </span>
      {label ?? (srLabel ? <span className="sr-only">{srLabel}</span> : null)}
    </span>
  );
}

export type RiskLevel = "high" | "medium" | "low";

const riskVariant = { high: "danger", medium: "warning", low: "neutral" } as const;
const riskDot = { high: "bg-danger", medium: "bg-warning-fill", low: "bg-ink-5" } as const;

/** "● High" / "● Medium" / "● Low" (audit log). `long` adds "risk". */
export function RiskBadge({
  level,
  long,
  className,
}: {
  level: RiskLevel;
  long?: boolean;
  className?: string;
}) {
  const word = level[0]!.toUpperCase() + level.slice(1);
  return (
    <Badge variant={riskVariant[level]} className={className}>
      <span aria-hidden className={cn("size-1.5 rounded-full", riskDot[level])} />
      {long ? `${word} risk` : word}
      {long ? null : <span className="sr-only"> risk</span>}
    </Badge>
  );
}

/** Modules seen in records: the six departments plus app areas. */
export type ModuleKey = Department | "operations" | "settings" | "security" | "people";

const moduleMeta: Record<
  Exclude<ModuleKey, Department>,
  { label: string; variant: "info" | "neutral" | "brand" }
> = {
  operations: { label: "Operations", variant: "info" },
  settings: { label: "Settings", variant: "neutral" },
  security: { label: "Security", variant: "neutral" },
  people: { label: "People", variant: "brand" },
};
const deptLabel: Record<Department, string> = {
  "real-estate": "Real estate",
  events: "Events",
  ecommerce: "E-commerce",
  finance: "Finance",
  admin: "Admin",
  tax: "Tax",
};

/** Module chip coloured by department tone (Finance green, Real estate blue…). Security gets a lock. */
export function ModuleBadge({
  module,
  label,
  className,
}: {
  module: ModuleKey;
  label?: string;
  className?: string;
}) {
  const dept = module in deptLabel ? (module as Department) : null;
  const meta = dept ? null : moduleMeta[module as Exclude<ModuleKey, Department>];
  return (
    <Badge variant={dept ?? meta!.variant} className={className}>
      {module === "security" ? <LockIcon aria-hidden /> : null}
      {label ?? (dept ? deptLabel[dept] : meta!.label)}
    </Badge>
  );
}

export type IssueKind = "error" | "warning" | "fixed";

const issueMeta = {
  error: { variant: "danger", Icon: CircleXIcon, word: "Error" },
  warning: { variant: "warning", Icon: AlertTriangleIcon, word: "Warning" },
  fixed: { variant: "success", Icon: CircleCheckIcon, word: "Fixed" },
} as const;

/** Import row status: icon + message + colour ("✕ Unit not found"). Message defaults to the kind. */
export function IssueChip({
  kind,
  children,
  className,
}: {
  kind: IssueKind;
  children?: ReactNode;
  className?: string;
}) {
  const m = issueMeta[kind];
  return (
    <Badge
      variant={m.variant}
      className={cn("h-auto min-h-[22px] max-w-full whitespace-normal text-left", className)}
    >
      <m.Icon aria-hidden />
      {children ? (
        <>
          <span className="sr-only">{m.word}: </span>
          {children}
        </>
      ) : (
        m.word
      )}
    </Badge>
  );
}
