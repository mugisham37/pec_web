"use client";

import { format } from "date-fns";
import {
  BellIcon,
  CalendarIcon,
  CheckIcon,
  InfoIcon,
  LinkIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { useId, useState } from "react";
import { VerticalPath } from "@/components/blocks/timeline";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { DatePicker } from "@/components/ui/date-picker";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/money-field";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { addDays, addMonths, at } from "@/data/clock";
import { commission, rentSchedule } from "@/domain/rules";
import type { realEstateApi } from "@/data/api";
import { shortMonth } from "@/data/selectors";
import { formatDate, formatPercent, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";

export type LeaseTerms = {
  start: string;
  months: number;
  rent: number | null;
  rentReason: string;
  serviceCharge: number | null;
  frequency: realEstateApi.LeaseInput["frequency"];
  dueDay: number;
  deposit: number | null;
  lateFeeOn: boolean;
  lateFeePct: number;
  lateFeeDays: number;
  renewalReminderDays: number;
  notes: string;
};

export const defaultTerms = (
  start: string,
  listedRent: number,
): LeaseTerms => ({
  start,
  months: 12,
  rent: listedRent,
  rentReason: "",
  serviceCharge: null,
  frequency: "monthly",
  dueDay: 5,
  deposit: listedRent * 2,
  lateFeeOn: true,
  lateFeePct: 5,
  lateFeeDays: 10,
  renewalReminderDays: 60,
  notes: "",
});

export const leaseEnd = (t: Pick<LeaseTerms, "start" | "months">) =>
  addDays(addMonths(t.start, t.months), -1);

/** Terms → LeaseInput fields (without unit and tenant). */
export const termsToInput = (
  t: LeaseTerms,
): Omit<realEstateApi.LeaseInput, "unitId" | "tenantId"> => ({
  start: t.start,
  months: t.months,
  rent: t.rent ?? 0,
  serviceCharge: t.serviceCharge ?? undefined,
  frequency: t.frequency,
  dueDay: t.dueDay,
  deposit: t.deposit ?? 0,
  lateFee: t.lateFeeOn
    ? { bps: Math.round(t.lateFeePct * 100), afterDays: t.lateFeeDays }
    : undefined,
  renewalReminderDays: t.renewalReminderDays,
  notes: t.notes,
});

/** Client-side checks with the S12 wording; warnings never block. */
export function termsProblems(t: LeaseTerms, listedRent: number) {
  const errors: Partial<Record<keyof LeaseTerms, string>> = {};
  if (t.rent === null) errors.rent = "Enter the monthly rent.";
  else if (t.rent <= 0) errors.rent = "Rent must be more than 0 RWF.";
  else if (t.rent < listedRent && !t.rentReason.trim())
    errors.rentReason =
      "Say why the rent is below the listed price (kept in the audit log).";
  if (t.deposit === null) errors.deposit = "Enter the deposit (0 if none).";
  if (t.months < 1 || t.months > 120)
    errors.months = "Lease length must be 1 to 120 months.";
  if (t.lateFeeOn && (t.lateFeePct < 1 || t.lateFeePct > 20))
    errors.lateFeePct = "Late fee must be between 1% and 20%.";
  if (t.notes.length > 300) errors.notes = "Keep notes under 300 characters.";
  const warnings: Partial<Record<keyof LeaseTerms, string>> = {};
  const months = t.rent && t.deposit ? t.deposit / t.rent : 0;
  if (months > 3)
    warnings.deposit = `Deposit is usually 1–3 months. You entered ${Math.round(months * 10) / 10} months — continue?`;
  return { errors, warnings };
}

const DURATIONS = ["6", "12", "24", "custom"] as const;

/**
 * Lease terms: start, length, rent (locked to the listing until "Change price"), service
 * charge, frequency, due day, deposit, late fee, notes. Used by S12, renewals and lease edit.
 */
export function LeaseTermsForm({
  value,
  onChange,
  listedRent,
  showErrors,
}: {
  value: LeaseTerms;
  onChange: (v: LeaseTerms) => void;
  listedRent: number;
  /** Show errors before blur (after Continue was pressed). */
  showErrors?: boolean;
}) {
  const id = useId();
  const [priceOpen, setPriceOpen] = useState(value.rent !== listedRent);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const { errors, warnings } = termsProblems(value, listedRent);
  const err = (k: keyof LeaseTerms) =>
    showErrors || touched[k] ? errors[k] : undefined;
  const set = (patch: Partial<LeaseTerms>) => onChange({ ...value, ...patch });
  const duration = DURATIONS.includes(String(value.months) as never)
    ? (String(value.months) as (typeof DURATIONS)[number])
    : "custom";
  const [custom, setCustom] = useState(duration === "custom");
  const depositMonths =
    value.rent && value.deposit ? value.deposit / value.rent : 0;
  const blur = (k: string) => () => setTouched((t) => ({ ...t, [k]: true }));

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Start date" htmlFor={`${id}-start`} required>
          <DatePicker
            id={`${id}-start`}
            value={new Date(at(value.start, "12:00"))}
            onChange={(d) => d && set({ start: format(d, "yyyy-MM-dd") })}
          />
        </FormField>
        <FormField label="Duration" required error={err("months")}>
          <SegmentedControl
            aria-label="Lease duration"
            value={custom ? "custom" : duration}
            onChange={(v) => {
              setCustom(v === "custom");
              if (v !== "custom") set({ months: Number(v) });
            }}
            segments={[
              { value: "6", label: "6 mo" },
              { value: "12", label: "12 mo" },
              { value: "24", label: "24 mo" },
              { value: "custom", label: "Custom" },
            ]}
          />
          {custom ? (
            <div className="mt-2 flex items-center gap-2">
              <Input
                id={`${id}-months`}
                type="number"
                inputMode="numeric"
                min={1}
                max={120}
                className="w-24"
                value={value.months}
                onChange={(e) =>
                  set({
                    months: Math.max(0, Math.round(Number(e.target.value))),
                  })
                }
                onBlur={blur("months")}
                aria-label="Months"
              />
              <span className="text-sm text-ink-4">months</span>
            </div>
          ) : null}
        </FormField>
      </div>
      <div className="-mt-2 flex flex-wrap gap-2">
        <Chip tone="outline" className="[&_svg]:size-3.5">
          <CalendarIcon /> Ends {formatDate(leaseEnd(value), "medium")}
        </Chip>
        <Select
          value={String(value.renewalReminderDays)}
          onValueChange={(v) => set({ renewalReminderDays: Number(v) })}
        >
          <SelectTrigger
            size="sm"
            className="h-7 rounded-full text-xs"
            aria-label="Renewal reminder"
          >
            <BellIcon className="size-3.5" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[30, 60, 90].map((d) => (
              <SelectItem key={d} value={String(d)}>
                Renewal reminder {d} days before
              </SelectItem>
            ))}
            <SelectItem value="0">No renewal reminder</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
        <FormField
          label="Monthly rent"
          htmlFor={`${id}-rent`}
          required
          error={err("rent")}
          helper={
            priceOpen ? (
              value.rent !== null && value.rent !== listedRent ? (
                `Listed at ${formatRWF(listedRent, true)}`
              ) : undefined
            ) : (
              <span className="flex items-center gap-1">
                <LinkIcon className="size-3" /> From unit listing ·{" "}
                <Button
                  variant="link"
                  size="sm"
                  className="h-auto text-xs"
                  onClick={() => setPriceOpen(true)}
                >
                  Change price
                </Button>
              </span>
            )
          }
        >
          <MoneyField
            id={`${id}-rent`}
            value={value.rent}
            onChange={(rent) => set({ rent })}
            disabled={!priceOpen}
            aria-invalid={Boolean(err("rent"))}
          />
        </FormField>
        <label className="flex items-center gap-2 pt-7 text-sm">
          <Switch
            checked={value.serviceCharge !== null}
            onCheckedChange={(on) => set({ serviceCharge: on ? 0 : null })}
          />
          Service charge
        </label>
      </div>
      {priceOpen && value.rent !== null && value.rent < listedRent ? (
        <FormField
          label="Why is the rent below the listing?"
          htmlFor={`${id}-reason`}
          required
          error={err("rentReason")}
        >
          <Textarea
            id={`${id}-reason`}
            rows={2}
            maxLength={200}
            value={value.rentReason}
            onChange={(e) => set({ rentReason: e.target.value })}
            onBlur={blur("rentReason")}
          />
        </FormField>
      ) : null}
      {value.serviceCharge !== null ? (
        <FormField
          label="Service charge per month"
          htmlFor={`${id}-svc`}
          helper="Billed with the rent (security, cleaning, water for common areas)."
        >
          <MoneyField
            id={`${id}-svc`}
            value={value.serviceCharge}
            onChange={(serviceCharge) =>
              set({ serviceCharge: serviceCharge ?? 0 })
            }
          />
        </FormField>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Payment frequency" htmlFor={`${id}-freq`} required>
          <Select
            value={value.frequency}
            onValueChange={(v) =>
              set({ frequency: v as LeaseTerms["frequency"] })
            }
          >
            <SelectTrigger id={`${id}-freq`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="monthly">Monthly</SelectItem>
              <SelectItem value="quarterly">Quarterly</SelectItem>
              <SelectItem value="yearly">Yearly</SelectItem>
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Due day" htmlFor={`${id}-due`} required>
          <Select
            value={String(value.dueDay)}
            onValueChange={(v) => set({ dueDay: Number(v) })}
          >
            <SelectTrigger id={`${id}-due`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {d}
                  {d === 1 ? "st" : d === 2 ? "nd" : d === 3 ? "rd" : "th"} of
                  each {value.frequency === "monthly" ? "month" : "period"}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>

      <FormField
        label="Security deposit"
        htmlFor={`${id}-dep`}
        required
        error={err("deposit")}
        helper={
          warnings.deposit ? (
            <span className="text-warning">{warnings.deposit}</span>
          ) : undefined
        }
      >
        <MoneyField
          id={`${id}-dep`}
          value={value.deposit}
          onChange={(deposit) => set({ deposit })}
        />
        <div
          className="mt-2 flex flex-wrap gap-2"
          role="group"
          aria-label="Deposit in months of rent"
        >
          {[1, 2, 3].map((m) => {
            const on = Math.abs(depositMonths - m) < 0.001;
            return (
              <Button
                key={m}
                type="button"
                size="sm"
                variant={on ? "secondary" : "outline"}
                aria-pressed={on}
                onClick={() => set({ deposit: (value.rent ?? 0) * m })}
                className={cn(on && "bg-brand-tint text-brand-ink")}
              >
                {on ? <CheckIcon /> : null}
                {m} month{m === 1 ? "" : "s"}
              </Button>
            );
          })}
        </div>
      </FormField>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">
          Late fee <span className="font-normal text-ink-4">(optional)</span>
        </legend>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Switch
            checked={value.lateFeeOn}
            onCheckedChange={(lateFeeOn) => set({ lateFeeOn })}
            aria-label="Charge a late fee"
          />
          <Input
            type="number"
            inputMode="decimal"
            min={1}
            max={20}
            className="w-20"
            disabled={!value.lateFeeOn}
            value={value.lateFeePct}
            onChange={(e) => set({ lateFeePct: Number(e.target.value) })}
            onBlur={blur("lateFeePct")}
            aria-label="Late fee percent"
          />
          <span>% after</span>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={60}
            className="w-20"
            disabled={!value.lateFeeOn}
            value={value.lateFeeDays}
            onChange={(e) =>
              set({ lateFeeDays: Math.round(Number(e.target.value)) })
            }
            aria-label="Days after due date"
          />
          <span>days</span>
        </div>
        {err("lateFeePct") ? (
          <p className="text-xs text-danger">{err("lateFeePct")}</p>
        ) : (
          <p className="flex items-center gap-1 text-xs text-ink-4">
            <InfoIcon className="size-3.5" /> Added automatically to rent that
            is still unpaid.
          </p>
        )}
      </fieldset>

      <FormField
        label="Notes for this lease"
        htmlFor={`${id}-notes`}
        aside={<span className="tabular-nums">{value.notes.length}/300</span>}
        error={err("notes")}
      >
        <Textarea
          id={`${id}-notes`}
          rows={2}
          maxLength={300}
          placeholder="e.g. tenant may keep a small pet"
          value={value.notes}
          onChange={(e) => set({ notes: e.target.value })}
        />
      </FormField>
    </div>
  );
}

/**
 * Money at move-in, over the lease, PEC commission and the landlord's share, plus a timeline.
 * Move-in collects the deposit and the first period; the schedule then starts with the next one.
 */
export function LeaseSummaryAside({
  terms,
  commissionBps,
  landlordName,
  collectNow,
  compact,
}: {
  terms: LeaseTerms;
  commissionBps: number;
  landlordName?: string;
  collectNow: boolean;
  compact?: boolean;
}) {
  const rent = (terms.rent ?? 0) + (terms.serviceCharge ?? 0);
  const rows = terms.rent
    ? rentSchedule({
        start: terms.start,
        end: leaseEnd(terms),
        rent,
        frequency: terms.frequency,
        dueDay: terms.dueDay,
      })
    : [];
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const firstRent = rows[0]?.amount ?? 0;
  const deposit = terms.deposit ?? 0;
  const fee = commission(total, commissionBps);
  const reminder = terms.renewalReminderDays
    ? addDays(leaseEnd(terms), -terms.renewalReminderDays)
    : undefined;
  const firstDue = collectNow ? rows[1] : rows[0];
  // No unit/rent yet: show "—" instead of "0 × 0" sums.
  const none = !rows.length;
  const row = (label: React.ReactNode, amount: number, strong?: boolean) => (
    <div
      className={cn(
        "flex justify-between gap-3 text-[13px]",
        strong && "border-t border-line pt-2 text-sm font-semibold",
      )}
    >
      <span className={strong ? undefined : "text-ink-3"}>{label}</span>
      <span className="tabular-nums">
        {none && !amount ? "—" : formatRWF(amount)}
      </span>
    </div>
  );
  return (
    <div
      className={cn(
        "flex flex-col gap-5 rounded-card border border-line bg-subtle p-4",
        compact && "gap-4",
      )}
    >
      <section className="flex flex-col gap-2" aria-label="Due at move-in">
        <h3 className="text-xs font-semibold tracking-wide text-ink-4 uppercase">
          Due at move-in
        </h3>
        {row(
          `Deposit${terms.rent && deposit ? ` (${Math.round((deposit / terms.rent) * 10) / 10} months)` : ""}`,
          deposit,
        )}
        {row(
          `First ${terms.frequency === "monthly" ? "month" : "period"}${rows[0] ? ` (${shortMonth(rows[0].period).slice(0, 3)})` : ""}`,
          firstRent,
        )}
        {row("Total", deposit + firstRent, true)}
        <p className="text-xs text-ink-4">
          {collectNow
            ? "Collected at move-in."
            : "Invoiced to the tenant; collect any time."}
        </p>
      </section>
      <section className="flex flex-col gap-2" aria-label="Over the lease">
        <h3 className="text-xs font-semibold tracking-wide text-ink-4 uppercase">
          Over the lease
        </h3>
        {row(
          none
            ? "Rent schedule"
            : `${rows.length} × ${formatRWF(rows[0].amount)}`,
          total,
        )}
        <div className="flex justify-between gap-3 text-[13px]">
          <span className="flex items-center gap-1 text-ink-3">
            Commission
            {commissionBps
              ? ` (${formatPercent(commissionBps / 10_000, commissionBps % 100 ? 1 : 0)})`
              : ""}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Where the commission comes from"
                  className="text-ink-4"
                >
                  <InfoIcon className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>
                From {landlordName ?? "the landlord"}&apos;s management
                agreement ({formatPercent(commissionBps / 10_000)} of collected
                rent)
              </TooltipContent>
            </Tooltip>
          </span>
          <span className="tabular-nums">
            {none ? "—" : formatRWF(fee)}
          </span>
        </div>
        {row("Landlord receives (before expenses)", total - fee, true)}
      </section>
      <section aria-label="Timeline">
        <h3 className="mb-2 text-xs font-semibold tracking-wide text-ink-4 uppercase">
          Timeline
        </h3>
        <VerticalPath
          steps={[
            {
              label: `${formatDate(terms.start, "medium")} — Lease starts`,
              state: "done",
            },
            ...(firstDue
              ? [
                  {
                    label: `${formatDate(firstDue.dueDate, "medium")} — ${collectNow ? "Next" : "First"} rent due`,
                    state: "current" as const,
                  },
                ]
              : []),
            ...(reminder
              ? [
                  {
                    label: `${formatDate(reminder, "medium")} — Renewal reminder`,
                    state: "upcoming" as const,
                  },
                ]
              : []),
            {
              label: `${formatDate(leaseEnd(terms), "medium")} — Lease ends`,
              state: "upcoming",
            },
          ]}
        />
      </section>
      <p className="flex items-center gap-2 rounded-[10px] bg-success-tint px-3 py-2 text-xs text-success">
        <ShieldCheckIcon className="size-4 shrink-0" /> The rent schedule is
        created automatically.
      </p>
    </div>
  );
}
