"use client";

import { format } from "date-fns";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  Building2Icon,
  PencilIcon,
  TagIcon,
  Trash2Icon,
} from "lucide-react";
import { useMemo, useState } from "react";
import { ConfirmDialog, SidePanel } from "@/components/blocks/overlays";
import { ErrorState } from "@/components/blocks/states";
import { Tracker } from "@/components/blocks/timeline";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import {
  DraftStatus,
  useAutosave,
  WizardPage,
  type WizardStep,
} from "@/components/sections/scaffold/wizard-page";
import { PartyPicker } from "@/components/sections/shared/party-picker";
import { ActionMenu } from "@/components/ui/action-menu";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { DatePicker } from "@/components/ui/date-picker";
import { Callout } from "@/components/ui/feedback";
import { FormField } from "@/components/ui/form-field";
import { InitialsSquare } from "@/components/ui/identity";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { draftsApi, realEstateApi, useQuery } from "@/data/api";
import { addDays, at, today } from "@/data/clock";
import { UNIT_TYPE_LABEL } from "@/data/selectors";
import type { Lease } from "@/domain/real-estate";
import { errorText, notify } from "@/lib/feedback";
import { formatDate, formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  defaultTerms,
  leaseEnd,
  LeaseSummaryAside,
  LeaseTermsForm,
  termsProblems,
  termsToInput,
  type LeaseTerms,
} from "./lease-form";
import { UnitStatusChip } from "./status";
import { maskPhone } from "./unit-panel";

export const LEASE_STEPS = ["tenant", "terms", "move-in", "review"] as const;
export type LeaseStep = (typeof LEASE_STEPS)[number];
const CHECKLIST = [
  "Walls and paint",
  "Plumbing and taps",
  "Electrical sockets and lights",
  "Doors, locks and keys",
  "Windows and burglar bars",
  "Kitchen fittings",
];

type MoveIn = {
  date: string;
  electricity: string;
  water: string;
  keys: number;
  checklist: string[];
  collectNow: boolean;
};
type Draft = { tenantId?: string; terms?: LeaseTerms; moveIn?: MoveIn };

/**
 * S12 new lease in 4 steps (tenant → terms → move-in → review) with a live money summary and
 * an autosaved draft per unit. `variant="panel"` is the 780 SidePanel over the property;
 * `variant="page"` is /real-estate/leases/new (phones and the Tenants list).
 */
export function NewLeaseFlow({
  variant,
  propertySlug,
  unitLabel,
  onUnitChange,
  scopeProperty,
  step,
  onStepChange,
  onClose,
  onCreated,
}: {
  variant: "panel" | "page";
  propertySlug?: string;
  unitLabel?: string;
  /** Page variant: pick or change the unit (writes ?property=&unit=). */
  onUnitChange?: (propertySlug: string, unitLabel: string) => void;
  /** Only offer this property's units in the picker. */
  scopeProperty?: string;
  step: LeaseStep;
  onStepChange: (s: LeaseStep) => void;
  onClose: () => void;
  onCreated: (r: {
    lease: Lease;
    propertySlug: string;
    unitLabel: string;
    collectNow: boolean;
  }) => void;
}) {
  const raw = useQuery(() => realEstateApi.getLeaseSetup(), []);
  const setup = { ...raw, data: raw.data && scopeProperty ? { ...raw.data, units: raw.data.units.filter((u) => u.property.slug === scopeProperty) } : raw.data };
  const draftKey =
    propertySlug && unitLabel ? `${propertySlug}__${unitLabel}` : undefined;
  const saved = useQuery(
    () =>
      draftKey
        ? draftsApi.getDraft<Draft>("lease", draftKey)
        : Promise.resolve(null),
    [draftKey],
  );
  const unit = setup.data?.units.find(
    (u) => u.property.slug === propertySlug && u.unit.label === unitLabel,
  );
  const ready = setup.data && !saved.loading;

  if (setup.error)
    return wrap(
      variant,
      onClose,
      "New lease",
      <ErrorState
        title="Couldn't load units and tenants"
        description={errorText(setup.error)}
        onRetry={setup.retry}
      />,
    );
  if (!ready)
    return wrap(variant, onClose, "New lease", <LinesSkeleton rows={6} />);
  if (propertySlug && unitLabel && !unit)
    return wrap(
      variant,
      onClose,
      "New lease",
      <div className="flex flex-col gap-3">
        <Callout tone="danger">
          {unitLabel} isn&apos;t available any more (it was just leased or put
          on hold). Pick another unit.
        </Callout>
        {onUnitChange ? (
          <UnitPicker units={setup.data!.units} onPick={onUnitChange} />
        ) : (
          <Button onClick={onClose}>Back to the property</Button>
        )}
      </div>,
    );
  return (
    <Flow
      key={draftKey ?? "none"}
      variant={variant}
      setup={setup.data!}
      unit={unit}
      initial={saved.data?.value}
      draftKey={draftKey}
      onUnitChange={onUnitChange}
      step={step}
      onStepChange={onStepChange}
      onClose={onClose}
      onCreated={onCreated}
    />
  );
}

