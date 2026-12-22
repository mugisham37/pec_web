"use client";

import { LayersIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useId, useState } from "react";
import { Modal } from "@/components/blocks/overlays";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { MoneyField } from "@/components/ui/money-field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { realEstateApi } from "@/data/api";
import { UNIT_TYPE_LABEL } from "@/data/selectors";
import type { Property, Unit } from "@/domain/real-estate";
import { formatRWF } from "@/lib/format";

export type UnitDraft = realEstateApi.NewUnitInput;

/** Unit type that fits a property type. */
export const defaultUnitType = (t?: Property["type"]): Unit["type"] =>
  t === "houses"
    ? "house"
    : t === "offices"
      ? "office"
      : t === "commercial"
        ? "shop"
        : "2-bed";
const prefix = (t?: Property["type"]) =>
  t === "houses"
    ? "H-"
    : t === "offices"
      ? "O-"
      : t === "commercial"
        ? "Shop "
        : "A-";

/** "A-{floor}{nn}" style labels: floor 1, unit 3 → "A-103"; houses/shops just count. */
export function generateUnits(o: {
  floors: number;
  perFloor: number;
  startFloor: number;
  prefix: string;
  type: Unit["type"];
  rent: number;
  sizeSqm: number;
}): UnitDraft[] {
  const out: UnitDraft[] = [];
  for (let f = 0; f < o.floors; f++)
    for (let n = 1; n <= o.perFloor; n++) {
      const floor = o.startFloor + f;
      const label =
        o.floors === 1 && o.startFloor === 0
          ? `${o.prefix}${n}`
          : `${o.prefix}${floor}${String(n).padStart(2, "0")}`;
      out.push({
        label,
        type: o.type,
        floor,
        sizeSqm: o.sizeSqm,
        rent: o.rent,
      });
    }
  return out;
}

