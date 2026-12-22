import { nowIso } from "../clock.ts";
import { reportBySlug } from "../selectors/reports.ts";
import { ApiError, actor, request } from "./client.ts";

/**
 * Report favourites, schedules and recent exports, per user on this device.
 * shortcut: localStorage, not shared; move to pec_server user preferences.
 */
export type Schedule = { id: string; slug: string; frequency: "daily" | "weekly" | "monthly"; day: string; time: string; recipients: string[]; format: "pdf" | "xlsx" | "csv"; active: boolean };
export type ExportFile = { id: string; name: string; sizeBytes: number; at: string; slug: string };
type State = { favourites: string[]; opened: Record<string, string>; schedules: Schedule[]; exports: ExportFile[] };

const DEFAULTS: State = {
  favourites: ["profit-loss", "cash-flow", "budget-vs-actual", "vat-summary"],
  opened: { "profit-loss": "2026-12-21T07:40:00+02:00", "cash-flow": "2026-12-20T16:05:00+02:00", "budget-vs-actual": "2026-12-18T11:20:00+02:00", "vat-summary": "2026-12-05T09:10:00+02:00" },
  schedules: [
    { id: "s1", slug: "profit-loss", frequency: "monthly", day: "1", time: "07:00", recipients: ["CEO", "Finance"], format: "pdf", active: true },
    { id: "s2", slug: "rent-roll", frequency: "weekly", day: "Mon", time: "08:00", recipients: ["Real Estate"], format: "xlsx", active: true },
    { id: "s3", slug: "vat-summary", frequency: "monthly", day: "5", time: "07:00", recipients: ["Finance"], format: "csv", active: true },
    { id: "s4", slug: "ticket-sales", frequency: "daily", day: "", time: "21:00", recipients: ["Events"], format: "pdf", active: false },
  ],
  exports: [
    { id: "e1", name: "P&L Nov 2026.pdf", sizeBytes: 1_200_000, at: "2026-12-01T07:00:00+02:00", slug: "profit-loss" },
    { id: "e2", name: "Rent roll wk51.xlsx", sizeBytes: 820_000, at: "2026-12-21T08:00:00+02:00", slug: "rent-roll" },
    { id: "e3", name: "VAT Nov 2026.csv", sizeBytes: 420_000, at: "2026-12-05T07:00:00+02:00", slug: "vat-summary" },
  ],
};
const key = () => `pec:reports:v1:${actor().id}`;
function read(): State {
  try {
    const raw = typeof window === "undefined" ? null : localStorage.getItem(key());
    return raw ? { ...DEFAULTS, ...(JSON.parse(raw) as State) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}
function write(s: State) {
  try {
    localStorage.setItem(key(), JSON.stringify(s));
  } catch {
    throw new ApiError("Couldn't save on this device (storage full).", "conflict");
  }
  return s;
}

export const getReportsState = () => request(read);
export const toggleFavourite = (slug: string) =>
  request(() => {
    const s = read();
    const on = !s.favourites.includes(slug);
    write({ ...s, favourites: on ? [...s.favourites, slug] : s.favourites.filter((f) => f !== slug) });
    return on;
  });
export const markOpened = (slug: string) => request(() => write({ ...read(), opened: { ...read().opened, [slug]: nowIso() } }));
/** Pure: what's wrong with a schedule form. */
export function scheduleErrors(s: Pick<Schedule, "recipients" | "time">): Record<string, string> {
  const e: Record<string, string> = {};
  if (!s.recipients.length) e.recipients = "Add at least one recipient.";
  if (!/^\d{2}:\d{2}$/.test(s.time)) e.time = "Pick a time.";
  return e;
}
export const saveSchedule = (input: Omit<Schedule, "id" | "active">) =>
  request(() => {
    const first = Object.values(scheduleErrors(input))[0];
    if (first) throw new ApiError(first, "invalid");
    if (!reportBySlug(input.slug)) throw new ApiError("Pick a report.", "invalid");
    const s = read();
    const sched: Schedule = { ...input, id: `s${Date.now().toString(36)}`, active: true };
    write({ ...s, schedules: [...s.schedules, sched] });
    return sched;
  });
export const setScheduleActive = (id: string, active: boolean) => request(() => write({ ...read(), schedules: read().schedules.map((x) => (x.id === id ? { ...x, active } : x)) }));
export const recordExport = (slug: string, name: string, sizeBytes: number) =>
  request(() => {
    const s = read();
    write({ ...s, exports: [{ id: `e${Date.now().toString(36)}`, name, sizeBytes, at: nowIso(), slug }, ...s.exports].slice(0, 8) });
  });
