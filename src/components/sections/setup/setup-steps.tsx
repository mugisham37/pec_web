"use client";

/** S59 steps 1, 2, 4, 5: company, departments, taxes, approvals. Every write goes through the same APIs as /settings. */

import { applyApprovalPreset } from "@/data/remote/setup";
import { IS_API } from "@/data/api/source";
import { useOrgDb } from "@/data/api/org-db";
import { Building2Icon, CrownIcon, UsersIcon, ClockIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Panel } from "@/components/blocks/cards";
import { ApprovalStepCards } from "@/components/blocks/forms";
import {
  LogoUploader,
  VerifiedField,
  type VerifyStatus,
} from "@/components/blocks/settings";
import { ChoiceTileGroup } from "@/components/sections/shared/choice-tiles";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { IsoDatePicker } from "@/components/ui/date-picker";
import { Callout } from "@/components/ui/feedback";
import { LockedInput } from "@/components/ui/field-state";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { settingsApi, setupApi } from "@/data/api";
import { publishApprovalRules } from "@/data/api/operations";
import {
  taxSetupErrors,
  approvalPresetRules,
  type ApprovalPreset,
} from "@/data/api/setup";
import type { Department } from "@/domain/index";
import { ROLE_LABELS } from "@/domain/people";
import { errorText, notify } from "@/lib/feedback";
import { SetupFrame } from "./setup-frame";

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/* ------------------------------------------------------------------ 1 Company */

