import type * as contract from "../contracts/access.ts";
import * as remote from "../remote/access.ts";

export type * from "../contracts/access.ts";
const api: typeof contract = remote;
export const {
  accessOwner,
  lastAccessRequest,
  requestAccess,
} = api;
