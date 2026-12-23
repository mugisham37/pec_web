import * as demo from "../demo/access.ts";
import * as remote from "../remote/access.ts";
import { pick } from "./source.ts";

export type * from "../demo/access.ts";
export const {
  accessOwner,
  lastAccessRequest,
  requestAccess,
} = pick<typeof demo>(demo, remote);
