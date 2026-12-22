import { nowIso } from "../clock.ts";
import { ApiError, request } from "./client.ts";

/**
 * Wizard drafts (property, lease) kept on this device.
 * shortcut: localStorage per browser, not shared between users; move to pec_server drafts table.
 */
const key = (kind: string, id: string) => `pec:draft:${kind}:${id}`;
export type Draft<T> = { id: string; kind: string; savedAt: string; value: T };

const read = <T>(kind: string, id: string): Draft<T> | undefined => {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = localStorage.getItem(key(kind, id));
    return raw ? (JSON.parse(raw) as Draft<T>) : undefined;
  } catch {
    return undefined;
  }
};

export const saveDraft = <T>(kind: string, id: string, value: T) =>
  request(() => {
    const d: Draft<T> = { id, kind, savedAt: nowIso(), value };
    try {
      localStorage.setItem(key(kind, id), JSON.stringify(d));
    } catch {
      throw new ApiError("Couldn't save the draft on this device (storage full).", "conflict");
    }
    return d;
  });

export const getDraft = <T>(kind: string, id: string) => request(() => read<T>(kind, id) ?? null);

export const discardDraft = (kind: string, id: string) => request(() => localStorage.removeItem(key(kind, id)));

export const listDrafts = <T>(kind: string) =>
  request(() =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith(`pec:draft:${kind}:`))
      .map((k) => read<T>(kind, k.slice(`pec:draft:${kind}:`.length)))
      .filter((d): d is Draft<T> => Boolean(d))
      .sort((a, b) => b.savedAt.localeCompare(a.savedAt)),
  );

/** New draft id. */
export const newDraftId = () => Math.random().toString(36).slice(2, 10);
