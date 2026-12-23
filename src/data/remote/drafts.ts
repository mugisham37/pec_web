/** Wizard drafts on pec_server (`/me/drafts`). The reference implementation for the other remote modules. */
import type * as contract from "../contracts/drafts.ts";
import { ApiError, http, type Page } from "../http/client.ts";

export { newDraftId } from "../rules/drafts.ts";

const path = (kind: string, id?: string) => `/me/drafts/${encodeURIComponent(kind)}${id ? `/${encodeURIComponent(id)}` : ""}`;

export const saveDraft: typeof contract.saveDraft = async <T>(kind: string, id: string, value: T) =>
  (await http.put<contract.Draft<T>>(path(kind, id), { value })).data;

export const getDraft: typeof contract.getDraft = async <T>(kind: string, id: string) => {
  try {
    return (await http.get<contract.Draft<T>>(path(kind, id))).data;
  } catch (e) {
    if (e instanceof ApiError && e.code === "not-found") return null;
    throw e;
  }
};

export const discardDraft: typeof contract.discardDraft = async (kind, id) => {
  await http.delete(path(kind, id));
};

// shortcut: newest 100 by creation, no paging; add a cursor when someone keeps that many drafts.
export const listDrafts: typeof contract.listDrafts = async <T>(kind: string) => {
  const { data } = await http.get<Page<contract.Draft<T>>>(path(kind), { params: { limit: 100 } });
  return data.items.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
};