function GenerateModal({
  open,
  onOpenChange,
  propertyType,
  onGenerate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  propertyType?: Property["type"];
  onGenerate: (u: UnitDraft[]) => void;
}) {
  const id = useId();
  const [floors, setFloors] = useState(4);
  const [perFloor, setPerFloor] = useState(6);
  const [startFloor, setStartFloor] = useState(1);
  const [pre, setPre] = useState(prefix(propertyType));
  const [type, setType] = useState<Unit["type"]>(defaultUnitType(propertyType));
  const [rent, setRent] = useState<number | null>(350_000);
  const [size, setSize] = useState(68);
  const total = floors * perFloor;
  const ok =
    floors >= 1 &&
    floors <= 40 &&
    perFloor >= 1 &&
    perFloor <= 40 &&
    (rent ?? 0) > 0 &&
    size > 0;
  const sample = ok
    ? generateUnits({
        floors,
        perFloor,
        startFloor,
        prefix: pre,
        type,
        rent: rent!,
        sizeSqm: size,
      })
    : [];
  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Generate units"
      description="Create a block of similar units, then adjust any row."
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            disabled={!ok}
            onClick={() => {
              onGenerate(sample);
              onOpenChange(false);
            }}
          >
            Add {total} units
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Floors" htmlFor={`${id}-f`}>
          <Input
            id={`${id}-f`}
            type="number"
            min={1}
            max={40}
            value={floors}
            onChange={(e) => setFloors(Math.round(Number(e.target.value)))}
          />
        </FormField>
        <FormField label="Units per floor" htmlFor={`${id}-p`}>
          <Input
            id={`${id}-p`}
            type="number"
            min={1}
            max={40}
            value={perFloor}
            onChange={(e) => setPerFloor(Math.round(Number(e.target.value)))}
          />
        </FormField>
        <FormField
          label="First floor number"
          htmlFor={`${id}-s`}
          helper="0 = ground floor"
        >
          <Input
            id={`${id}-s`}
            type="number"
            min={0}
            max={40}
            value={startFloor}
            onChange={(e) => setStartFloor(Math.round(Number(e.target.value)))}
          />
        </FormField>
        <FormField
          label="Name prefix"
          htmlFor={`${id}-x`}
          helper={
            sample[0]
              ? `e.g. ${sample[0].label}, ${sample[1]?.label ?? ""}`
              : undefined
          }
        >
          <Input
            id={`${id}-x`}
            maxLength={8}
            value={pre}
            onChange={(e) => setPre(e.target.value)}
          />
        </FormField>
        <FormField label="Type" htmlFor={`${id}-t`}>
          <Select
            value={type}
            onValueChange={(v) => setType(v as Unit["type"])}
          >
            <SelectTrigger id={`${id}-t`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(UNIT_TYPE_LABEL).map(([v, l]) => (
                <SelectItem key={v} value={v}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </FormField>
        <FormField label="Size (m²)" htmlFor={`${id}-z`}>
          <Input
            id={`${id}-z`}
            type="number"
            min={1}
            value={size}
            onChange={(e) => setSize(Math.round(Number(e.target.value)))}
          />
        </FormField>
        <FormField
          label="Monthly rent"
          htmlFor={`${id}-r`}
          className="col-span-2"
        >
          <MoneyField id={`${id}-r`} value={rent} onChange={setRent} />
        </FormField>
      </div>
    </Modal>
  );
}

/**
 * Editable units grid (name, type, floor, size, rent, availability) with "Add unit" and a
 * "Generate units" modal. Rows become stacked cards on phones. Used by S10 step 2 and the S11
 * units tab.
 */
export function UnitsEditor({
  value,
  onChange,
  propertyType,
  error,
}: {
  value: UnitDraft[];
  onChange: (u: UnitDraft[]) => void;
  propertyType?: Property["type"];
  error?: string;
}) {
  const id = useId();
  const [gen, setGen] = useState(false);
  const set = (k: number, patch: Partial<UnitDraft>) =>
    onChange(value.map((u, i) => (i === k ? { ...u, ...patch } : u)));
  const last = value.at(-1);
  const add = () =>
    onChange([
      ...value,
      {
        label: last
          ? last.label.replace(/(\d+)$/, (n) =>
              String(Number(n) + 1).padStart(n.length, "0"),
            )
          : `${prefix(propertyType)}101`,
        type: last?.type ?? defaultUnitType(propertyType),
        floor: last?.floor ?? 1,
        sizeSqm: last?.sizeSqm ?? 60,
        rent: last?.rent ?? 300_000,
      },
    ]);
  const total = value.reduce((s, u) => s + (u.rent || 0), 0);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setGen(true)}>
          <LayersIcon /> Generate units
        </Button>
        <Button variant="outline" size="sm" onClick={add}>
          <PlusIcon /> Add unit
        </Button>
        <span
          className="ml-auto text-[13px] text-ink-4 tabular-nums"
          aria-live="polite"
        >
          {value.length} unit{value.length === 1 ? "" : "s"} ·{" "}
          {formatRWF(total, true)} / month listed
        </span>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      ) : null}
      {value.length ? (
        <div className="overflow-hidden rounded-[12px] border border-line">
          <div className="hidden grid-cols-[1fr_1.3fr_70px_80px_1.3fr_1.2fr_36px] gap-2 border-b border-line bg-subtle px-3 py-2 text-xs font-medium text-ink-4 md:grid">
            <span>Unit</span>
            <span>Type</span>
            <span>Floor</span>
            <span>m²</span>
            <span>Rent / month</span>
            <span>Availability</span>
            <span className="sr-only">Remove</span>
          </div>
          <ul className="divide-y divide-divider">
            {value.map((u, k) => (
              <li
                key={k}
                className="grid grid-cols-2 gap-2 p-3 md:grid-cols-[1fr_1.3fr_70px_80px_1.3fr_1.2fr_36px] md:items-center md:py-2"
              >
                <Input
                  aria-label={`Unit ${k + 1} name`}
                  value={u.label}
                  maxLength={12}
                  onChange={(e) => set(k, { label: e.target.value })}
                />
                <Select
                  value={u.type}
                  onValueChange={(v) => set(k, { type: v as Unit["type"] })}
                >
                  <SelectTrigger
                    aria-label={`${u.label} type`}
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(UNIT_TYPE_LABEL).map(([v, l]) => (
                      <SelectItem key={v} value={v}>
                        {l}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Input
                  aria-label={`${u.label} floor`}
                  type="number"
                  min={0}
                  value={u.floor}
                  onChange={(e) =>
                    set(k, { floor: Math.round(Number(e.target.value)) })
                  }
                />
                <Input
                  aria-label={`${u.label} size in square metres`}
                  type="number"
                  min={1}
                  value={u.sizeSqm}
                  onChange={(e) =>
                    set(k, { sizeSqm: Math.round(Number(e.target.value)) })
                  }
                />
                <MoneyField
                  id={`${id}-rent-${k}`}
                  aria-label={`${u.label} rent`}
                  value={u.rent}
                  onChange={(rent) => set(k, { rent: rent ?? 0 })}
                />
                <Select
                  value={u.hold ?? "vacant"}
                  onValueChange={(v) =>
                    set(k, {
                      hold: v === "vacant" ? undefined : (v as Unit["hold"]),
                    })
                  }
                >
                  <SelectTrigger
                    aria-label={`${u.label} availability`}
                    className="w-full"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="vacant">Available</SelectItem>
                    <SelectItem value="reserved">Reserved</SelectItem>
                    <SelectItem value="maintenance">Maintenance</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${u.label}`}
                  onClick={() => onChange(value.filter((_, i) => i !== k))}
                  className="justify-self-end"
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="rounded-[12px] border border-dashed border-line p-6 text-center text-sm text-ink-4">
          No units yet. Generate a block of units or add them one by one.
        </div>
      )}
      <GenerateModal
        open={gen}
        onOpenChange={setGen}
        propertyType={propertyType}
        onGenerate={(u) => onChange([...value, ...u])}
      />
    </div>
  );
}
