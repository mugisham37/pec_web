import type * as contract from "../contracts/reports.ts";
import * as remote from "../remote/reports.ts";

export type * from "../contracts/reports.ts";
const api: typeof contract = remote;
export const {
  scheduleErrors,
  getReportsState,
  toggleFavourite,
  markOpened,
  saveSchedule,
  setScheduleActive,
  recordExport,
} = api;
