/** Types of `data/api/records`: the shape `data/remote/records` implements. Types only, no runtime code. */
import type { Document } from "../../domain/index.ts";
import type { PageParams } from "../http/client.ts";
import { type DocFolder } from "../selectors/records.ts";
export type DocumentRow = Document & {
    uploaderName: string;
    linkInfo?: {
        label: string;
        href?: string;
    };
    department?: string;
    expiring: boolean;
};
/** Everything the documents screen counts and lists: visible files plus records missing one. */
export declare const getDocumentsView: () => Promise<{
    documents: DocumentRow[];
    missing: import("../selectors/records.ts").MissingDoc[];
}>;
export type DocumentListParams = PageParams & {
    folder?: string;
    tag?: string;
    q?: string;
};
export declare const listDocumentsPage: (p: DocumentListParams) => Promise<import("../http/client.ts").Page<DocumentRow>>;
export declare const listDocuments: () => Promise<{
    id: string;
    createdAt: string;
    name: string;
    folder: "events" | "company" | "invoices" | "contracts" | "receipts" | "property" | "tax" | "hr";
    mime: "application/pdf" | "image/jpeg" | "image/png" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    sizeBytes: number;
    version: number;
    uploaderId: string;
    uploadedAt: string;
    locked: boolean;
    confidential: boolean;
    createdBy?: string | undefined;
    link?: {
        type: string;
        id: string;
    } | undefined;
    tags?: string[] | undefined;
}[]>;
export type UploadInput = {
    name: string;
    sizeBytes: number;
    folder: DocFolder;
    link?: {
        type: string;
        id: string;
    };
    tags?: string[];
};
/** Stores a new file. A clashing name gets " (2)" so nothing is overwritten. */
export declare const uploadDocument: (input: UploadInput) => Promise<{
    id: string;
    createdAt: string;
    name: string;
    folder: "events" | "company" | "invoices" | "contracts" | "receipts" | "property" | "tax" | "hr";
    mime: "application/pdf" | "image/jpeg" | "image/png" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    sizeBytes: number;
    version: number;
    uploaderId: string;
    uploadedAt: string;
    locked: boolean;
    confidential: boolean;
    createdBy?: string | undefined;
    link?: {
        type: string;
        id: string;
    } | undefined;
    tags?: string[] | undefined;
}>;
/** New version of a file; the old one stays in history (audit). */
export declare const replaceDocument: (id: string, file: {
    name: string;
    sizeBytes: number;
}) => Promise<number>;
/** Moves files; returns their previous folders for Undo. */
export declare const moveDocuments: (ids: string[], folder: DocFolder) => Promise<{
    [k: string]: "events" | "company" | "invoices" | "contracts" | "receipts" | "property" | "tax" | "hr";
}>;
export declare const restoreFolders: (before: Record<string, DocFolder>) => Promise<void>;
/** Deletes files that retention and locks allow. Returns the removed files (for Undo) and the ones kept with why. */
export declare const deleteDocuments: (ids: string[]) => Promise<{
    removed: {
        id: string;
        createdAt: string;
        name: string;
        folder: "events" | "company" | "invoices" | "contracts" | "receipts" | "property" | "tax" | "hr";
        mime: "application/pdf" | "image/jpeg" | "image/png" | "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        sizeBytes: number;
        version: number;
        uploaderId: string;
        uploadedAt: string;
        locked: boolean;
        confidential: boolean;
        createdBy?: string | undefined;
        link?: {
            type: string;
            id: string;
        } | undefined;
        tags?: string[] | undefined;
    }[];
    kept: {
        name: string;
        reason: string;
    }[];
}>;
export declare const restoreDocuments: (docs: Document[]) => Promise<void>;
/** Logs a share link (internal, 7 days) and returns its URL. */
export declare const shareLink: (id: string, origin: string) => Promise<string>;
/** Hides notifications until `until` (ISO). `undefined` brings them back. */
export declare const snoozeNotifications: (ids: string[], until: string | undefined) => Promise<void>;
/** Moves notifications to Done (and marks them read), or back with done=false. */
export declare const setNotificationsDone: (ids: string[], done: boolean) => Promise<void>;
