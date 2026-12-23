import * as demo from "../demo/home.ts";
import * as remote from "../remote/home.ts";
import { pick } from "./source.ts";

export type * from "../demo/home.ts";
export const {
  getMyKpis,
  listMyTasks,
  listUpcomingEvents,
  listMyRequests,
  listMyActivity,
  getCompanyOverview,
  getCompanySeries,
  listDecisionQueue,
} = pick<typeof demo>(demo, remote);
