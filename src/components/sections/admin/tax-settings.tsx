"use client";

import { useOrgDb } from "@/data/api/org-db";
import {
  CalendarClockIcon,
  LandmarkIcon,
  PercentIcon,
  ReceiptIcon,
  ScaleIcon,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useCan } from "@/components/auth/session";
import {
  DiscardChangesDialog,
  UnsavedChangesBar,
} from "@/components/blocks/bars";
import { Panel } from "@/components/blocks/cards";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { RateVersionTable, TaxBandsEditor } from "@/components/blocks/tax";
import { ErrorState } from "@/components/blocks/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { settingsApi, useQuery } from "@/data/api";
import { addDays, today } from "@/data/clock";
import { ratesAt, type TaxRateVersion } from "@/domain/payroll";
import { useDirtyForm } from "@/hooks/use-dirty-form";
import { errorText, toastUndo } from "@/lib/feedback";
import { formatDate } from "@/lib/format";
import type { TaxBand } from "@/lib/records-kit";
import { SettingsHeader, SettingsSkeleton } from "./settings-parts";

const RATE_KEYS = [
  "vat",
  "wht",
  "pensionEE",
  "pensionER",
  "maternityEE",
  "maternityER",
  "cbhi",
  "hazardsER",
  "latePenalty",
  "interestMonthly",
] as const;
type RateKey = (typeof RATE_KEYS)[number];
type Form = Record<RateKey, number> & {
  effectiveFrom: string;
  bands: TaxBand[];
};
const LABELS: Record<keyof Form, string> = {
  effectiveFrom: "Applies from",
  bands: "PAYE bands",
  vat: "VAT",
  wht: "WHT",
  pensionEE: "Pension (employee)",
  pensionER: "Pension (employer)",
  maternityEE: "Maternity (employee)",
  maternityER: "Maternity (employer)",
  cbhi: "CBHI",
  hazardsER: "Occupational hazards",
  latePenalty: "Late filing penalty",
  interestMonthly: "Late interest",
};
const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;
const toBands = (v: TaxRateVersion): TaxBand[] =>
  v.payeBands.map((b, i) => ({
    lower: i ? (v.payeBands[i - 1]!.upTo ?? 0) : 0,
    upper: b.upTo,
    rate: b.rate,
  }));
const nextMonth = () =>
  `${addDays(today().slice(0, 8) + "28", 7).slice(0, 8)}01`;
const toForm = (v: TaxRateVersion): Form =>
  ({
    ...Object.fromEntries(RATE_KEYS.map((k) => [k, v[k]])),
    effectiveFrom: nextMonth(),
    bands: toBands(v),
  }) as Form;

/** S61-a `/settings/taxes`: rates in force, scheduled versions, and (Finance) a new version from a future date. */
export function TaxSettingsPage() {
  const q = useQuery(() => settingsApi.listTaxRates(), []);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load tax rates"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <SettingsSkeleton panels={4} />;
  return <TaxSettings versions={q.data} />;
}

function PercentField({
  k,
  form,
  ro,
}: {
  k: RateKey;
  form: ReturnType<typeof useDirtyForm<Form>>;
  ro: boolean;
}) {
  const [text, setText] = useState(
    String(Math.round(form.values[k] * 1000) / 10),
  );
  return (
    <FormField label={LABELS[k]} htmlFor={`tx-${k}`}>
      <span className="relative block">
        <Input
          id={`tx-${k}`}
          inputMode="decimal"
          disabled={ro}
          value={ro ? String(Math.round(form.values[k] * 1000) / 10) : text}
          onChange={(e) => {
            const t = e.target.value.replace(/[^\d.]/g, "");
            setText(t);
            form.set(k, Math.min(100, Number(t) || 0) / 100);
          }}
          className="h-11 pr-7 tabular-nums md:h-9"
        />
        <span
          aria-hidden
          className="absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-ink-4"
        >
          %
        </span>
      </span>
    </FormField>
  );
}

