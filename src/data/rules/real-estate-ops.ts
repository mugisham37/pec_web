/** Pure real-estate-ops rules shared by the demo and server implementations. No demo store. */
import type { IssueInput, ListingInput } from "../demo/real-estate-ops.ts";

/** Who may change commission rates: finance manager and CEO. */
export const canEditCommissionRules = (u: { role: string }) =>
  u.role === "finance-manager" || u.role === "ceo";

export function issueErrors(v: Partial<IssueInput>) {
  const e: Partial<
    Record<"propertyId" | "title" | "priority" | "category" | "estCost", string>
  > = {};
  if (!v.propertyId) e.propertyId = "Choose a property.";
  if (!v.title?.trim() || v.title.trim().length < 3)
    e.title = "Describe the issue in a few words.";
  if (!v.priority) e.priority = "Pick a priority.";
  if (!v.category) e.category = "Choose a category.";
  if (
    v.estCost !== undefined &&
    (!Number.isInteger(v.estCost) || v.estCost < 0)
  )
    e.estCost = "Enter the estimate in whole RWF.";
  return e;
}

export function listingErrors(v: Partial<ListingInput>) {
  const e: Partial<Record<keyof ListingInput, string>> = {};
  if (!v.title?.trim()) e.title = "Enter a listing title.";
  if (!v.kind) e.kind = "Choose the property type.";
  if (!v.location?.trim()) e.location = "Enter the location.";
  if (!v.seller?.trim()) e.seller = "Enter the seller's name.";
  if (!v.price || v.price <= 0) e.price = "Enter the asking price.";
  if (
    v.commissionPct === undefined ||
    v.commissionPct < 0.5 ||
    v.commissionPct > 10
  )
    e.commissionPct = "Commission must be between 0.5% and 10%.";
  if (v.upi && !/^\d\/\d{2}\/\d{2}\/\d{2}\/\d{3,5}$/.test(v.upi.trim()))
    e.upi = "Enter the UPI (e.g. 1/02/03/04/1234).";
  return e;
}
