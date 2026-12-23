/** Pure real-estate rules shared by the demo and server implementations. No demo store. */
import type { Property } from "../../domain/index.ts";
import { addDays, today } from "../clock.ts";
import type { DB } from "../schema.ts";
import type { NewUnitInput, PropertyInput, LeaseInput } from "../demo/real-estate.ts";

export const UPI_RE = /^\d\/\d{2}\/\d{2}\/\d{2}\/\d{3,5}$/;

/** Problems with a set of units (also checked against units already on the property). */
export function unitErrors(units: NewUnitInput[], existing: readonly string[] = []): string | undefined {
  if (!units.length) return "Add at least one unit.";
  const seen = new Set(existing.map((l) => l.toLowerCase()));
  for (const u of units) {
    const label = u.label.trim();
    if (!label) return "Every unit needs a name, like A-01.";
    if (seen.has(label.toLowerCase())) return `Unit ${label} is listed twice.`;
    seen.add(label.toLowerCase());
    if (!Number.isInteger(u.rent) || u.rent <= 0) return `Rent for ${label} must be a whole amount in RWF above 0.`;
    if (!Number.isInteger(u.sizeSqm) || u.sizeSqm <= 0) return `Enter the size of ${label} in m².`;
  }
  return undefined;
}

/** Field problems for the property wizard's basics step. */
export function propertyBasicsErrors(v: Partial<PropertyInput>, properties: readonly Property[], selfId?: string) {
  const e: Partial<Record<"name" | "type" | "district" | "sector" | "upi" | "street", string>> = {};
  if (!v.name?.trim()) e.name = "Enter a property name.";
  if (!v.type) e.type = "Choose a property type.";
  if (!v.district) e.district = "Choose a district.";
  if (!v.sector?.trim()) e.sector = "Choose a sector.";
  if (!v.street?.trim()) e.street = "Enter the street address.";
  if (!v.upi?.trim()) e.upi = "Enter the UPI number.";
  else if (!UPI_RE.test(v.upi.trim())) e.upi = "Use the format 1/02/05/03/1234.";
  else {
    const dup = properties.find((p) => p.upi === v.upi!.trim() && p.id !== selfId);
    if (dup) e.upi = `This UPI is already used by ${dup.name}. Check the number.`;
  }
  return e;
}

/** Field problems for lease terms (shared by the form and the API). */
export function leaseTermsErrors(v: Partial<LeaseInput>, asOf = today()) {
  const e: Partial<Record<"start" | "months" | "rent" | "dueDay" | "deposit" | "lateFee" | "notes", string>> = {};
  if (!v.start) e.start = "Choose a start date.";
  else if (v.start < addDays(asOf, -90)) e.start = "Start date can't be more than 90 days in the past.";
  if (!v.months || !Number.isInteger(v.months) || v.months < 1 || v.months > 120) e.months = "Lease length must be 1 to 120 months.";
  if (v.rent === undefined || v.rent === null) e.rent = "Enter the monthly rent.";
  else if (!Number.isInteger(v.rent) || v.rent <= 0) e.rent = "Rent must be more than 0 RWF.";
  if (!v.dueDay || v.dueDay < 1 || v.dueDay > 28) e.dueDay = "Due day must be between 1 and 28.";
  if (v.deposit === undefined || v.deposit === null || v.deposit < 0 || !Number.isInteger(v.deposit)) e.deposit = "Enter the deposit (0 if none).";
  if (v.lateFee && (v.lateFee.bps < 100 || v.lateFee.bps > 2000)) e.lateFee = "Late fee must be between 1% and 20%.";
  if (v.notes && v.notes.length > 300) e.notes = "Keep notes under 300 characters.";
  return e;
}

/** Lease refs that got a reminder in the last 7 days (shown as "Reminder sent"). */
export const remindedLeases = (db: Pick<DB, "auditEvents">, asOf = today()) =>
  new Set(db.auditEvents.filter((e) => e.entity.type === "lease" && e.summary.startsWith("Sent rent reminder") && e.at.slice(0, 10) >= addDays(asOf, -7)).map((e) => e.entity.id));