export function CompanyStep() {
  const db = useOrgDb();
  const c = db.company;
  const [v, setV] = useState({
    legalName: c.legalName ?? c.name,
    tradingName: c.tradingName ?? "",
    tin: c.tin,
    rdbCode: c.rdbCode ?? "",
    email: c.email ?? "",
    phone: c.phone ?? "",
    address: c.address,
    logo: c.logo ?? "",
    fiscalYearStart: c.fiscalYearStart || 1,
    booksStart: c.booksStart ?? `${new Date().getFullYear()}-01-01`,
  });
  const [tried, setTried] = useState(false);
  const [tinStatus, setTinStatus] = useState<VerifyStatus>("idle");
  const set = <K extends keyof typeof v>(k: K, val: (typeof v)[K]) =>
    setV((p) => ({ ...p, [k]: val }));
  const errors = tried ? settingsApi.companyErrors(v) : {};
  const field = (
    k: "legalName" | "tradingName" | "rdbCode" | "email" | "phone" | "address",
    label: string,
    extra: {
      required?: boolean;
      inputMode?: "email" | "tel";
      placeholder?: string;
    } = {},
  ) => (
    <FormField
      label={label}
      htmlFor={`su-${k}`}
      required={extra.required}
      error={errors[k]}
    >
      <Input
        id={`su-${k}`}
        value={v[k]}
        inputMode={extra.inputMode}
        placeholder={extra.placeholder}
        aria-invalid={errors[k] ? true : undefined}
        onChange={(e) => set(k, e.target.value)}
      />
    </FormField>
  );
  const save = async () => {
    setTried(true);
    if (Object.keys(settingsApi.companyErrors(v)).length) return false;
    const { fiscalYearStart, booksStart, ...profile } = v;
    await settingsApi.saveCompanyProfile({
      ...profile,
      tin: v.tin.replace(/\s/g, ""),
      vatRegistered: !!c.vatRegistered,
      logo: v.logo || undefined,
    });
    await setupApi.updateCompany({
      fiscalYearStart,
      booksStart,
      name: v.tradingName.trim() || v.legalName.trim(),
    });
  };
  const readLogo = (f: File | null) => {
    if (!f) return set("logo", "");
    const r = new FileReader();
    r.onload = () => set("logo", String(r.result));
    r.readAsDataURL(f);
  };
  return (
    <SetupFrame
      step="company"
      title="Tell us about your company"
      description="This goes on invoices, receipts and RRA filings. You can change it later in Settings."
      onContinue={save}
      summary={v.legalName ? `${v.legalName} · TIN ${v.tin || "—"}` : undefined}
    >
      <Panel title="Identity" icon={<Building2Icon />}>
        <LogoUploader
          src={v.logo || undefined}
          onChange={readLogo}
          onReject={(r) => notify.error(r)}
          className="mb-5"
        />
        <div className="grid gap-4 @lg:grid-cols-2">
          {field("legalName", "Legal name", { required: true })}
          {field("tradingName", "Trading name")}
          <FormField
            label="TIN (RRA)"
            htmlFor="su-tin"
            required
            error={errors.tin}
            helper={
              tinStatus === "failed"
                ? "We couldn't find this TIN at RRA. Check it, or continue anyway."
                : undefined
            }
          >
            <VerifiedField
              id="su-tin"
              status={tinStatus}
              value={v.tin}
              inputMode="numeric"
              maxLength={11}
              aria-invalid={errors.tin ? true : undefined}
              onChange={(e) => (
                set("tin", e.target.value.replace(/[^\d ]/g, "")),
                setTinStatus("idle")
              )}
              onBlur={async () => {
                if (!/^\d{9}$/.test(v.tin.replace(/\s/g, ""))) return;
                setTinStatus("checking");
                setTinStatus(
                  (await settingsApi.verifyTin(v.tin).catch(() => false))
                    ? "verified"
                    : "failed",
                );
              }}
            />
          </FormField>
          {field("rdbCode", "RDB company code")}
          {field("email", "Email", { required: true, inputMode: "email" })}
          {field("phone", "Phone", {
            required: true,
            inputMode: "tel",
            placeholder: "+250 7XX XXX XXX",
          })}
          <div className="@lg:col-span-2">
            {field("address", "Address", { required: true })}
          </div>
        </div>
      </Panel>
      <Panel title="Books">
        <div className="grid gap-4 @lg:grid-cols-3">
          <FormField label="Financial year starts" htmlFor="su-fy" required>
            <Select
              value={String(v.fiscalYearStart)}
              onValueChange={(m) => set("fiscalYearStart", Number(m))}
            >
              <SelectTrigger id="su-fy" className="w-full max-md:h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MONTHS.map((m, i) => (
                  <SelectItem key={m} value={String(i + 1)}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            label="Books start on"
            htmlFor="su-books"
            required
            helper="Opening balances are dated this day"
          >
            <IsoDatePicker
              id="su-books"
              value={v.booksStart}
              onChange={(d) => set("booksStart", d)}
              className="w-full max-md:h-11"
            />
          </FormField>
          <FormField label="Currency" htmlFor="su-cur">
            <LockedInput
              id="su-cur"
              value="RWF – Rwandan franc"
              why="All amounts are in RWF"
            />
          </FormField>
        </div>
      </Panel>
    </SetupFrame>
  );
}

/* ------------------------------------------------------------------ 2 Departments */

const FIXED: Department["id"][] = ["finance", "admin"];

