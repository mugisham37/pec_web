"use client";

import { useOrgDb } from "@/data/api/org-db";
import { Building2Icon, MapPinIcon, SlidersHorizontalIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useCan } from "@/components/auth/session";
import {
  DiscardChangesDialog,
  UnsavedChangesBar,
} from "@/components/blocks/bars";
import { Panel } from "@/components/blocks/cards";
import { ConfirmDialog } from "@/components/blocks/overlays";
import {
  LogoUploader,
  VerifiedField,
  type VerifyStatus,
} from "@/components/blocks/settings";
import { ErrorState } from "@/components/blocks/states";
import { Callout } from "@/components/ui/feedback";
import { LockedInput } from "@/components/ui/field-state";
import { FormField } from "@/components/ui/form-field";
import { Switch } from "@/components/ui/switch";
import { settingsApi, useQuery } from "@/data/api";
import type { CompanyProfileInput } from "@/data/api/settings";
import { today } from "@/data/clock";
import { formatDocNumber } from "@/domain/settings";
import { invoiceTotals } from "@/domain/rules";
import type { Company } from "@/domain/index";
import { useDirtyForm } from "@/hooks/use-dirty-form";
import { errorText } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import {
  ChangedInput,
  SettingsHeader,
  SettingsSkeleton,
} from "./settings-parts";

const LABELS: Record<keyof Form, string> = {
  legalName: "Legal name",
  tradingName: "Trading name",
  tin: "TIN",
  rdbCode: "Company code",
  vatRegistered: "VAT registered",
  email: "Email",
  phone: "Phone",
  address: "Address",
  logo: "Logo",
};
type Form = {
  [K in keyof CompanyProfileInput]-?: NonNullable<CompanyProfileInput[K]>;
} & { logo: string };

const toForm = (c: Company): Form => ({
  legalName: c.legalName ?? c.name,
  tradingName: c.tradingName ?? "",
  tin: c.tin,
  rdbCode: c.rdbCode ?? "",
  vatRegistered: !!c.vatRegistered,
  email: c.email ?? "",
  phone: c.phone ?? "",
  address: c.address,
  logo: c.logo ?? "",
});
const spacedTin = (t: string) =>
  t.replace(/\s/g, "").replace(/^(\d{3})(\d{3})(\d{3})$/, "$1 $2 $3");

/** S57 `/settings/company`: identity, contact, defaults and a live "On documents" preview. */
export function CompanyProfile() {
  const q = useQuery(() => settingsApi.getCompany(), []);
  if (q.error && !q.data)
    return (
      <ErrorState
        title="Couldn't load the company profile"
        description={errorText(q.error)}
        onRetry={q.retry}
      />
    );
  if (!q.data) return <SettingsSkeleton />;
  return <CompanyForm company={q.data} />;
}

