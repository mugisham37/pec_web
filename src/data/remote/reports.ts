/** Server implementation of `data/contracts/reports.ts`. See docs/integration-B0.md. */
import type * as contract from "../contracts/reports.ts";
import { http } from "../http/client.ts";

export { scheduleErrors } from "../rules/reports.ts";

export const getReportsState: typeof contract.getReportsState = async () => (await http.get<Awaited<ReturnType<typeof contract.getReportsState>>>("/me/reports-state")).data;
const report = (slug: string) => `/me/reports/${encodeURIComponent(slug)}`;
export const toggleFavourite: typeof contract.toggleFavourite = async (slug) => (await http.put<{ favourite: boolean }>(`${report(slug)}/favourite`)).data.favourite;
export const markOpened: typeof contract.markOpened = async (slug) => {
  await http.post(`${report(slug)}/opened`);
  return getReportsState();
};
export const saveSchedule: typeof contract.saveSchedule = async (input) => (await http.post<contract.Schedule>("/report-schedules", input)).data;
export const setScheduleActive: typeof contract.setScheduleActive = async (id, active) => {
  await http.patch(`/report-schedules/${encodeURIComponent(id)}`, { active });
  return getReportsState();
};
/** The file is printed by the browser, so its size is unknown (sent as 0). History only: never blocks the export. */
export const recordExport: typeof contract.recordExport = async (slug, name) => {
  await http.post(`${report(slug)}/exports`, { name, sizeBytes: 0 }).catch(() => {});
};
