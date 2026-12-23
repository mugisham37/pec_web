/** Types of `data/api/reports`: the shape `data/remote/reports` implements. Types only, no runtime code. */
import { scheduleErrors } from "../rules/reports.ts";
export { scheduleErrors };
/**
 * Report favourites, schedules and recent exports, per user on this device.
 * shortcut: localStorage, not shared; move to pec_server user preferences.
 */
export type Schedule = {
    id: string;
    slug: string;
    frequency: "daily" | "weekly" | "monthly";
    day: string;
    time: string;
    recipients: string[];
    format: "pdf" | "xlsx" | "csv";
    active: boolean;
};
export type ExportFile = {
    id: string;
    name: string;
    sizeBytes: number;
    at: string;
    slug: string;
};
type State = {
    favourites: string[];
    opened: Record<string, string>;
    schedules: Schedule[];
    exports: ExportFile[];
};
export declare const getReportsState: () => Promise<State>;
export declare const toggleFavourite: (slug: string) => Promise<boolean>;
export declare const markOpened: (slug: string) => Promise<State>;
export declare const saveSchedule: (input: Omit<Schedule, "id" | "active">) => Promise<Schedule>;
export declare const setScheduleActive: (id: string, active: boolean) => Promise<State>;
export declare const recordExport: (slug: string, name: string, sizeBytes: number) => Promise<void>;
