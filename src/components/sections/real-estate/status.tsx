"use client";

import {
  AlarmClockIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  CircleDashedIcon,
  CircleDotIcon,
  ClockIcon,
  FileEditIcon,
  HourglassIcon,
  KeyRoundIcon,
  LockIcon,
  LogOutIcon,
  RefreshCwIcon,
  WrenchIcon,
  XCircleIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Chip } from "@/components/ui/chip";
import { ProgressBar } from "@/components/ui/progress-bar";
import { daysBetween, today } from "@/data/clock";
import type { TenancyStatus, UnitStatus } from "@/data/selectors";
import type { Lease } from "@/domain/real-estate";
import { formatDate } from "@/lib/format";
import type { StatusTone } from "@/lib/tones";

/** Unit tenancy status: tone, icon and word (never colour alone). */
export const UNIT_STATUS: Record<UnitStatus, { label: string; tone: StatusTone; icon: ReactNode; color: string }> = {
  occupied: { label: "Occupied", tone: "brand", icon: <KeyRoundIcon />, color: "var(--viz-1)" },
  vacant: { label: "Vacant", tone: "success", icon: <CircleDashedIcon />, color: "var(--success)" },
  reserved: { label: "Reserved", tone: "info", icon: <LockIcon />, color: "var(--info)" },
  maintenance: { label: "Maintenance", tone: "warning", icon: <WrenchIcon />, color: "var(--warning-fill)" },
};

export function UnitStatusChip({ status }: { status: UnitStatus }) {
  const s = UNIT_STATUS[status];
  return (
    <Chip tone={s.tone} className="[&_svg]:size-3">
      {s.icon}
      {s.label}
    </Chip>
  );
}

/** Aging tone: 1–15 days warning, 16–30 orange (brand), over 30 danger. */
export function agingTone(days: number): StatusTone {
  return days > 30 ? "danger" : days > 15 ? "brand" : "warning";
}

export function DaysOverdueChip({ days }: { days: number }) {
  return (
    <Chip tone={agingTone(days)} className="tabular-nums [&_svg]:size-3">
      <ClockIcon />
      {days} day{days === 1 ? "" : "s"}
    </Chip>
  );
}

export type LeaseState = "draft" | "upcoming" | "active" | "ending" | "ended" | "terminated";

/** Derived lease state as of today: upcoming before start, ending within 60 days of the end. */
export function leaseState(lease: Pick<Lease, "status" | "start" | "end">, asOf = today()): LeaseState {
  if (lease.status === "draft" || lease.status === "terminated") return lease.status;
  if (lease.status === "ended" || lease.end < asOf) return "ended";
  if (lease.start > asOf) return "upcoming";
  return daysBetween(asOf, lease.end) <= 60 ? "ending" : "active";
}

const LEASE_STATE: Record<LeaseState, { label: string; tone: StatusTone; icon: ReactNode }> = {
  draft: { label: "Draft", tone: "neutral", icon: <FileEditIcon /> },
  upcoming: { label: "Starts soon", tone: "info", icon: <HourglassIcon /> },
  active: { label: "Active", tone: "success", icon: <CheckCircle2Icon /> },
  ending: { label: "Ending soon", tone: "warning", icon: <AlarmClockIcon /> },
  ended: { label: "Ended", tone: "neutral", icon: <CircleDotIcon /> },
  terminated: { label: "Terminated", tone: "danger", icon: <XCircleIcon /> },
};

export function LeaseStatusBadge({ lease }: { lease: Pick<Lease, "status" | "start" | "end"> }) {
  const s = LEASE_STATE[leaseState(lease)];
  return (
    <Chip tone={s.tone} className="[&_svg]:size-3">
      {s.icon}
      {s.label}
    </Chip>
  );
}

/** "Month 8 of 12" with a bar and the end date. */
export function LeaseProgressCell({ lease }: { lease: Pick<Lease, "start" | "end"> }) {
  const asOf = today();
  const total = Math.max(1, daysBetween(lease.start, lease.end) + 1);
  const done = Math.min(total, Math.max(0, daysBetween(lease.start, asOf) + 1));
  const months = Math.max(1, Math.round(total / 30.44));
  const month = Math.min(months, Math.max(0, Math.ceil(done / 30.44)));
  const left = daysBetween(asOf, lease.end);
  return (
    <div className="flex min-w-36 flex-col gap-1">
      <div className="flex justify-between gap-2 text-xs text-ink-4">
        <span className="tabular-nums">{lease.start > asOf ? `Starts ${formatDate(lease.start)}` : `Month ${month} of ${months}`}</span>
        <span className={left <= 60 && left >= 0 ? "font-medium text-warning" : undefined}>Ends {formatDate(lease.end, "medium")}</span>
      </div>
      <ProgressBar value={done / total} tone={left <= 60 ? "warning" : "brand"} label={`Lease ${Math.round((done / total) * 100)}% through`} />
    </div>
  );
}

/** Occupancy tone rule (S09 §8): ≥95% success, 80–94% neutral, under 80% warning. */
export const occupancyTone = (rate: number): StatusTone => (rate >= 0.95 ? "success" : rate >= 0.8 ? "brand" : "warning");

/** S14 lease row standing (arrears win over the calendar). */
export const TENANCY: Record<TenancyStatus, { label: string; tone: StatusTone; icon: ReactNode }> = {
  overdue: { label: "Overdue", tone: "danger", icon: <CircleAlertIcon /> },
  partial: { label: "Partly paid", tone: "warning", icon: <CircleDotIcon /> },
  upcoming: { label: "Starts soon", tone: "info", icon: <HourglassIcon /> },
  notice: { label: "Notice given", tone: "neutral", icon: <LogOutIcon /> },
  ending: { label: "Ending soon", tone: "warning", icon: <AlarmClockIcon /> },
  renewed: { label: "Renewed", tone: "info", icon: <RefreshCwIcon /> },
  active: { label: "Active", tone: "success", icon: <CheckCircle2Icon /> },
  ended: { label: "Ended", tone: "neutral", icon: <CircleDashedIcon /> },
};

export function TenancyChip({ status }: { status: TenancyStatus }) {
  const s = TENANCY[status];
  return (
    <Chip tone={s.tone} className="[&_svg]:size-3">
      {s.icon}
      {s.label}
    </Chip>
  );
}

/** "12 Jan 2026 → 11 Jan 2027" over a bar and "69 days left" / "Starts in 11 days" / "Ended". */
export function LeasePeriodCell({ lease }: { lease: Pick<Lease, "start" | "end"> }) {
  const asOf = today();
  const total = Math.max(1, daysBetween(lease.start, lease.end) + 1);
  const done = Math.min(total, Math.max(0, daysBetween(lease.start, asOf) + 1));
  const left = daysBetween(asOf, lease.end);
  const text = lease.start > asOf ? `Starts in ${daysBetween(asOf, lease.start)} days` : left < 0 ? "Ended" : `${left} day${left === 1 ? "" : "s"} left`;
  return (
    <div className="flex min-w-40 flex-col gap-1">
      <span className="text-xs whitespace-nowrap text-ink-3 tabular-nums">
        {formatDate(lease.start, "medium")} → {formatDate(lease.end, "medium")}
      </span>
      <ProgressBar value={done / total} tone={left < 0 ? "neutral" : left <= 60 ? "warning" : "brand"} label={`${text}, ${Math.round((done / total) * 100)}% of the lease`} />
      <span className={`text-xs tabular-nums ${left >= 0 && left <= 60 ? "font-medium text-warning" : "text-ink-4"}`}>{text}</span>
    </div>
  );
}
