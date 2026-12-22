"use client";

import {
  BriefcaseIcon,
  Building2Icon,
  CheckIcon,
  HomeIcon,
  LayersIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  StoreIcon,
  Trash2Icon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";
import { useCan } from "@/components/auth/session";
import { Panel } from "@/components/blocks/cards";
import { ConfirmDialog } from "@/components/blocks/overlays";
import { ErrorState, NoAccess, OfflineNote } from "@/components/blocks/states";
import { LinesSkeleton } from "@/components/sections/scaffold/overview-page";
import {
  useAutosave,
  WizardPage,
  type WizardStep,
} from "@/components/sections/scaffold/wizard-page";
import { ChoiceTileGroup } from "@/components/sections/shared/choice-tiles";
import { PhotoUploader, type Photo } from "@/components/sections/shared/files";
import { LocationPicker } from "@/components/sections/shared/location-picker";
import { PartyPicker } from "@/components/sections/shared/party-picker";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { CheckItem } from "@/components/ui/rows";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { draftsApi, realEstateApi, useQuery } from "@/data/api";
import { PROPERTY_TYPE_LABEL, UNIT_TYPE_LABEL } from "@/data/selectors";
import { commission } from "@/domain/rules";
import type { Property } from "@/domain/real-estate";
import { useOnline } from "@/hooks/use-online";
import { errorText, notify } from "@/lib/feedback";
import { formatRWF } from "@/lib/format";
import { cn } from "@/lib/utils";
import { parseAsEnum, parseAsString, useQueryStates } from "@/lib/url-state";
import { PropertyCard } from "./property-card";
import { UnitsEditor, type UnitDraft } from "./units-editor";

export const PROPERTY_STEPS = [
  "basics",
  "units",
  "landlord",
  "review",
] as const;
export type PropertyStep = (typeof PROPERTY_STEPS)[number];
const AMENITIES = [
  "Parking",
  "Generator",
  "Water tank",
  "Security guard",
  "Lift",
  "Garden",
  "Borehole",
  "CCTV",
  "Solar",
];

export type PropertyDraft = {
  name: string;
  type?: Property["type"];
  province?: string;
  district?: string;
  sector?: string;
  street: string;
  upi: string;
  description: string;
  amenities: string[];
  units: UnitDraft[];
  landlordId?: string;
  commissionPct: number | null;
  payoutDay: number;
  collection: "agency" | "landlord";
};
const EMPTY: PropertyDraft = {
  name: "",
  province: "Kigali City",
  street: "",
  upi: "",
  description: "",
  amenities: [],
  units: [],
  commissionPct: null,
  payoutDay: 10,
  collection: "agency",
};

/**
 * S10 add-property wizard (basics → units → landlord & terms → review) with a live card
 * preview, completeness list and an autosaved draft in the URL (`?draft=`).
 */
export function PropertyWizard({
  step,
  onStepChange,
  draftId,
  onDraftId,
}: {
  step: PropertyStep;
  onStepChange: (s: PropertyStep) => void;
  draftId: string;
  onDraftId: (id: string) => void;
}) {
  const canCreate = useCan("real-estate", "create", {
    department: "real-estate",
  });
  const saved = useQuery(
    () =>
      draftId
        ? draftsApi.getDraft<PropertyDraft>("property", draftId)
        : Promise.resolve(null),
    [draftId],
  );
  const [id] = useState(() => draftId || draftsApi.newDraftId());
  if (!canCreate)
    return (
      <NoAccess
        module="Real estate"
        title="Only Real Estate managers and admins can add properties"
      />
    );
  if (draftId && saved.loading && !saved.data)
    return <LinesSkeleton rows={8} />;
  if (draftId && saved.data === null && !saved.loading)
    return (
      <ErrorState
        title="This draft no longer exists."
        description="It was created or discarded on this device."
        action={
          <Button asChild>
            <Link href="/real-estate/properties/new">Start a new property</Link>
          </Button>
        }
      />
    );
  return (
    <Wizard
      key={id}
      draftId={draftId || id}
      initial={saved.data?.value ?? EMPTY}
      step={step}
      onStepChange={onStepChange}
      onFirstSave={() => !draftId && onDraftId(id)}
    />
  );
}

function Wizard({
  draftId,
  initial,
  step,
  onStepChange,
  onFirstSave,
}: {
  draftId: string;
  initial: PropertyDraft;
  step: PropertyStep;
  onStepChange: (s: PropertyStep) => void;
  onFirstSave: () => void;
}) {
  const fid = useId();
  const router = useRouter();
  const online = useOnline();
  const [v, setV] = useState<PropertyDraft>(initial);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [tried, setTried] = useState<Set<PropertyStep>>(new Set());
  const [moreTypes, setMoreTypes] = useState(initial.type === "mixed");
  const [custom, setCustom] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [discard, setDiscard] = useState(false);
  const props = useQuery(() => realEstateApi.listProperties(), []);
  const landlords = useQuery(() => realEstateApi.listLandlords(), []);
  const draft = useAutosave(v, async (x) => {
    await draftsApi.saveDraft("property", draftId, x);
    onFirstSave();
  });
  const set = (patch: Partial<PropertyDraft>) =>
    setV((x) => ({ ...x, ...patch }));

  const properties = useMemo(
    () => (props.data ?? []).map((p) => p.property),
    [props.data],
  );
  const basics = realEstateApi.propertyBasicsErrors(
    { ...v, sector: v.sector ?? "" },
    properties,
  );
  const unitsErr = realEstateApi.unitErrors(v.units);
  const landlord = landlords.data?.find((l) => l.id === v.landlordId);
  const pct =
    v.commissionPct ?? (landlord ? landlord.commissionBps / 100 : null);
  const landlordErr = !v.landlordId
    ? "Choose a landlord."
    : pct === null || pct < 0 || pct > 30
      ? "Commission must be between 0 and 30%."
      : undefined;
  const dupName = properties.find(
    (p) =>
      p.name.trim().toLowerCase() === v.name.trim().toLowerCase() &&
      v.name.trim(),
  );
  const show = (k: string, s: PropertyStep) => touched[k] || tried.has(s);
  const i = PROPERTY_STEPS.indexOf(step);
  const okAt = (k: number) =>
    k === 0
      ? Object.keys(basics).length === 0
      : k === 1
        ? !unitsErr
        : k === 2
          ? !landlordErr
          : true;
  const firstBad = PROPERTY_STEPS.findIndex((_, k) => k < 3 && !okAt(k));
  const go = (k: number) => {
    if (k > i) {
      setTried((t) => new Set(t).add(step));
      if (!okAt(i)) {
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>("[aria-invalid='true']")?.focus(),
        );
        return;
      }
    }
    onStepChange(PROPERTY_STEPS[Math.max(0, Math.min(3, k))]!);
  };
  const listed = v.units.reduce((s, u) => s + (u.rent || 0), 0);
  const basicErrCount = Object.keys(basics).length;

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (draft.status === "saving") e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [draft.status]);

  const finish = async () => {
    if (firstBad >= 0) return onStepChange(PROPERTY_STEPS[firstBad]!);
    setFinishing(true);
    try {
      const p = await realEstateApi.createProperty({
        name: v.name,
        type: v.type!,
        district: v.district!,
        sector: v.sector!,
        street: v.street,
        upi: v.upi,
        description: v.description,
        amenities: v.amenities,
        landlordId: v.landlordId!,
        commissionBps:
          landlord &&
          pct !== null &&
          Math.round(pct * 100) !== landlord.commissionBps
            ? Math.round(pct * 100)
            : undefined,
        units: v.units,
      });
      await draftsApi.discardDraft("property", draftId);
      toast.success(
        `${p.name} created with ${v.units.length} unit${v.units.length === 1 ? "" : "s"}.`,
        {
          action: {
            label: "Assign tenant",
            onClick: () =>
              router.push(`/real-estate/properties/${p.slug}?newLease=1`),
          },
        },
      );
      router.push(`/real-estate/properties/${p.slug}`);
    } catch (e) {
      notify.error("Couldn't create the property.", {
        description: errorText(e),
        retry: () => void finish(),
      });
    } finally {
      setFinishing(false);
    }
  };

  const onEnter = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (
      e.key === "Enter" &&
      t.tagName === "INPUT" &&
      !(t as HTMLInputElement).closest("[role=dialog]")
    ) {
      e.preventDefault();
      if (i < 3) go(i + 1);
    }
  };

  const basicsStep = (
    <div className="flex flex-col gap-5" onKeyDown={onEnter}>
      <FormField
        label="Property name"
        htmlFor={`${fid}-name`}
        required
        aside={<span className="tabular-nums">{v.name.length}/60</span>}
        error={show("name", "basics") ? basics.name : undefined}
        helper={
          dupName ? (
            <span className="text-warning">
              You already have a property named {dupName.name}.
            </span>
          ) : undefined
        }
      >
        <Input
          id={`${fid}-name`}
          maxLength={60}
          value={v.name}
          onChange={(e) => set({ name: e.target.value })}
          onBlur={() => setTouched((t) => ({ ...t, name: true }))}
          aria-invalid={Boolean(show("name", "basics") && basics.name)}
          placeholder="e.g. Kiyovu Residence"
        />
      </FormField>
      <div>
        <ChoiceTileGroup
          label="Property type"
          columns={4}
          value={v.type}
          onChange={(type) => set({ type, units: v.units })}
          error={tried.has("basics") ? basics.type : undefined}
          options={[
            {
              value: "apartments",
              label: "Apartments",
              icon: <Building2Icon />,
            },
            { value: "houses", label: "Houses", icon: <HomeIcon /> },
            { value: "offices", label: "Offices", icon: <BriefcaseIcon /> },
            { value: "commercial", label: "Commercial", icon: <StoreIcon /> },
            ...(moreTypes
              ? [
                  {
                    value: "mixed" as const,
                    label: "Mixed use",
                    icon: <LayersIcon />,
                  },
                ]
              : []),
          ]}
        />
        {!moreTypes ? (
          <Button
            variant="link"
            size="sm"
            className="mt-1"
            onClick={() => setMoreTypes(true)}
          >
            <PlusIcon /> Mixed use or other
          </Button>
        ) : null}
      </div>
      <LocationPicker
        required
        value={{ province: v.province, district: v.district, sector: v.sector }}
        onChange={(l) =>
          set({ province: l.province, district: l.district, sector: l.sector })
        }
        errors={
          tried.has("basics")
            ? { district: basics.district, sector: basics.sector }
            : {}
        }
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Street address"
          htmlFor={`${fid}-street`}
          required
          helper="Used on leases and receipts."
          error={show("street", "basics") ? basics.street : undefined}
        >
          <Input
            id={`${fid}-street`}
            value={v.street}
            onChange={(e) => set({ street: e.target.value })}
            onBlur={() => setTouched((t) => ({ ...t, street: true }))}
            aria-invalid={Boolean(show("street", "basics") && basics.street)}
            placeholder="e.g. KN 47 St"
          />
        </FormField>
        <FormField
          label="UPI / plot number"
          htmlFor={`${fid}-upi`}
          required
          helper="Format 1/02/05/03/1234"
          error={show("upi", "basics") ? basics.upi : undefined}
        >
          <Input
            id={`${fid}-upi`}
            inputMode="numeric"
            value={v.upi}
            onChange={(e) =>
              set({ upi: e.target.value.replace(/[^\d/]/g, "") })
            }
            onBlur={() => setTouched((t) => ({ ...t, upi: true }))}
            aria-invalid={Boolean(show("upi", "basics") && basics.upi)}
            placeholder="1/02/05/03/1234"
            className="font-mono"
          />
        </FormField>
      </div>
      <FormField
        label="Description"
        htmlFor={`${fid}-desc`}
        aside={<span className="tabular-nums">{v.description.length}/500</span>}
      >
        <Textarea
          id={`${fid}-desc`}
          rows={3}
          maxLength={500}
          value={v.description}
          onChange={(e) => set({ description: e.target.value })}
          placeholder="What makes it attractive to tenants: location, parking, backup power…"
        />
      </FormField>
      <PhotoUploader
        photos={photos}
        onChange={setPhotos}
        max={20}
        label="Photos"
      />
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Amenities</legend>
        <div className="flex flex-wrap gap-2">
          {[
            ...AMENITIES,
            ...v.amenities.filter((a) => !AMENITIES.includes(a)),
          ].map((a) => {
            const on = v.amenities.includes(a);
            return (
              <Button
                key={a}
                type="button"
                size="sm"
                variant="outline"
                aria-pressed={on}
                className={cn(
                  on && "border-brand/40 bg-brand-tint text-brand-ink",
                )}
                onClick={() =>
                  set({
                    amenities: on
                      ? v.amenities.filter((x) => x !== a)
                      : [...v.amenities, a],
                  })
                }
              >
                {on ? <CheckIcon /> : null}
                {a}
              </Button>
            );
          })}
          <form
            className="flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              const a = custom.trim();
              if (a && !v.amenities.includes(a))
                set({ amenities: [...v.amenities, a] });
              setCustom("");
            }}
          >
            <Input
              aria-label="Add an amenity"
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              placeholder="Add other"
              className="h-8 w-32"
            />
            <Button
              type="submit"
              size="icon-sm"
              variant="ghost"
              aria-label="Add amenity"
              disabled={!custom.trim()}
            >
              <PlusIcon />
            </Button>
          </form>
        </div>
      </fieldset>
    </div>
  );

  const landlordStep = (
    <div className="flex flex-col gap-5">
      <FormField
        label="Landlord"
        htmlFor={`${fid}-ll`}
        required
        error={
          tried.has("landlord") && !v.landlordId
            ? "Choose a landlord."
            : undefined
        }
        helper="The owner PEC manages this property for."
      >
        <PartyPicker
          id={`${fid}-ll`}
          kind="landlord"
          loading={landlords.loading && !landlords.data}
          parties={landlords.data?.map((l) => ({
            id: l.id,
            name: l.name,
            meta: `${l.commissionBps / 100}% · ${l.bank.name}`,
          }))}
          value={v.landlordId}
          onChange={(landlordId) => set({ landlordId, commissionPct: null })}
          invalid={tried.has("landlord") && !v.landlordId}
          onCreate={async (p) => {
            const l = await realEstateApi.createLandlord({
              name: p.name,
              kind: p.tin ? "company" : "person",
              phone: p.phone,
              tin: p.tin,
            });
            return { id: l.id, name: l.name };
          }}
        />
      </FormField>
      {landlord ? (
        <div className="rounded-[12px] border border-line bg-subtle p-3 text-[13px] text-ink-3">
          <div className="font-semibold text-ink">{landlord.name}</div>
          Payouts to {landlord.bank.name} {landlord.bank.accountMasked} ·
          default commission {landlord.commissionBps / 100}% · paid on day{" "}
          {landlord.paymentDay}
        </div>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          label="Management commission"
          htmlFor={`${fid}-pct`}
          required
          error={
            tried.has("landlord") && v.landlordId ? landlordErr : undefined
          }
          helper="Share of collected rent PEC keeps (0–30%)."
        >
          <div className="flex items-center gap-2">
            <Input
              id={`${fid}-pct`}
              type="number"
              inputMode="decimal"
              min={0}
              max={30}
              step={0.5}
              className="w-28"
              value={pct ?? ""}
              onChange={(e) =>
                set({
                  commissionPct:
                    e.target.value === "" ? null : Number(e.target.value),
                })
              }
              disabled={!landlord}
            />
            <span className="text-sm text-ink-4">% of collected rent</span>
          </div>
        </FormField>
        <FormField label="Landlord payout day" htmlFor={`${fid}-day`}>
          <Select
            value={String(v.payoutDay)}
            onValueChange={(d) => set({ payoutDay: Number(d) })}
          >
            <SelectTrigger id={`${fid}-day`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 28 }, (_, k) => k + 1).map((d) => (
                <SelectItem key={d} value={String(d)}>
                  Day {d} of the next month
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">
          Who collects the rent?
        </legend>
        <RadioGroup
          value={v.collection}
          onValueChange={(c) =>
            set({ collection: c as PropertyDraft["collection"] })
          }
          className="grid gap-2 sm:grid-cols-2"
        >
          {[
            {
              v: "agency",
              t: "PEC collects",
              d: "Tenants pay PEC; PEC pays the landlord after commission.",
            },
            {
              v: "landlord",
              t: "Landlord collects",
              d: "PEC invoices the landlord for its commission.",
            },
          ].map((o) => (
            <Label
              key={o.v}
              htmlFor={`${fid}-c-${o.v}`}
              className="flex cursor-pointer items-start gap-3 rounded-[12px] border border-line p-3 font-normal has-data-[state=checked]:border-brand has-data-[state=checked]:bg-brand-tint"
            >
              <RadioGroupItem
                id={`${fid}-c-${o.v}`}
                value={o.v}
                className="mt-0.5"
              />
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

  const editBtn = (s: PropertyStep) => (
    <Button variant="link" size="sm" onClick={() => onStepChange(s)}>
      <PencilIcon /> Edit
    </Button>
  );
  const row = (k: string, val: React.ReactNode) => (
    <div className="flex justify-between gap-4 py-1.5 text-sm">
      <dt className="text-ink-4">{k}</dt>
      <dd className="text-right font-medium">{val}</dd>
    </div>
  );
  const reviewStep = (
    <div className="flex flex-col gap-4">
      <section className="rounded-[12px] border border-line p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Basics</h3>
          {editBtn("basics")}
        </div>
        <dl className="divide-y divide-divider">
          {row("Name", v.name || "–")}
          {row("Type", v.type ? PROPERTY_TYPE_LABEL[v.type] : "–")}
          {row(
            "Address",
            [v.street, v.sector, v.district].filter(Boolean).join(", ") || "–",
          )}
          {row("UPI", <span className="font-mono">{v.upi || "–"}</span>)}
          {row("Amenities", v.amenities.join(", ") || "None")}
        </dl>
      </section>
      <section className="rounded-[12px] border border-line p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Units</h3>
          {editBtn("units")}
        </div>
        <dl className="divide-y divide-divider">
          {row("Units", v.units.length)}
          {Object.entries(
            v.units.reduce<Record<string, number>>(
              (m, u) => ({ ...m, [u.type]: (m[u.type] ?? 0) + 1 }),
              {},
            ),
          ).map(([t, n]) => row(UNIT_TYPE_LABEL[t as UnitDraft["type"]], n))}
          {row("Potential rent", `${formatRWF(listed, true)} / month`)}
        </dl>
      </section>
      <section className="rounded-[12px] border border-line p-4">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Landlord and terms</h3>
          {editBtn("landlord")}
        </div>
        <dl className="divide-y divide-divider">
          {row("Landlord", landlord?.name ?? "–")}
          {row("Commission", pct !== null ? `${pct}% of collected rent` : "–")}
          {row(
            "Expected commission",
            pct !== null
              ? `${formatRWF(commission(listed, Math.round(pct * 100)), true)} / month when full`
              : "–",
          )}
          {row(
            "Rent collected by",
            v.collection === "agency" ? "PEC" : "Landlord",
          )}
          {row("Payout day", `Day ${v.payoutDay}`)}
        </dl>
      </section>
      {!online ? (
        <OfflineNote>
          Your draft is saved on this device; create the property when
          you&apos;re back online.
        </OfflineNote>
      ) : null}
    </div>
  );

  const steps: WizardStep[] = [
    {
      id: "basics",
      label: "Basics",
      content: basicsStep,
      continueLabel: "Continue to units",
      blockedReason:
        tried.has("basics") && basicErrCount
          ? `Fix ${basicErrCount} error${basicErrCount === 1 ? "" : "s"} to continue`
          : undefined,
    },
    {
      id: "units",
      label: "Units",
      content: (
        <UnitsEditor
          value={v.units}
          onChange={(units) => set({ units })}
          propertyType={v.type}
          error={tried.has("units") ? unitsErr : undefined}
        />
      ),
      continueLabel: "Continue to landlord",
    },
    {
      id: "landlord",
      label: "Landlord & terms",
      content: landlordStep,
      continueLabel: "Review",
    },
    {
      id: "review",
      label: "Review",
      content: reviewStep,
      canContinue: firstBad < 0 && online,
      blockedReason: !online
        ? "Available when you're back online"
        : firstBad >= 0
          ? `Finish ${PROPERTY_STEPS[firstBad]} first`
          : undefined,
      continueLabel: "Create property",
    },
  ];
  // Show the "fix N errors" hint without disabling Continue (it validates and focuses the first error).
  steps[i] = {
    ...steps[i]!,
    canContinue: steps[i]!.canContinue ?? true,
    blockedReason: steps[i]!.blockedReason,
  };

  const checks: [boolean, string][] = [
    [Boolean(v.name.trim()), "Name"],
    [Boolean(v.type), "Property type"],
    [Boolean(v.district && v.sector), "Location"],
    [!basics.upi, "UPI number"],
    [
      v.units.length > 0 && !unitsErr,
      v.units.length ? `${v.units.length} units` : "Units",
    ],
    [!landlordErr, "Landlord & commission"],
  ];
  const aside = (
    <>
      <PropertyCard
        property={{
          id: draftId,
          slug: "",
          name: v.name,
          type: v.type ?? "apartments",
          neighbourhood: v.sector ?? "",
          district: v.district ?? "",
          status: "active",
        }}
        preview={{ units: v.units.length, rent: listed }}
        photo={photos[0]?.src}
      />
      <Panel title="Completeness">
        <ul className="flex flex-col gap-1.5">
          {checks.map(([ok, label]) => (
            <li key={label}>
              <CheckItem state={ok ? "ok" : "info"}>{label}</CheckItem>
            </li>
          ))}
        </ul>
      </Panel>
      <p className="flex items-start gap-2 px-1 text-xs text-ink-4">
        <LockIcon className="mt-0.5 size-3.5 shrink-0" /> Only Real Estate
        managers and admins can see drafts. Photos stay on this device until the
        property is created.
      </p>
      <Button
        variant="ghost"
        className="self-start text-danger hover:text-danger"
        onClick={() => setDiscard(true)}
      >
        <Trash2Icon /> Discard draft
      </Button>
    </>
  );

  return (
    <>
      <WizardPage
        title="Add a property"
        description="Takes about 3 minutes. You can save and finish later."
        back={{ href: "/real-estate/properties", label: "Properties" }}
        steps={steps}
        step={i}
        onStepChange={go}
        aside={aside}
        draft={draft}
        onFinish={finish}
        finishing={finishing}
        finishLabel="Create property"
      />
      <ConfirmDialog
        open={discard}
        onOpenChange={setDiscard}
        danger
        title="Discard this draft?"
        description={`${v.name || "This property"}${photos.length ? ` and ${photos.length} photo${photos.length === 1 ? "" : "s"}` : ""} will be deleted. This can't be undone.`}
        confirmLabel="Discard draft"
        onConfirm={async () => {
          await draftsApi.discardDraft("property", draftId);
          notify.info("Draft discarded.");
          router.push("/real-estate/properties");
        }}
      />
    </>
  );
}

const WIZARD_SPEC = {
  step: {
    ...parseAsEnum(PROPERTY_STEPS),
    default: "basics" as PropertyStep,
    history: "push" as const,
  },
  draft: { ...parseAsString, default: "" },
};

/** /real-estate/properties/new: step and draft id live in the URL so Back and resume work. */
export function PropertyWizardRoute() {
  const [q, setQ] = useQueryStates(WIZARD_SPEC);
  return (
    <PropertyWizard
      step={q.step}
      onStepChange={(step) => setQ({ step }, "push")}
      draftId={q.draft}
      onDraftId={(draft) => setQ({ draft })}
    />
  );
}