export function DepartmentsStep() {
  const db = useOrgDb();
  const [rows, setRows] = useState(() =>
    db.departments.map((d) => ({
      id: d.id,
      name: d.name,
      code: d.code ?? "",
      colour: d.colour,
      headId: d.headId ?? "",
      on: !d.archived,
    })),
  );
  const managers = db.users.filter(
    (u) => u.status === "active" && u.role !== "auditor",
  );
  const patch = (id: string, p: Partial<(typeof rows)[number]>) =>
    setRows((r) => r.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const save = async () => {
    if (rows.some((r) => r.name.trim().length < 2))
      return (notify.error("Every department needs a name"), false);
    for (const r of rows) {
      const d = db.departments.find((x) => x.id === r.id)!;
      if (d.name !== r.name.trim() || (d.headId ?? "") !== r.headId)
        await settingsApi.saveDepartment(r.id, {
          name: r.name,
          code: r.code,
          colour: r.colour,
          headId: r.headId || undefined,
        });
      if (!!d.archived === r.on) {
        try {
          await settingsApi.setDepartmentArchived(r.id, !r.on);
        } catch (e) {
          notify.warning(`${r.name} stays on`, { description: errorText(e) });
          patch(r.id, { on: true });
        }
      }
    }
  };
  const on = rows.filter((r) => r.on).length;
  return (
    <SetupFrame
      step="departments"
      title="Which parts of PEC do you run?"
      description="Turn off what you don't run. Names and managers can change any time."
      onContinue={save}
      summary={`${on} departments on`}
    >
      <ul className="flex flex-col gap-3">
        {rows.map((r) => {
          const fixed = FIXED.includes(r.id);
          return (
            <li
              key={r.id}
              className="grid gap-3 rounded-card border border-line bg-surface p-4 shadow-xs [&>*]:min-w-0 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,14rem)] sm:items-center"
            >
              <label className="flex min-h-11 items-center gap-3 sm:min-h-0">
                <Checkbox
                  checked={r.on}
                  disabled={fixed}
                  onCheckedChange={(c) => patch(r.id, { on: c === true })}
                  aria-label={`Use ${r.name}`}
                />
                <span className="sm:hidden font-medium">{r.name}</span>
              </label>
              <div className="flex min-w-0 items-center gap-2">
                <Input
                  aria-label={`${r.id} name`}
                  value={r.name}
                  disabled={!r.on}
                  onChange={(e) => patch(r.id, { name: e.target.value })}
                  className="max-md:h-11"
                />
                {fixed ? <Badge variant="outline">Always on</Badge> : null}
              </div>
              <Select
                value={r.headId || "none"}
                disabled={!r.on}
                onValueChange={(h) =>
                  patch(r.id, { headId: h === "none" ? "" : h })
                }
              >
                <SelectTrigger
                  aria-label={`${r.name} manager`}
                  className="w-full max-md:h-11"
                >
                  <SelectValue placeholder="Manager" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No manager yet</SelectItem>
                  {managers.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name} · {ROLE_LABELS[u.role]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </li>
          );
        })}
      </ul>
      <Callout tone="info">
        Finance and Admin are always on: they hold the books, users and
        settings.
      </Callout>
    </SetupFrame>
  );
}

/* ------------------------------------------------------------------ 4 Taxes */

export function TaxesStep() {
  const db = useOrgDb();
  const c = db.company;
  const [v, setV] = useState({
    vatRegistered: !!c.vatRegistered,
    vatFiling: c.taxes?.vatFiling ?? ("monthly" as "monthly" | "quarterly"),
    paye: c.taxes?.paye ?? true,
    wht: c.taxes?.wht ?? true,
    rssbNumber: c.taxes?.rssbNumber ?? "",
  });
  const [tried, setTried] = useState(false);
  const errors = tried ? taxSetupErrors(v) : {};
  const row = (
    k: "vatRegistered" | "paye" | "wht",
    title: string,
    help: string,
    extra?: React.ReactNode,
  ) => (
    <li className="flex flex-col gap-3 p-4">
      <label className="flex min-h-11 items-start justify-between gap-4">
        <span className="flex flex-col">
          <span className="font-medium text-ink">{title}</span>
          <span className="text-sm text-ink-4">{help}</span>
        </span>
        <Switch
          checked={v[k]}
          onCheckedChange={(on) => setV((p) => ({ ...p, [k]: on }))}
          aria-label={title}
          className="mt-1"
        />
      </label>
      {v[k] ? extra : null}
    </li>
  );
  const save = async () => {
    setTried(true);
    if (Object.keys(taxSetupErrors(v)).length) return false;
    await setupApi.saveTaxSetup(v);
  };
  return (
    <SetupFrame
      step="taxes"
      title="Which taxes does PEC handle?"
      description="Rates come from RRA and update on their own. You only tell us what applies."
      onContinue={save}
      summary={
        [
          v.vatRegistered && "VAT",
          v.paye && "PAYE",
          v.wht && "WHT",
          v.rssbNumber && "RSSB",
        ]
          .filter(Boolean)
          .join(" · ") || "No taxes"
      }
    >
      <ul className="divide-y divide-divider rounded-card border border-line bg-surface shadow-xs">
        {row(
          "vatRegistered",
          "VAT registered",
          "18% on sales; PEC prepares the return",
          <FormField label="Files VAT" htmlFor="su-vatf">
            <Select
              value={v.vatFiling}
              onValueChange={(f) =>
                setV((p) => ({ ...p, vatFiling: f as "monthly" | "quarterly" }))
              }
            >
              <SelectTrigger
                id="su-vatf"
                className="w-full sm:w-56 max-md:h-11"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="monthly">
                  Every month (by the 15th)
                </SelectItem>
                <SelectItem value="quarterly">Every quarter</SelectItem>
              </SelectContent>
            </Select>
          </FormField>,
        )}
        {row(
          "paye",
          "PAYE on salaries",
          "0–30% bands, filed by the 15th of the next month",
        )}
        {row(
          "wht",
          "Withholding tax 15%",
          "On services from suppliers without a quittance",
        )}
        <li className="flex flex-col gap-2 p-4">
          <FormField
            label="RSSB employer number"
            htmlFor="su-rssb"
            error={errors.rssbNumber}
            helper="Pension and maternity contributions. Leave empty if you have no staff yet."
          >
            <Input
              id="su-rssb"
              inputMode="numeric"
              value={v.rssbNumber}
              onChange={(e) =>
                setV((p) => ({ ...p, rssbNumber: e.target.value }))
              }
              className="sm:w-56 max-md:h-11"
            />
          </FormField>
        </li>
      </ul>
    </SetupFrame>
  );
}

/* ------------------------------------------------------------------ 5 Approvals */

type PresetChoice = ApprovalPreset | "later";

export function ApprovalsStep() {
  const [preset, setPreset] = useState<PresetChoice>("simple");
  const steps =
    preset === "later"
      ? []
      : approvalPresetRules(preset).map((r) => ({
          id: r.id,
          approver: r.steps.map((s) => ROLE_LABELS[s]).join(" → "),
          detail: r.name,
        }));
  const save = async () => {
    if (preset === "later") return;
    if (IS_API) return applyApprovalPreset(preset);
    await publishApprovalRules(
      "requisition",
      approvalPresetRules(preset),
      `Set up during first-run setup (${preset === "simple" ? "CEO over 1,000,000" : "manager then CEO"})`,
      ["Replaced spending-request rules from setup"],
    );
  };
  return (
    <SetupFrame
      step="approvals"
      title="Who approves spending?"
      description="Pick a starting point for spending requests. You can add rules per department later."
      onContinue={save}
      summary={
        preset === "later" ? "Keep the current rules" : `${steps.length} rules`
      }
    >
      <ChoiceTileGroup<PresetChoice>
        label="Approval preset"
        columns={3}
        value={preset}
        onChange={setPreset}
        options={[
          {
            value: "simple",
            label: "Simple",
            description: "CEO approves over 1,000,000",
            icon: <CrownIcon />,
          },
          {
            value: "managers",
            label: "Managers, then CEO",
            description: "Department manager first, CEO above 1,000,000",
            icon: <UsersIcon />,
          },
          {
            value: "later",
            label: "Set up later",
            description: "Keep the current rules",
            icon: <ClockIcon />,
          },
        ]}
      />
      {steps.length ? (
        <Panel title="Preview">
          <ApprovalStepCards steps={steps} />
        </Panel>
      ) : null}
      <p className="text-sm text-ink-4">
        Need more detail?{" "}
        <Link
          href="/settings/approval-rules"
          className="font-medium text-brand-ink underline-offset-2 hover:underline"
        >
          Edit rules in detail
        </Link>{" "}
        once setup is done.
      </p>
    </SetupFrame>
  );
}
