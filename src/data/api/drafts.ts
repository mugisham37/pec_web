import * as demo from "../demo/drafts.ts";
import * as remote from "../remote/drafts.ts";
import { pick } from "./source.ts";

export type * from "../demo/drafts.ts";
export const {
  newDraftId,
  saveDraft,
  getDraft,
  discardDraft,
  listDrafts,
} = pick<typeof demo>(demo, remote);
