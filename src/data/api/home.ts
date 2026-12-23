import type * as contract from "../contracts/home.ts";
import * as remote from "../remote/home.ts";

export type * from "../contracts/home.ts";
const api: typeof contract = remote;
export const {
  getMyKpis,
  listMyTasks,
  listUpcomingEvents,
  listMyRequests,
  listMyActivity,
  getCompanyOverview,
  getCompanySeries,
  listDecisionQueue,
} = api;
