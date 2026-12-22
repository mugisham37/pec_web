import { daysBetween } from "../data/clock.ts";

export type DueState = { tone: "danger" | "warning" | "neutral"; label: string; days: number };

/** "Overdue 3 days" (danger) · "Due today" / "Due in 2 days" (warning, ≤ `soon`) · "Due in 12 days". */
export function dueState(date: string, asOf: string, soon = 7): DueState {
  const days = daysBetween(asOf, date);
  const plural = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
  if (days < 0) return { tone: "danger", label: `Overdue ${plural(-days)}`, days };
  if (days === 0) return { tone: "warning", label: "Due today", days };
  if (days === 1) return { tone: "warning", label: "Due tomorrow", days };
  return { tone: days <= soon ? "warning" : "neutral", label: `Due in ${plural(days)}`, days };
}
