import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  CheckIcon,
  CircleIcon,
  DownloadIcon,
  EyeIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { formatFileSize, formatRWF } from "@/lib/format";
import type { StatusTone } from "@/lib/tones";
import { toneTint } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { FileTypeIcon, InitialsSquare, PersonAvatar } from "./identity";
import { Money } from "./money";
import { Switch } from "./switch";

/* ---------------------------------------------------------------- money */

/** Inline stat (no card): label over value, optional delta/sub. Used in summary strips. */
export function StatTile({
  label,
  value,
  sub,
  tone,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: StatusTone;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0", className)}>
      <div className="text-[13px] text-ink-4">{label}</div>
      <div
        className={cn(
          "mt-0.5 text-2xl font-semibold tabular-nums text-ink",
          tone && toneTint[tone].split(" ")[1],
        )}
      >
        {value}
      </div>
      {sub ? <div className="mt-1 text-xs text-ink-4">{sub}</div> : null}
    </div>
  );
}

/** Label · amount, or label · old → new (booking previews, transfer "after" block). */
export function MoneyRow({
  label,
  amount,
  from,
  signed,
  hint,
  strong,
}: {
  label: ReactNode;
  amount: number;
  /** Previous value: renders "from → amount". */
  from?: number;
  signed?: boolean;
  hint?: ReactNode;
  strong?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4 py-1.5 text-sm",
        strong && "font-semibold",
      )}
    >
      <span className="min-w-0 text-ink-3">
        {label}
        {hint ? (
          <span className="ml-1.5 text-xs text-ink-5">{hint}</span>
        ) : null}
      </span>
      <span className="shrink-0 tabular-nums text-ink">
        {from !== undefined ? (
          <>
            <span className="text-ink-4">{formatRWF(from)}</span>
            <ArrowRightIcon
              className="mx-1 inline size-3.5 text-ink-5"
              aria-label="to"
            />
          </>
        ) : null}
        <Money amount={amount} signed={signed} />
      </span>
    </div>
  );
}

/** Bold total with top rule (double rule for final results like Net profit). */
export function TotalRow({
  label,
  amount,
  double,
  unit,
}: {
  label: ReactNode;
  amount: number;
  double?: boolean;
  unit?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-baseline justify-between gap-4 pt-2 text-[15px] font-semibold",
        double
          ? "mt-1 border-t-[3px] border-double border-line-strong"
          : "mt-1 border-t border-line",
      )}
    >
      <span>{label}</span>
      <Money amount={amount} unit={unit} negativeRed />
    </div>
  );
}

/** Label/value pair for detail panels and key terms. */
export function KeyValueRow({
  label,
  children,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[minmax(7rem,38%)_1fr] gap-3 py-2 text-sm",
        className,
      )}
    >
      <dt className="text-ink-4">{label}</dt>
      <dd className="min-w-0 text-ink">{children}</dd>
    </div>
  );
}

/* --------------------------------------------------------------- people */

export function PersonCell({
  name,
  meta,
  className,
}: {
  name: string;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <PersonAvatar name={name} />
      <div className="min-w-0">
        <div className="truncate text-sm font-medium text-ink">{name}</div>
        {meta ? (
          <div className="truncate text-xs text-ink-4">{meta}</div>
        ) : null}
      </div>
    </div>
  );
}

/** Supplier / party / company with initials square. */
export function PartyCell({
  name,
  meta,
  className,
}: {
  name: string;
  meta?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", className)}>
      <InitialsSquare name={name} />
      <div className="min-w-0">
        <div className="truncate text-sm font-medium text-ink">{name}</div>
        {meta ? (
          <div className="truncate font-mono text-xs text-ink-4">{meta}</div>
        ) : null}
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- checks */

const checkIcon: Record<"ok" | "warn" | "fail" | "info", ReactNode> = {
  ok: <CheckCircle2Icon className="size-[18px] text-success" />,
  warn: <AlertTriangleIcon className="size-[18px] text-warning" />,
  fail: <XCircleIcon className="size-[18px] text-danger" />,
  info: <CircleIcon className="size-[18px] text-ink-5" />,
};

/** ✓ / ⚠ / ✕ line in "Ready to decide?" / "Ready to file?" lists. */
export function CheckItem({
  state,
  children,
  action,
}: {
  state: keyof typeof checkIcon;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li className="flex items-start gap-2.5 py-1.5 text-sm">
      <span className="mt-px shrink-0">{checkIcon[state]}</span>
      <span className="min-w-0 flex-1 text-ink-2">
        {children}
        {action ? <span className="mt-0.5 block">{action}</span> : null}
      </span>
    </li>
  );
}

/** Can ✓ / can't ✕ line (role preview). */
export function PermissionItem({
  allowed,
  children,
}: {
  allowed: boolean;
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex items-start gap-2 py-1 text-sm",
        allowed ? "text-ink-2" : "text-ink-4",
      )}
    >
      {allowed ? (
        <CheckIcon className="mt-0.5 size-4 shrink-0 text-success" />
      ) : (
        <XIcon className="mt-0.5 size-4 shrink-0 text-ink-5" />
      )}
      {children}
    </li>
  );
}

