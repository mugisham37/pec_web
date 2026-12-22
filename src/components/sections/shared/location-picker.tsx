"use client";

import { useId } from "react";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { districtsOf, provinceNames, sectorsOf, type RwandaLocation } from "@/domain/rwanda";

/**
 * Province → District → Sector → Cell. Changing a level clears the levels below it.
 * Sectors come from the list where we have it (all Kigali districts), otherwise free text.
 * Used by S10 S21 S29.
 */
export function LocationPicker({
  value,
  onChange,
  errors = {},
  required,
}: {
  value: Partial<RwandaLocation>;
  onChange: (v: Partial<RwandaLocation>) => void;
  errors?: Partial<Record<keyof RwandaLocation, string>>;
  required?: boolean;
}) {
  const id = useId();
  const districts = value.province ? districtsOf(value.province) : [];
  const sectors = value.province && value.district ? sectorsOf(value.province, value.district) : [];
  const pick = (key: keyof RwandaLocation, placeholder: string, options: string[], disabled: boolean, reset: Partial<RwandaLocation>) => (
    <Select value={value[key] ?? ""} onValueChange={(v) => onChange({ ...value, ...reset, [key]: v })} disabled={disabled}>
      <SelectTrigger id={`${id}-${key}`} className="w-full" aria-invalid={Boolean(errors[key])}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  return (
    <fieldset className="grid gap-4 sm:grid-cols-2">
      <legend className="sr-only">Location</legend>
      <FormField label="Province" htmlFor={`${id}-province`} required={required} error={errors.province}>
        {pick("province", "Choose province", provinceNames(), false, { district: undefined, sector: undefined, cell: undefined })}
      </FormField>
      <FormField label="District" htmlFor={`${id}-district`} required={required} error={errors.district}>
        {pick("district", value.province ? "Choose district" : "Choose a province first", districts.map((d) => d.name), !value.province, { sector: undefined, cell: undefined })}
      </FormField>
      <FormField label="Sector" htmlFor={`${id}-sector`} required={required} error={errors.sector}>
        {sectors.length ? (
          pick("sector", "Choose sector", sectors, false, { cell: undefined })
        ) : (
          <Input id={`${id}-sector`} disabled={!value.district} placeholder={value.district ? "Type the sector" : "Choose a district first"} value={value.sector ?? ""} onChange={(e) => onChange({ ...value, sector: e.target.value, cell: undefined })} aria-invalid={Boolean(errors.sector)} />
        )}
      </FormField>
      <FormField label="Cell" htmlFor={`${id}-cell`} error={errors.cell} helper="Optional">
        <Input id={`${id}-cell`} disabled={!value.sector} placeholder="e.g. Kamatamu" value={value.cell ?? ""} onChange={(e) => onChange({ ...value, cell: e.target.value })} />
      </FormField>
    </fieldset>
  );
}