function CompanyForm({ company }: { company: Company }) {
  const canEdit = useCan("settings.company", "edit");
  const db = useOrgDb();
  const form = useDirtyForm<Form>(toForm(company), LABELS);
  const v = form.values;
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tinStatus, setTinStatus] = useState<VerifyStatus>("verified");
  const [vatOff, setVatOff] = useState(false);
  const errors = tried ? settingsApi.companyErrors(v) : {};
  const ro = !canEdit;

  const checkTin = async () => {
    if (!/^\d{9}$/.test(v.tin.replace(/\s/g, ""))) return setTinStatus("idle");
    setTinStatus("checking");
    const ok = await settingsApi.verifyTin(v.tin).catch(() => false);
    setTinStatus(ok ? "verified" : "failed");
  };

  const save = async () => {
    setTried(true);
    const first = Object.values(settingsApi.companyErrors(v))[0];
    if (first)
      return toast.error(
        `Couldn't save — ${first.charAt(0).toLowerCase()}${first.slice(1)}`,
      );
    setSaving(true);
    try {
      const next = await settingsApi.saveCompanyProfile({
        ...v,
        tin: v.tin.replace(/\s/g, ""),
        logo: v.logo || undefined,
      });
      const tinChanged = form.isChanged("tin");
      form.commit(toForm(next));
      setTried(false);
      toast.success("Company profile saved");
      if (tinChanged)
        toast.warning(
          `TIN changed — new invoices will use ${spacedTin(next.tin)}`,
        );
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setSaving(false);
    }
  };

  const readLogo = (f: File | null) => {
    if (!f) return form.set("logo", "");
    const r = new FileReader();
    r.onload = () => form.set("logo", String(r.result));
    r.readAsDataURL(f);
  };

  const field = (
    k: "legalName" | "tradingName" | "rdbCode" | "email" | "phone" | "address",
    extra: {
      required?: boolean;
      inputMode?: "email" | "tel";
      placeholder?: string;
      autoComplete?: string;
    } = {},
  ) => (
    <FormField
      label={LABELS[k]}
      htmlFor={`co-${k}`}
      required={extra.required}
      error={errors[k]}
    >
      <ChangedInput
        id={`co-${k}`}
        value={v[k]}
        disabled={ro}
        changed={form.isChanged(k)}
        was={form.saved[k]}
        inputMode={extra.inputMode}
        placeholder={extra.placeholder}
        autoComplete={extra.autoComplete}
        aria-invalid={errors[k] ? true : undefined}
        onChange={(e) => form.set(k, e.target.value)}
      />
    </FormField>
  );

  const inv = db.numberFormats.find((f) => f.docType === "invoice");
  const sample = db.invoices.reduce<(typeof db.invoices)[number] | undefined>(
    (m, i) => (!m || i.createdAt > m.createdAt ? i : m),
    undefined,
  );

  return (
    <div className="flex flex-col gap-5 pb-24 md:pb-6">
      <SettingsHeader
        title="Company profile"
        description="Shown on invoices, receipts, tickets and RRA filings"
        types={["company"]}
        module="settings.company"
      />
      {ro ? (
        <Callout tone="info">
          Only Admins and the CEO can change company details. Ask Eric Mugabo if
          something is wrong.
        </Callout>
      ) : null}
      <UnsavedChangesBar
        variant="inline"
        show={form.dirty}
        summary={form.summary}
        saving={saving}
        onDiscard={() => (form.reset(), setTried(false))}
        onSave={save}
      />
      <DiscardChangesDialog guard={form.guard} />

      <Panel title="Identity" icon={<Building2Icon />}>
        <p className="-mt-1 mb-4 text-xs text-ink-4">
          Official RDB and RRA registration details
        </p>
        <LogoUploader
          src={v.logo || undefined}
          disabled={ro}
          onChange={readLogo}
          onReject={(r) => toast.error(r)}
          className="mb-5"
        />
        <div className="grid gap-4 @lg:grid-cols-2">
          {field("legalName", { required: true })}
          {field("tradingName")}
          <FormField
            label="TIN (RRA)"
            htmlFor="co-tin"
            required
            error={errors.tin}
            helper={
              tinStatus === "failed"
                ? "We couldn't find this TIN at RRA. Check it, or save anyway."
                : undefined
            }
          >
            <VerifiedField
              id="co-tin"
              status={
                form.isChanged("tin") || tinStatus !== "verified"
                  ? tinStatus
                  : "verified"
              }
              value={v.tin}
              disabled={ro}
              inputMode="numeric"
              maxLength={11}
              aria-invalid={errors.tin ? true : undefined}
              onChange={(e) => (
                form.set("tin", e.target.value.replace(/[^\d ]/g, "")),
                setTinStatus("idle")
              )}
              onBlur={checkTin}
            />
          </FormField>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
            {field("rdbCode")}
            <label className="flex min-h-11 items-center gap-2.5 pb-0.5 md:min-h-9">
              <Switch
                checked={v.vatRegistered}
                disabled={ro}
                onCheckedChange={(on) =>
                  on ? form.set("vatRegistered", true) : setVatOff(true)
                }
                aria-label="VAT registered"
              />
              <span className="flex flex-col text-sm leading-tight">
                <span className="font-medium text-ink">VAT registered</span>
                <span className="text-xs text-ink-4">
                  {v.vatRegistered
                    ? company.vatSince
                      ? `since ${formatDate(company.vatSince, "medium")}`
                      : "from today"
                    : "Not charging VAT"}
                </span>
              </span>
            </label>
          </div>
        </div>
      </Panel>

      <Panel title="Contact & address" icon={<MapPinIcon />}>
        <div className="grid gap-4 @lg:grid-cols-2">
          {field("email", {
            required: true,
            inputMode: "email",
            autoComplete: "email",
          })}
          {field("phone", {
            required: true,
            inputMode: "tel",
            placeholder: "+250 7XX XXX XXX",
          })}
          {field("address", { required: true })}
          <FormField label="Country" htmlFor="co-country">
            <LockedInput id="co-country" value="Rwanda" />
          </FormField>
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Defaults" icon={<SlidersHorizontalIcon />}>
          <div className="flex flex-col gap-4">
            <FormField label="Currency" htmlFor="co-currency">
              <LockedInput
                id="co-currency"
                value="RWF – Rwandan franc"
                why="All amounts are in RWF"
              />
            </FormField>
            <FormField label="Time zone" htmlFor="co-tz">
              <LockedInput id="co-tz" value="Africa/Kigali (CAT, UTC+2)" />
            </FormField>
            <div className="grid grid-cols-2 gap-4">
              <FormField label="Date format" htmlFor="co-date">
                <LockedInput
                  id="co-date"
                  value={formatDate(today(), "medium")}
                />
              </FormField>
              <FormField label="Number format" htmlFor="co-num">
                <LockedInput id="co-num" value="1,234,567" />
              </FormField>
            </div>
            <p className="text-xs text-ink-4">
              Set for every PEC company in Rwanda. Each person can change how
              dates look for them in their own display settings.
            </p>
          </div>
        </Panel>
        <Panel title="On documents">
          <p className="-mt-1 mb-3 text-xs text-ink-4">
            Live preview of the header on outgoing files
          </p>
          <div
            aria-label="Document preview"
            className="rounded-[12px] border border-line bg-white p-4 text-[13px] text-ink shadow-xs"
          >
            <div className="flex items-center gap-3 border-b border-divider pb-3">
              <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-[10px] border border-line bg-subtle">
                {v.logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- data URL preview
                  <img
                    src={v.logo}
                    alt=""
                    className="size-full object-contain p-1"
                  />
                ) : (
                  <Building2Icon aria-hidden className="size-5 text-ink-4" />
                )}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-semibold">
                  {v.legalName || "Legal name"}
                </span>
                <span className="block truncate text-xs text-ink-4">
                  TIN {spacedTin(v.tin) || "—"} ·{" "}
                  {v.address.split(",")[0] || "Address"}
                </span>
              </span>
            </div>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
              <dt className="font-semibold tracking-wide text-ink uppercase">
                Invoice
              </dt>
              <dd className="font-mono tabular-nums">
                {inv ? formatDocNumber(inv, today(), 118) : "INV-2026-0118"}
              </dd>
              <dt className="text-ink-4">Date</dt>
              <dd>{formatDate(today(), "medium")}</dd>
              <dt className="text-ink-4">To</dt>
              <dd className="truncate">{sample?.customer.name ?? "Customer"}</dd>
              <dt className="text-ink-4">Total</dt>
              <dd className="tabular-nums">
                {sample ? `${formatRWF(invoiceTotals(sample.lines).total)} RWF` : "—"}
                {v.vatRegistered ? (
                  <span className="text-ink-4"> · VAT 18% incl.</span>
                ) : (
                  <span className="text-ink-4"> · no VAT</span>
                )}
              </dd>
            </dl>
            <p className="mt-3 border-t border-divider pt-2 text-[11px] text-ink-4">
              {v.email || "email"} · {v.phone || "phone"}
            </p>
          </div>
        </Panel>
      </div>

      <ConfirmDialog
        open={vatOff}
        onOpenChange={setVatOff}
        title="Turn off VAT registration?"
        description="New invoices won't charge VAT. Past returns stay."
        confirmLabel="Turn off VAT"
        danger
        onConfirm={() => (form.set("vatRegistered", false), setVatOff(false))}
      />
    </div>
  );
}