type Setup = Awaited<ReturnType<typeof realEstateApi.getLeaseSetup>>;
type LettableUnit = Setup["units"][number];

function wrap(
  variant: "panel" | "page",
  onClose: () => void,
  title: string,
  body: React.ReactNode,
) {
  return variant === "panel" ? (
    <SidePanel
      open
      onOpenChange={(o) => !o && onClose()}
      size="lg"
      fullPageOnMobile
      title={title}
    >
      {body}
    </SidePanel>
  ) : (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <h1 className="text-[24px] font-semibold md:text-[30px]">{title}</h1>
      <div className="rounded-card border border-line bg-surface p-6">
        {body}
      </div>
    </div>
  );
}

function UnitPicker({
  units,
  onPick,
  value,
}: {
  units: LettableUnit[];
  onPick: (slug: string, label: string) => void;
  value?: string;
}) {
  return (
    <FormField
      label="Unit"
      htmlFor="lease-unit"
      required
      helper={
        units.length
          ? `${units.length} vacant units`
          : "No vacant units right now."
      }
    >
      <Combobox
        id="lease-unit"
        value={value}
        onChange={(v) => {
          const [slug, label] = v.split("__");
          onPick(slug!, label!);
        }}
        placeholder="Pick a vacant unit"
        searchPlaceholder="Search property or unit"
        options={units.map((u) => ({
          value: `${u.property.slug}__${u.unit.label}`,
          label: `${u.property.name} · ${u.unit.label}`,
          hint: `${formatRWF(u.unit.rent)} RWF`,
        }))}
      />
    </FormField>
  );
}

