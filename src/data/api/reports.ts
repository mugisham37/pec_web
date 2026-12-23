import * as demo from "../demo/reports.ts";
import * as remote from "../remote/reports.ts";
import { pick } from "./source.ts";

export type * from "../demo/reports.ts";
export const {
  scheduleErrors,
  getReportsState,
  toggleFavourite,
  markOpened,
  saveSchedule,
  setScheduleActive,
  recordExport,
} = pick<typeof demo>(demo, remote);
