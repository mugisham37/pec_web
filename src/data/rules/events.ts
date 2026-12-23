/** Pure events rules shared by the demo and server implementations. No demo store. */
import type { EventBudgetLine } from "../../domain/index.ts";
import { BUDGET_LABEL } from "../selectors/events.ts";
import type { OverviewGrain } from "../demo/events.ts";

/** Date range of a period: "2026-12" month, quarter or calendar year containing it. */
export function periodRange(
  date: string,
  grain: OverviewGrain,
): { from: string; to: string; label: string } {
  const [y, m] = date.split("-").map(Number) as [number, number];
  const startMonth =
    grain === "month"
      ? m
      : grain === "quarter"
        ? Math.floor((m - 1) / 3) * 3 + 1
        : 1;
  const months = grain === "month" ? 1 : grain === "quarter" ? 3 : 12;
  const from = `${y}-${String(startMonth).padStart(2, "0")}-01`;
  const end = new Date(Date.UTC(y, startMonth - 1 + months, 0))
    .toISOString()
    .slice(0, 10);
  const label =
    grain === "year"
      ? String(y)
      : grain === "quarter"
        ? `Q${Math.ceil(startMonth / 3)} ${y}`
        : new Date(`${from}T12:00:00Z`).toLocaleDateString("en-GB", {
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          });
  return { from, to: end, label };
}

export const BUDGET_CATEGORIES = Object.keys(
  BUDGET_LABEL,
) as EventBudgetLine["category"][];
