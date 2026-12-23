import type * as contract from "../contracts/drafts.ts";
import * as remote from "../remote/drafts.ts";

export type * from "../contracts/drafts.ts";
const api: typeof contract = remote;
export const {
  newDraftId,
  saveDraft,
  getDraft,
  discardDraft,
  listDrafts,
} = api;
