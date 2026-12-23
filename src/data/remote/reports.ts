/** Server implementation of `demo/reports.ts`: same exports, same signatures. See docs/integration-B0.md. */
import type * as demo from "../demo/reports.ts";
import { http } from "../http/client.ts";

export { scheduleErrors } from "../rules/reports.ts";

export const getReportsState: typeof demo.getReportsState = async () => (await http.get<Awaited<ReturnType<typeof demo.getReportsState>>>("/me/reports-state")).data;
const report = (slug: string) => `/me/reports/${encodeURIComponent(slug)}`;
export const toggleFavourite: typeof demo.toggleFavourite = async (slug) => (await http.put<{ favourite: boolean }>(`${report(slug)}/favourite`)).data.favourite;
export const markOpened: typeof demo.markOpened = async (slug) => {
  await http.post(`${report(slug)}/opened`);
  return getReportsState();
};
export const saveSchedule: typeof demo.saveSchedule = async (input) => (await http.post<demo.Schedule>("/report-schedules", input)).data;
export const setScheduleActive: typeof demo.setScheduleActive = async (id, active) => {
  await http.patch(`/report-schedules/${encodeURIComponent(id)}`, { active });
  return getReportsState();
};
/** The file is printed by the browser, so its size is unknown (sent as 0). History only: never blocks the export. */
export const recordExport: typeof demo.recordExport = async (slug, name) => {
  await http.post(`${report(slug)}/exports`, { name, sizeBytes: 0 }).catch(() => {});
};
