"use client";

import {
  ArrowLeftRightIcon,
  BanknoteIcon,
  CheckCircle2Icon,
  CircleDotIcon,
  ClockIcon,
  LandmarkIcon,
  SmartphoneIcon,
  XCircleIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useMemo } from "react";
import { Chip } from "@/components/ui/chip";
import { LegendItem } from "@/components/ui/rows";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sparkline } from "@/components/ui/sparkline";
import type { Account, Bill } from "@/domain/finance";
import type { DepartmentId } from "@/domain/common";
import { financeApi, useQuery } from "@/data/api";
import type { DB } from "@/data/schema";
import type { InvoiceState } from "@/data/selectors/finance";
import {
  billView,
  type BudgetStatus,
  type TxStatus,
} from "@/data/selectors/finance-views";
import { formatCompactRWF, formatPercent, formatRWF } from "@/lib/format";
import { departments, type StatusTone } from "@/lib/tones";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";

/** Phone KPI strip: 2 compact columns. min-w-0 undoes KpiCard's 10rem value floor (kit). */
export const KPI_STRIP =
  "grid grid-cols-2 gap-2 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2";
/** Compact money + no sparkline on phones, full figures elsewhere. */
export function usePhoneMoney() {
  const phone = useIsMobile();
  return {
    phone,
    money: (n: number) => (phone ? formatCompactRWF(n) : formatRWF(n)),
    full: (n: number) => `${formatRWF(n)} RWF`,
  };
}

export const DEPT_OPTIONS: { value: DepartmentId; label: string }[] = (
  ["real-estate", "events", "ecommerce", "finance", "admin"] as const
).map((d) => ({ value: d, label: departments[d].label }));

