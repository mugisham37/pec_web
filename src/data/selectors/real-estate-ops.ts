import type {
Deal,
DealStage,
Landlord,MaintenanceTicket,
Payout,
Property
} from "../../domain/index.ts";
import { commission } from "../../domain/rules.ts";
import {
addMonths,periodOf,
today
} from "../clock.ts";
export const prevPeriod = (p: string) => periodOf(addMonths(`${p}-01`, -1));

export type StatementProperty = {
  property: Property;
  collected: number;
  payments: number;
  rateBps: number;
};
export type Statement = {
  landlord: Landlord;
  period: string;
  collected: number;
  byProperty: StatementProperty[];
  commission: number;
  /** Repairs closed in the period and charged to the landlord. */
  expenses: MaintenanceTicket[];
  expensesTotal: number;
  /** Owed from earlier periods (negative = the landlord owes PEC). */
  carried: number;
  owed: number;
  payouts: Payout[];
  /** Net of every payout raised for the period (any status). */
  raised: number;
  remaining: number;
  dueDate: string;
};

export type PayoutState =
  "ready" | "awaiting" | "approved" | "paid" | "nothing" | "negative";

// ───────────── Commissions (S16) ─────────────

export type CommissionRow = {
  id: string;
  ref: string;
  source: "rent" | "sale";
  period: string;
  party: string;
  landlordSlug?: string;
  basis: number;
  rateBps: number;
  amount: number;
  status: "received" | "outstanding";
  /** Rent commission is kept from the payout; a sale fee is paid in directly. */
  settledVia: "payout" | "direct";
  receivedOn?: string;
  sourceRef?: string;
  sourceHref?: string;
  commissionId?: string;
  pendingAdjustment?: { amount: number; reason: string };
  byProperty?: {
    name: string;
    basis: number;
    amount: number;
    payments: number;
  }[];
};

// ───────────── Tenants & leases (S14) ─────────────

export type TenancyStatus =
  | "overdue"
  | "partial"
  | "upcoming"
  | "notice"
  | "ending"
  | "renewed"
  | "active"
  | "ended";

// ───────────── Maintenance (S17) ─────────────

export const MAINTENANCE_LIMIT = 500_000;

// ───────────── Sales pipeline (S18) ─────────────

export const DEAL_FLOW: DealStage[] = [
  "listed",
  "offer",
  "under-contract",
  "completed",
];
export type DealMoveInput = {
  buyer?: string;
  offerAmount?: number;
  offerExpires?: string;
  agreedPrice?: number;
  agreementDocument?: string;
  titleTransferOn?: string;
  reason?: string;
};

/** Why a deal can't move to a stage with the given details, or undefined if it can. */
export function dealMoveError(
  d: Deal,
  to: DealStage,
  input: DealMoveInput = {},
  asOf = today(),
): string | undefined {
  if (d.stage === to) return "The deal is already in this stage.";
  if (d.stage === "completed") return "A completed sale can't be moved.";
  if (to === "withdrawn")
    return input.reason?.trim()
      ? undefined
      : "Add a reason for withdrawing the listing.";
  if (d.stage === "withdrawn")
    return to === "listed" ? undefined : "Relist the property first.";
  const from = DEAL_FLOW.indexOf(d.stage);
  const target = DEAL_FLOW.indexOf(to);
  if (target < from)
    return to === "listed" && d.stage === "offer"
      ? undefined
      : "Deals can only go back from Offer to Listed (offer declined).";
  if (target > from + 1)
    return `Move to ${STAGE_NAME[DEAL_FLOW[from + 1]!]} first.`;
  if (to === "offer") {
    if (!(input.buyer ?? d.buyer)?.trim()) return "Choose the buyer.";
    if (!input.offerAmount || input.offerAmount <= 0)
      return "Offer can't be 0.";
    if (!input.offerExpires || input.offerExpires <= asOf)
      return "Offer expiry must be in the future.";
  }
  if (to === "under-contract") {
    if (!input.agreedPrice || input.agreedPrice <= 0)
      return "Enter the agreed price.";
    if (!(input.agreementDocument ?? d.agreementDocument))
      return "Upload the signed sale agreement to move to Under contract.";
  }
  if (to === "completed") {
    const owed = (d.agreedPrice ?? d.price) - d.paid;
    if (owed > 0)
      return `Buyer still owes ${owed.toLocaleString("en-US")} RWF.`;
    if (!input.titleTransferOn) return "Enter the title transfer date.";
    if (input.titleTransferOn > asOf)
      return "Title transfer date can't be in the future.";
  }
  return undefined;
}

export const STAGE_NAME: Record<DealStage, string> = {
  listed: "Listed",
  offer: "Offer",
  "under-contract": "Under contract",
  completed: "Completed",
  withdrawn: "Withdrawn",
};
export const dealValue = (d: Deal) =>
  d.agreedPrice ?? d.offer?.amount ?? d.price;
export const dealCommission = (d: Deal) =>
  commission(dealValue(d), d.commissionBps);