function Flow({
  variant,
  setup,
  unit,
  initial,
  draftKey,
  onUnitChange,
  step,
  onStepChange,
  onClose,
  onCreated,
}: {
  variant: "panel" | "page";
  setup: Setup;
  unit?: LettableUnit;
  initial?: Draft;
  draftKey?: string;
  onUnitChange?: (slug: string, label: string) => void;
  step: LeaseStep;
  onStepChange: (s: LeaseStep) => void;
  onClose: () => void;
  onCreated: (r: {
    lease: Lease;
    propertySlug: string;
    unitLabel: string;
    collectNow: boolean;
  }) => void;
}) {
  // Leases start on the 1st of next month by default.
  const firstOfNext = `${addDays(`${today().slice(0, 8)}28`, 4).slice(0, 8)}01`;
  const [tenantId, setTenantId] = useState<string | undefined>(
    initial?.tenantId,
  );
  // Drafts saved before a field existed get its default.
  const [terms, setTerms] = useState<LeaseTerms>(() => ({
    ...defaultTerms(firstOfNext, unit?.unit.rent ?? 0),
    ...initial?.terms,
  }));
  const [moveIn, setMoveIn] = useState<MoveIn>(
    initial?.moveIn ?? {
      date: terms.start,
      electricity: "",
      water: "",
      keys: 2,
      checklist: [],
      collectNow: true,
    },
  );
  const [tried, setTried] = useState<Record<string, boolean>>({});
  const [finishing, setFinishing] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [added, setAdded] = useState<typeof setup.tenants>([]);
  const tenants = [
    ...setup.tenants,
    ...added.filter((a) => !setup.tenants.some((t) => t.tenant.id === a.tenant.id)),
  ];

  const draftValue = useMemo<Draft>(
    () => ({ tenantId, terms, moveIn }),
    [tenantId, terms, moveIn],
  );
  const draft = useAutosave(
    draftValue,
    (v) =>
      draftKey ? draftsApi.saveDraft("lease", draftKey, v) : Promise.resolve(),
    1000,
  );

  const listed = unit?.unit.rent ?? 0;
  const tenant = tenants.find((t) => t.tenant.id === tenantId);
  const { errors } = termsProblems(terms, listed);
  const termsOk =
    Object.keys(errors).length === 0 &&
    !Object.keys(realEstateApi.leaseTermsErrors(termsToInput(terms))).length;
  const apiTermErr = Object.values(
    realEstateApi.leaseTermsErrors(termsToInput(terms)),
  )[0];
  const i = LEASE_STEPS.indexOf(step);
  const go = (k: number) => {
    const target = LEASE_STEPS[Math.max(0, Math.min(3, k))]!;
    if (k > i) setTried((t) => ({ ...t, [step]: true }));
    if (k > i && !stepOk(i)) return;
    onStepChange(target);
  };
  const stepOk = (k: number) =>
    k === 0
      ? Boolean(unit && tenantId)
      : k === 1
        ? termsOk
        : k === 2
          ? moveIn.date >= terms.start || true
          : true;

  const finish = async () => {
    if (!unit || !tenantId || !termsOk) return;
    setFinishing(true);
    try {
      const { lease, schedule } = await realEstateApi.createLease({
        unitId: unit.unit.id,
        tenantId,
        ...termsToInput(terms),
        moveIn: {
          date: moveIn.date,
          electricity: moveIn.electricity || undefined,
          water: moveIn.water || undefined,
          keys: moveIn.keys,
          checklist: moveIn.checklist,
        },
      });
      if (draftKey) await draftsApi.discardDraft("lease", draftKey);
      notify.success(
        `Lease ${lease.ref} created for ${tenant?.tenant.name} · ${unit.unit.label}`,
        `Rent schedule created: ${schedule.length} payment${schedule.length === 1 ? "" : "s"} from ${formatDate(schedule[0]!.dueDate, "medium")}`,
      );
      onCreated({
        lease,
        propertySlug: unit.property.slug,
        unitLabel: unit.unit.label,
        collectNow: moveIn.collectNow,
      });
    } catch (e) {
      notify.error(
        "Couldn't create the lease. Nothing was saved — try again.",
        { description: errorText(e), retry: () => void finish() },
      );
    } finally {
      setFinishing(false);
    }
  };

  const tenantStep = (
    <div className="flex flex-col gap-5">
      {onUnitChange ? (
        <UnitPicker
          units={setup.units}
          value={unit ? `${unit.property.slug}__${unit.unit.label}` : undefined}
          onPick={onUnitChange}
        />
      ) : null}
      <FormField
        label="Tenant"
        htmlFor="lease-tenant"
        required
        error={
          tried.tenant && !tenantId
            ? "Choose a tenant or add a new one."
            : undefined
        }
        helper="Search by name or phone. New tenants are added with name, phone and TIN (companies)."
      >
        <PartyPicker
          id="lease-tenant"
          kind="tenant"
          parties={tenants.map((t) => ({
            id: t.tenant.id,
            name: t.tenant.name,
            meta: [
              maskPhone(t.tenant.contact.phone),
              t.unitLabel && `on ${t.unitLabel}`,
            ]
              .filter(Boolean)
              .join(" · "),
          }))}
          value={tenantId}
          onChange={setTenantId}
          invalid={tried.tenant && !tenantId}
          onCreate={async (p) => {
            const t = await realEstateApi.createTenant({
              name: p.name,
              kind: p.tin ? "company" : "person",
              phone: p.phone,
              tin: p.tin,
            });
            setAdded((ts) => [
              ...ts,
              { tenant: t, activeLease: undefined, unitLabel: undefined },
            ]);
            return { id: t.id, name: t.name };
          }}
        />
      </FormField>
      {tenant ? (
        <div className="flex items-center gap-3 rounded-[12px] border border-line bg-subtle p-3">
          <InitialsSquare name={tenant.tenant.name} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{tenant.tenant.name}</div>
            <div className="truncate text-[13px] text-ink-4">
              {[
                maskPhone(tenant.tenant.contact.phone),
                tenant.tenant.contact.email,
                tenant.tenant.kind === "company"
                  ? `TIN ${tenant.tenant.tin ?? "–"}`
                  : undefined,
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setTenantId(undefined)}
          >
            Change
          </Button>
        </div>
      ) : null}
      {tenant?.activeLease ? (
        <Callout tone="warning">
          This tenant already has an active lease on {tenant.unitLabel}. You can
          still continue (a second unit).
        </Callout>
      ) : null}
    </div>
  );

  const toggleCheck = (item: string, on: boolean) =>
    setMoveIn((m) => ({
      ...m,
      checklist: on
        ? [...m.checklist, item]
        : m.checklist.filter((x) => x !== item),
    }));
  const moveStep = (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Move-in date"
          htmlFor="mi-date"
          required
          helper={
            moveIn.date < terms.start
              ? "Before the lease start: early access, no rent charged."
              : undefined
          }
        >
          <DatePicker
            id="mi-date"
            value={new Date(at(moveIn.date, "12:00"))}
            onChange={(d) =>
              d && setMoveIn((m) => ({ ...m, date: format(d, "yyyy-MM-dd") }))
            }
          />
        </FormField>
        <FormField label="Keys handed over" htmlFor="mi-keys">
          <Input
            id="mi-keys"
            type="number"
            min={0}
            max={20}
            inputMode="numeric"
            value={moveIn.keys}
            onChange={(e) =>
              setMoveIn((m) => ({
                ...m,
                keys: Math.max(0, Math.round(Number(e.target.value))),
              }))
            }
          />
        </FormField>
        <FormField
          label="Electricity meter (EUCL)"
          htmlFor="mi-el"
          helper="Cash power number or reading"
        >
          <Input
            id="mi-el"
            value={moveIn.electricity}
            onChange={(e) =>
              setMoveIn((m) => ({ ...m, electricity: e.target.value }))
            }
            placeholder="e.g. 0412 3388 921"
          />
        </FormField>
        <FormField label="Water meter (WASAC)" htmlFor="mi-wa">
          <Input
            id="mi-wa"
            value={moveIn.water}
            onChange={(e) =>
              setMoveIn((m) => ({ ...m, water: e.target.value }))
            }
            placeholder="e.g. 1284 m³"
          />
        </FormField>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Move-in inspection</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {CHECKLIST.map((c) => (
            <label
              key={c}
              className="flex items-center gap-2 rounded-[10px] border border-line px-3 py-2 text-sm has-checked:border-brand/40 has-checked:bg-brand-tint"
            >
              <Checkbox
                checked={moveIn.checklist.includes(c)}
                onCheckedChange={(v) => toggleCheck(c, v === true)}
              />
              {c}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-ink-4">
          {moveIn.checklist.length} of {CHECKLIST.length} checked
        </p>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">First payment</legend>
        <RadioGroup
          value={moveIn.collectNow ? "now" : "later"}
          onValueChange={(v) =>
            setMoveIn((m) => ({ ...m, collectNow: v === "now" }))
          }
          className="grid gap-2 sm:grid-cols-2"
        >
          {[
            {
              v: "now",
              t: "Collect now",
              d: "Deposit + first month, right after saving",
            },
            {
              v: "later",
              t: "Collect later",
              d: "Charges stay open on the lease",
            },
          ].map((o) => (
            <Label
              key={o.v}
              htmlFor={`fp-${o.v}`}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-[12px] border border-line p-3 font-normal has-data-[state=checked]:border-brand has-data-[state=checked]:bg-brand-tint",
              )}
            >
              <RadioGroupItem id={`fp-${o.v}`} value={o.v} className="mt-0.5" />
              <span>
                <span className="block text-sm font-semibold">{o.t}</span>
                <span className="block text-xs text-ink-4">{o.d}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
      </fieldset>
    </div>
  );

  const editLink = (s: LeaseStep) => (
    <Button variant="link" size="sm" onClick={() => onStepChange(s)}>
      <PencilIcon /> Edit
    </Button>
  );
  const kv = (k: string, v: React.ReactNode) => (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className="text-ink-4">{k}</dt>
      <dd className="text-right font-medium">{v}</dd>
    </div>
  );
  const reviewStep = (
    <div className="flex flex-col gap-4">
      <section className="rounded-[12px] border border-line p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Tenant and unit</h3>
          {editLink("tenant")}
        </div>
        <dl className="divide-y divide-divider">
          {kv("Tenant", tenant?.tenant.name ?? "–")}
          {kv(
            "Unit",
            unit ? `${unit.property.name} · ${unit.unit.label}` : "–",
          )}
        </dl>
      </section>
      <section className="rounded-[12px] border border-line p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Terms</h3>
          {editLink("terms")}
        </div>
        <dl className="divide-y divide-divider">
          {kv(
            "Period",
            `${formatDate(terms.start, "medium")} – ${formatDate(leaseEnd(terms), "medium")} (${terms.months} months)`,
          )}
          {kv(
            "Rent",
            `${formatRWF(terms.rent ?? 0, true)} ${terms.frequency === "monthly" ? "per month" : terms.frequency}`,
          )}
          {terms.serviceCharge
            ? kv(
                "Service charge",
                `${formatRWF(terms.serviceCharge, true)} per month`,
              )
            : null}
          {kv(
            "Due day",
            `${terms.dueDay} of each ${terms.frequency === "monthly" ? "month" : "period"}`,
          )}
          {kv("Deposit", formatRWF(terms.deposit ?? 0, true))}
          {kv(
            "Late fee",
            terms.lateFeeOn
              ? `${terms.lateFeePct}% after ${terms.lateFeeDays} days`
              : "None",
          )}
          {terms.currency === "USD" ? kv("Priced in USD", `${terms.rentForeign} at ${terms.fxRate} RWF`) : null}
          {terms.escalation !== "none" ? kv("Escalation", `${terms.escalationValue}${terms.escalation === "percent" ? "%" : " RWF"} each year`) : null}
          {terms.extras.length ? kv("Extras", terms.extras.map((e) => `${e.name} ${formatRWF(e.monthly ?? 0)}`).join(", ")) : null}
          {terms.guarantorName ? kv("Guarantor", terms.guarantorName) : null}
          {kv("Notice period", `${terms.noticeDays} days`)}
          {terms.breakClause ? kv("Break clause", terms.breakClause) : null}
          {terms.notes ? kv("Notes", terms.notes) : null}
        </dl>
      </section>
      <section className="rounded-[12px] border border-line p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Move-in</h3>
          {editLink("move-in")}
        </div>
        <dl className="divide-y divide-divider">
          {kv("Move-in", formatDate(moveIn.date, "medium"))}
          {kv("Keys", moveIn.keys)}
          {kv(
            "Inspection",
            `${moveIn.checklist.length} of ${CHECKLIST.length} items checked`,
          )}
          {kv(
            "First payment",
            moveIn.collectNow ? "Collect now (next screen)" : "Collect later",
          )}
        </dl>
      </section>
      {apiTermErr ? (
        <Callout tone="danger">{apiTermErr}</Callout>
      ) : (
        <Callout tone="info">
          Signing: print the lease from the lease page and sign on paper.
          E-signature comes with Contracts.
        </Callout>
      )}
    </div>
  );

  const steps: WizardStep[] = [
    {
      id: "tenant",
      label: "Tenant",
      content: tenantStep,
      canContinue: true,
      continueLabel: "Continue to terms",
    },
    {
      id: "terms",
      label: "Lease terms",
      content: (
        <LeaseTermsForm
          value={terms}
          onChange={setTerms}
          listedRent={listed}
          showErrors={tried.terms}
        />
      ),
      continueLabel: "Continue to move-in",
    },
    {
      id: "move-in",
      label: "Move-in",
      content: moveStep,
      continueLabel: "Review",
    },
    {
      id: "review",
      label: "Review",
      content: reviewStep,
      canContinue: Boolean(unit && tenantId && termsOk),
      blockedReason: "Fix the steps above to continue",
      continueLabel: "Create lease",
    },
  ];
  const aside = (
    <LeaseSummaryAside
      terms={terms}
      commissionBps={unit?.commissionBps ?? 0}
      landlordName={unit?.landlord?.name}
      collectNow={moveIn.collectNow}
      compact={variant === "panel"}
    />
  );
  const facts = unit ? (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-3">
      <span className="flex items-center gap-1">
        <Building2Icon className="size-3.5" /> Floor {unit.unit.floor} ·{" "}
        {UNIT_TYPE_LABEL[unit.unit.type]} · {unit.unit.sizeSqm} m²
      </span>
      <span className="flex items-center gap-1">
        <TagIcon className="size-3.5" /> Listed rent {formatRWF(listed, true)}
      </span>
      <UnitStatusChip status="vacant" />
    </span>
  ) : (
    "Pick a vacant unit and a tenant"
  );
  const discardDialog = (
    <ConfirmDialog
      open={discard}
      onOpenChange={setDiscard}
      danger
      title="Discard this lease?"
      description="Your changes will be lost."
      confirmLabel="Discard"
      onConfirm={async () => {
        if (draftKey) await draftsApi.discardDraft("lease", draftKey);
        setDiscard(false);
        notify.info("Draft discarded.");
        onClose();
      }}
    />
  );
  const tracker = steps.map((s, k) => ({
    label: s.label,
    meta:
      k < i && k === 0 && tenant
        ? tenant.tenant.name
        : k < i && k === 1
          ? `${formatRWF(terms.rent ?? 0)} · ${terms.months} mo`
          : undefined,
    state:
      k < i
        ? ("done" as const)
        : k === i
          ? ("current" as const)
          : ("upcoming" as const),
  }));

  if (variant === "page")
    return (
      <>
        <WizardPage
          title={
            unit
              ? `New lease · ${unit.property.name} ${unit.unit.label}`
              : "New lease"
          }
          description={facts}
          back={{
            href: unit
              ? `/real-estate/properties/${unit.property.slug}`
              : "/real-estate/properties",
            label: unit ? unit.property.name : "Properties",
          }}
          steps={steps}
          step={i}
          onStepChange={(k) => go(k)}
          aside={aside}
          draft={draftKey ? draft : undefined}
          onFinish={finish}
          finishing={finishing}
          finishLabel="Create lease"
        />
        {discardDialog}
      </>
    );

  const cur = steps[i]!;
  return (
    <SidePanel
      open
      onOpenChange={(o) => {
        if (!o) {
          if (draftKey && draft.status === "saved")
            notify.info("Draft kept. Open New lease on this unit to continue.");
          onClose();
        }
      }}
      size="lg"
      fullPageOnMobile
      title={
        <span className="flex flex-col">
          <span className="text-[13px] font-normal text-ink-4">New lease</span>
          {unit ? `${unit.property.name} · ${unit.unit.label}` : "New lease"}
        </span>
      }
      description={facts}
      headerExtra={
        <div className="absolute top-3 right-12 flex items-center gap-2">
          {draftKey ? <DraftStatus state={draft} /> : null}
          <ActionMenu
            items={[
              {
                label: "Discard draft",
                icon: <Trash2Icon />,
                danger: true,
                onSelect: () => setDiscard(true),
              },
            ]}
            label="Lease draft actions"
          />
        </div>
      }
      footer={
        <div className="flex w-full items-center gap-3">
          <Button
            variant="outline"
            onClick={() => (i === 0 ? onClose() : go(i - 1))}
          >
            <ArrowLeftIcon /> {i === 0 ? "Cancel" : "Back"}
          </Button>
          <span className="ml-auto text-[13px] text-ink-4 tabular-nums max-sm:hidden">
            Step {i + 1} of {steps.length}
          </span>
          <Button
            className="max-sm:ml-auto"
            loading={i === 3 && finishing}
            disabled={cur.canContinue === false}
            onClick={() => (i === 3 ? void finish() : go(i + 1))}
          >
            {cur.continueLabel} {i < 3 ? <ArrowRightIcon /> : null}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-5">
        <Tracker steps={tracker} />
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_260px]">
          <div className="min-w-0">
            <h2 className="mb-4 text-base font-semibold">{cur.label}</h2>
            {cur.content}
          </div>
          <aside className="md:sticky md:top-0 md:self-start">
            {unit ? aside : <Skeleton className="h-64" />}
          </aside>
        </div>
      </div>
      {discardDialog}
    </SidePanel>
  );
}