/** Plain labelled select over value/label options. */
export function SimpleSelect<T extends string>({
  id,
  value,
  onChange,
  options,
  placeholder,
  className,
  disabled,
  "aria-label": ariaLabel,
  invalid,
}: {
  id?: string;
  value: T | "";
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; group?: string }[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  "aria-label"?: string;
  invalid?: boolean;
}) {
  const groups = [...new Set(options.map((o) => o.group ?? ""))];
  return (
    <Select
      value={value || undefined}
      onValueChange={(v) => onChange(v as T)}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        className={cn("w-full", className)}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
      >
        <SelectValue placeholder={placeholder ?? "Choose…"} />
      </SelectTrigger>
      <SelectContent>
        {groups.map((g) => (
          <SelectGroup key={g}>
            {g ? <SelectLabel>{g}</SelectLabel> : null}
            {options
              .filter((o) => (o.group ?? "") === g)
              .map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
          </SelectGroup>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Accounts, balances and the chart of accounts for labels and pickers (empty while loading). */
export function useFinanceRefs() {
  const q = useQuery(() => financeApi.getFinanceRefs(), []);
  return useMemo(() => {
    const rows = q.data?.rows ?? [];
    return {
      rows,
      accounts: rows.map((r) => r.account),
      ledgerAccounts: q.data?.ledgerAccounts ?? [],
      balanceOf: (id: string) => rows.find((r) => r.account.id === id)?.balance ?? 0,
    };
  }, [q.data]);
}

/** Ledger categories grouped Income / Expense (optionally only one side). */
export function categoryOptions(
  db: Pick<DB, "ledgerAccounts">,
  side?: "income" | "expense",
) {
  return db.ledgerAccounts
    .filter((l) =>
      side ? l.type === side : l.type === "income" || l.type === "expense",
    )
    .map((l) => ({
      value: l.code,
      label: l.name,
      group: l.type === "income" ? "Income" : "Expense",
    }));
}

const TX_STATUS: Record<
  TxStatus,
  { label: string; tone: StatusTone; icon: ReactNode }
> = {
  matched: {
    label: "Matched",
    tone: "success",
    icon: <CheckCircle2Icon className="size-3" />,
  },
  open: {
    label: "Open",
    tone: "warning",
    icon: <CircleDotIcon className="size-3" />,
  },
  transfer: {
    label: "Transfer",
    tone: "info",
    icon: <ArrowLeftRightIcon className="size-3" />,
  },
  booked: {
    label: "Booked",
    tone: "neutral",
    icon: <CheckCircle2Icon className="size-3" />,
  },
};
export const TxStatusChip = ({ status }: { status: TxStatus }) => (
  <Chip tone={TX_STATUS[status].tone}>
    {TX_STATUS[status].icon}
    {TX_STATUS[status].label}
  </Chip>
);

const INV_STATUS: Record<InvoiceState, { label: string; tone: StatusTone }> = {
  draft: { label: "Draft", tone: "neutral" },
  issued: { label: "Open", tone: "info" },
  overdue: { label: "Overdue", tone: "danger" },
  paid: { label: "Paid", tone: "success" },
  void: { label: "Void", tone: "neutral" },
};
export const InvoiceStatusChip = ({ state }: { state: InvoiceState }) => (
  <Chip tone={INV_STATUS[state].tone} dot>
    {INV_STATUS[state].label}
  </Chip>
);
export const invoiceStateLabel = (s: InvoiceState) => INV_STATUS[s].label;

const BILL_STATUS: Record<
  ReturnType<typeof billView>,
  { label: string; tone: StatusTone }
> = {
  "to-review": { label: "Review", tone: "warning" },
  awaiting: { label: "Waiting approval", tone: "info" },
  approved: { label: "Approved", tone: "success" },
  scheduled: { label: "Scheduled", tone: "brand" },
  paid: { label: "Paid", tone: "neutral" },
  rejected: { label: "Rejected", tone: "danger" },
};
export const BillStatusChip = ({ bill }: { bill: Bill }) => {
  const s = BILL_STATUS[billView(bill)];
  return (
    <Chip tone={s.tone} dot>
      {s.label}
    </Chip>
  );
};
export const billStatusLabel = (b: Bill) => BILL_STATUS[billView(b)].label;

export const BUDGET_STATUS_TONE: Record<BudgetStatus, StatusTone> = {
  "on-track": "success",
  warning: "warning",
  over: "danger",
};
export function BudgetStatusChip({
  status,
  used,
  remaining,
}: {
  status: BudgetStatus;
  used: number;
  remaining: number;
}) {
  const icon =
    status === "on-track" ? (
      <CheckCircle2Icon className="size-3" />
    ) : status === "over" ? (
      <XCircleIcon className="size-3" />
    ) : (
      <ClockIcon className="size-3" />
    );
  return (
    <Chip tone={BUDGET_STATUS_TONE[status]}>
      {icon}
      {status === "on-track"
        ? "On track"
        : status === "over"
          ? `Over by ${formatRWF(-remaining)}`
          : used >= 0.9
            ? `At ${formatPercent(used)}`
            : "Reached 80%"}
    </Chip>
  );
}

export function AccountIcon({
  kind,
  className,
}: {
  kind: Account["kind"];
  className?: string;
}) {
  const Icon =
    kind === "bank"
      ? LandmarkIcon
      : kind === "momo"
        ? SmartphoneIcon
        : BanknoteIcon;
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-lg bg-sunken text-ink-2",
        className,
      )}
    >
      <Icon className="size-[18px]" />
    </span>
  );
}

/** Cash per account with a total row (S38, S42). */
export function CashByAccountList({
  rows,
  total,
  footer,
}: {
  rows: { account: Account; balance: number; trend?: number[] }[];
  total: number;
  footer?: ReactNode;
}) {
  return (
    <div className="flex flex-col">
      <ul className="flex flex-col divide-y divide-divider">
        {rows.map(({ account: a, balance }) => (
          <li key={a.id}>
            <Link
              href={`/finance/accounts?account=${a.slug}`}
              className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-sunken focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <AccountIcon kind={a.kind} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">
                  {a.name}{" "}
                  <span className="text-ink-4">
                    {a.numberMasked.startsWith("••") ? a.numberMasked : ""}
                  </span>
                </span>
                <span className="block truncate text-xs text-ink-4">
                  {a.institution}
                </span>
              </span>
              {a.kind === "cash" ? <Chip tone="warning">Count due</Chip> : null}
              <span
                className={cn(
                  "text-sm font-semibold tabular-nums",
                  balance < 0 && "text-danger",
                )}
              >
                {formatRWF(balance)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-1 flex items-center justify-between border-t border-line pt-3">
        <span className="font-semibold">Total</span>
        <span className="font-semibold tabular-nums">
          {formatRWF(total, true)}
        </span>
      </div>
      {footer}
    </div>
  );
}

/** One horizontal bar split by department, with a legend (S38, S44). */
export function DepartmentSplitBar({
  segments,
  note,
}: {
  segments: { dept: DepartmentId; amount: number }[];
  note?: ReactNode;
}) {
  const total = segments.reduce((s, x) => s + Math.max(0, x.amount), 0);
  return (
    <div className="flex flex-col gap-2.5">
      <div
        className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-sunken"
        role="img"
        aria-label={segments
          .map((s) => `${departments[s.dept].label} ${formatRWF(s.amount)} RWF`)
          .join(", ")}
      >
        {total
          ? segments.map((s) => (
              <span
                key={s.dept}
                style={{
                  width: `${(Math.max(0, s.amount) / total) * 100}%`,
                  background: departments[s.dept].color,
                }}
              />
            ))
          : null}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1.5">
        {segments.map((s) => (
          <LegendItem
            key={s.dept}
            color={departments[s.dept].color}
            label={departments[s.dept].label}
            value={formatCompactRWF(s.amount)}
          />
        ))}
      </div>
      {note ? <p className="text-xs text-ink-4">{note}</p> : null}
    </div>
  );
}

/** Selectable account tile: balance, month-end trend, sync/count badge (S42). */
export function AccountCard({
  account,
  balance,
  trend,
  selected,
  onSelect,
}: {
  account: Account;
  balance: number;
  trend: number[];
  selected?: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`${account.name}, ${account.kind === "bank" ? "bank account" : account.kind === "momo" ? "mobile money" : "cash"}, balance ${formatRWF(balance)} RWF`}
      className={cn(
        "flex min-w-0 flex-col gap-2 rounded-card border bg-surface p-4 text-left shadow-xs transition-colors hover:border-line-strong focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:p-5",
        selected ? "border-brand ring-1 ring-brand" : "border-line",
      )}
    >
      <span className="flex items-center gap-2.5">
        <AccountIcon kind={account.kind} className="size-8" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">
          {account.name}{" "}
          <span className="text-ink-4">
            {account.numberMasked.startsWith("••") ? account.numberMasked : ""}
          </span>
        </span>
      </span>
      <span
        className={cn(
          "text-[clamp(1.125rem,2vw,1.5rem)] leading-tight font-semibold tabular-nums",
          balance < 0 && "text-danger",
        )}
      >
        {formatRWF(balance)}
      </span>
      <span className="flex items-end justify-between gap-2">
        {account.kind === "cash" ? (
          <Chip tone="warning">Count due</Chip>
        ) : (
          <Chip tone="success">Synced 08:10</Chip>
        )}
        <Sparkline data={trend} className="h-8 w-24" />
      </span>
    </button>
  );
}