/* ----------------------------------------------------------- dates/files */

/** "15 Jan" tile + text + days chip (tax deadlines, renewals). */
export function DateTile({
  date,
  title,
  meta,
  aside,
}: {
  date: Date;
  title: ReactNode;
  meta?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 py-2">
      <div className="grid w-12 shrink-0 place-items-center rounded-[10px] border border-line bg-surface py-1 leading-none">
        <span className="text-[10px] font-medium text-ink-4 uppercase">
          {date.toLocaleString("en-GB", {
            month: "short",
            timeZone: "Africa/Kigali",
          })}
        </span>
        <span className="mt-0.5 text-lg font-semibold text-ink tabular-nums">
          {date.toLocaleString("en-GB", {
            day: "numeric",
            timeZone: "Africa/Kigali",
          })}
        </span>
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-ink">{title}</div>
        {meta ? (
          <div className="truncate text-xs text-ink-4">{meta}</div>
        ) : null}
      </div>
      {aside}
    </div>
  );
}

export function FileRow({
  name,
  size,
  meta,
  onView,
  onDownload,
  aside,
}: {
  name: string;
  size?: number;
  meta?: ReactNode;
  onView?: () => void;
  onDownload?: () => void;
  aside?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 py-2">
      <FileTypeIcon name={name} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm text-ink">{name}</div>
        <div className="text-xs text-ink-4">
          {size !== undefined ? formatFileSize(size) : null}
          {size !== undefined && meta ? " · " : null}
          {meta}
        </div>
      </div>
      {aside}
      {onView ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`View ${name}`}
          onClick={onView}
        >
          <EyeIcon />
        </Button>
      ) : null}
      {onDownload ? (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Download ${name}`}
          onClick={onDownload}
        >
          <DownloadIcon />
        </Button>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------- settings */

export function ToggleRow({
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
  id,
}: {
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onCheckedChange: (v: boolean) => void;
  disabled?: boolean;
  id: string;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <label htmlFor={id} className="min-w-0">
        <div className="text-sm text-ink">{label}</div>
        {description ? (
          <div className="text-xs text-ink-4">{description}</div>
        ) : null}
      </label>
      <Switch
        id={id}
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
      />
    </div>
  );
}

/** Legend entry for charts and donuts: dot · label · value. */
export function LegendItem({
  color,
  label,
  value,
}: {
  color: string;
  label: ReactNode;
  value?: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2 text-[13px]">
      <span
        aria-hidden
        className="size-2.5 shrink-0 rounded-full"
        style={{ background: color }}
      />
      <span className="min-w-0 flex-1 truncate text-ink-3">{label}</span>
      {value !== undefined ? (
        <span className="font-medium text-ink tabular-nums">{value}</span>
      ) : null}
    </div>
  );
}

/** Cash count line: 5,000 × 52 = 260,000. */
export function DenominationRow({
  note,
  count,
  onCount,
}: {
  note: number;
  count: number;
  onCount?: (n: number) => void;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 py-1.5 text-sm tabular-nums">
      <span className="text-ink-3">{formatRWF(note)} ×</span>
      {onCount ? (
        <input
          inputMode="numeric"
          aria-label={`Count of ${formatRWF(note)} notes`}
          value={count}
          onChange={(e) =>
            onCount(Number(e.target.value.replace(/\D/g, "")) || 0)
          }
          className="h-8 w-16 rounded-[8px] border border-line px-2 text-right"
        />
      ) : (
        <span>{count}</span>
      )}
      <span className="text-right font-medium">{formatRWF(note * count)}</span>
    </div>
  );
}

/** Numbered circle + title used by long forms (1 What is it for? · 2 Items …). */
export function SectionHeading({
  step,
  title,
  aside,
}: {
  step?: number;
  title: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-center gap-3">
      {step !== undefined ? (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-[13px] font-semibold text-white">
          {step}
        </span>
      ) : null}
      <h2 className="flex-1 text-[17px] font-semibold">{title}</h2>
      {aside}
    </div>
  );
}
