/** Pure reports rules shared by the demo and server implementations. No demo store. */
import type { Schedule } from "../demo/reports.ts";

/** Pure: what's wrong with a schedule form. */
export function scheduleErrors(s: Pick<Schedule, "recipients" | "time">): Record<string, string> {
  const e: Record<string, string> = {};
  if (!s.recipients.length) e.recipients = "Add at least one recipient.";
  if (!/^\d{2}:\d{2}$/.test(s.time)) e.time = "Pick a time.";
  return e;
}
