/** Types of `data/api/drafts`: the shape `data/remote/drafts` implements. Types only, no runtime code. */
import { newDraftId } from "../rules/drafts.ts";
export { newDraftId };
export type Draft<T> = {
    id: string;
    kind: string;
    savedAt: string;
    value: T;
};
export declare const saveDraft: <T>(kind: string, id: string, value: T) => Promise<Draft<T>>;
export declare const getDraft: <T>(kind: string, id: string) => Promise<Draft<T> | null>;
export declare const discardDraft: (kind: string, id: string) => Promise<void>;
export declare const listDrafts: <T>(kind: string) => Promise<Draft<T>[]>;