function TaxSettings({ versions }: { versions: TaxRateVersion[] }) {
  const db = useOrgDb();
  const canEdit = useCan("settings.taxes", "edit");
  const ro = !canEdit;
  const current = ratesAt(versions, today());
  const form = useDirtyForm<Form>(toForm(current), LABELS);
  const [saving, setSaving] = useState(false);
  const [cancel, setCancel] = useState<TaxRateVersion>();
  const [formKey, setFormKey] = useState(0);
  const v = form.values;
  const who = (id?: string) => db.users.find((u) => u.id === id)?.name;
  const sorted = [...versions].sort((a, b) =>
    b.effectiveFrom.localeCompare(a.effectiveFrom),
  );
  const scheduled = sorted.filter((x) => x.effectiveFrom > today());

  const save = async () => {
    setSaving(true);
    try {
      const saved = await settingsApi.addTaxRateVersion({
        ...current,
        ...Object.fromEntries(RATE_KEYS.map((k) => [k, v[k]])),
        effectiveFrom: v.effectiveFrom,
        payeBands: v.bands.map((b) => ({ upTo: b.upper, rate: b.rate })),
        note: undefined,
      });
      form.commit(toForm(current));
      setFormKey((n) => n + 1);
      toastUndo(
        `New tax rates scheduled from ${formatDate(saved.effectiveFrom, "medium")}`,
        () => settingsApi.cancelTaxRateVersion(saved.id),
      );
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-24 md:pb-6">
      <SettingsHeader
        title="Taxes"
        description="Rates PEC uses for VAT, PAYE, RSSB and withholding. Each change starts on a date; past months keep the rates they were filed with."
        types={["tax-rates"]}
        module="settings.taxes"
      />
      {ro ? (
        <Callout tone="info">
          Only the Finance manager and the CEO can change tax rates. You can
          view them.
        </Callout>
      ) : null}
      {current.toConfirm?.length ? (
        <Callout tone="warning">
          {current.note ?? "Some rates still need checking."} These rates are
          legal numbers: check them against RRA and RSSB notices before filing.
        </Callout>
      ) : null}
      <UnsavedChangesBar
        variant="inline"
        show={form.dirty && canEdit}
        summary={form.summary}
        saving={saving}
        saveLabel="Schedule new rates"
        onDiscard={() => (form.reset(), setFormKey((n) => n + 1))}
        onSave={save}
      />
      <DiscardChangesDialog guard={form.guard} />

      <Panel title="Versions" icon={<CalendarClockIcon />}>
        <RateVersionTable
          className="shadow-none"
          versions={sorted.map((x, i) => ({
            id: x.id,
            effectiveFrom: x.effectiveFrom,
            effectiveTo:
              i > 0 ? addDays(sorted[i - 1]!.effectiveFrom, -1) : undefined,
            status:
              x.effectiveFrom > today()
                ? "scheduled"
                : x.id === current.id
                  ? "current"
                  : "past",
            summary: `VAT ${pct(x.vat)} · PAYE ${x.payeBands.length} bands, top ${pct(x.payeBands.at(-1)!.rate)} · Pension ${pct(x.pensionEE)} + ${pct(x.pensionER)} · WHT ${pct(x.wht)}`,
            changedBy: who(x.createdBy),
          }))}
        />
        {canEdit && scheduled.length ? (
          <div className="mt-3 flex flex-wrap gap-2">
            {scheduled.map((s) => (
              <Button
                key={s.id}
                variant="outline"
                size="sm"
                className="max-md:h-11"
                onClick={() => setCancel(s)}
              >
                Cancel change from {formatDate(s.effectiveFrom, "medium")}
              </Button>
            ))}
          </div>
        ) : null}
      </Panel>

      <div key={formKey} className="flex flex-col gap-5">
        {canEdit ? (
          <Panel title="New version" icon={<CalendarClockIcon />}>
            <div className="flex flex-col gap-2 md:flex-row md:items-end md:gap-4">
              <FormField
                label="Applies from"
                htmlFor="tx-from"
                required
                className="md:w-56"
              >
                <IsoDatePicker
                  id="tx-from"
                  value={v.effectiveFrom}
                  min={addDays(today(), 1)}
                  onChange={(d) => form.set("effectiveFrom", d)}
                  className="h-11 w-full md:h-9"
                />
              </FormField>
              <p className="pb-2 text-xs text-ink-4">
                Edit any rate below, then “Schedule new rates”. The current
                version stays until this date.
              </p>
            </div>
          </Panel>
        ) : null}

        <Panel
          title="PAYE bands (monthly)"
          icon={<ScaleIcon />}
          action={
            <Badge variant="neutral">
              In use since {formatDate(current.effectiveFrom, "medium")}
            </Badge>
          }
        >
          <TaxBandsEditor
            bands={v.bands}
            readOnly={ro}
            onChange={(bands) => form.set("bands", bands)}
          />
        </Panel>

        <div className="grid gap-5 xl:grid-cols-2">
          <Panel title="RSSB" icon={<LandmarkIcon />}>
            <div className="grid grid-cols-2 gap-4">
              {(
                [
                  "pensionEE",
                  "pensionER",
                  "maternityEE",
                  "maternityER",
                  "cbhi",
                  "hazardsER",
                ] as const
              ).map((k) => (
                <PercentField key={k} k={k} form={form} ro={ro} />
              ))}
            </div>
            <p className="mt-3 text-xs text-ink-4">
              CBHI is taken from net pay. Occupational hazards is paid by PEC
              only.
            </p>
          </Panel>
          <div className="flex flex-col gap-5">
            <Panel title="VAT & withholding" icon={<ReceiptIcon />}>
              <div className="grid grid-cols-2 gap-4">
                <PercentField k="vat" form={form} ro={ro} />
                <PercentField k="wht" form={form} ro={ro} />
              </div>
              <p className="mt-3 text-xs text-ink-4">
                VAT is filed monthly through EBM. WHT applies to service
                payments to suppliers.
              </p>
            </Panel>
            <Panel title="Late filing" icon={<PercentIcon />}>
              <div className="grid grid-cols-2 gap-4">
                <PercentField k="latePenalty" form={form} ro={ro} />
                <PercentField k="interestMonthly" form={form} ro={ro} />
              </div>
              <p className="mt-3 text-xs text-ink-4">
                Shown as an estimate on late returns. Never added to what you
                pay until RRA assesses it.
              </p>
            </Panel>
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={!!cancel}
        onOpenChange={(o) => !o && setCancel(undefined)}
        title="Cancel the scheduled rates?"
        description={
          cancel
            ? `The rates from ${formatDate(cancel.effectiveFrom, "medium")} won't start. The current rates stay in use.`
            : undefined
        }
        confirmLabel="Cancel change"
        danger
        onConfirm={async () => {
          if (!cancel) return;
          try {
            await settingsApi.cancelTaxRateVersion(cancel.id);
            toast.success("Scheduled rates cancelled");
          } catch (e) {
            toast.error(errorText(e));
          }
          setCancel(undefined);
        }}
      />
    </div>
  );
}
