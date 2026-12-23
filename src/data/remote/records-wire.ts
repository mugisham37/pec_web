/** Shared mappers for compliance and records server rows. */
import type { Document } from "../../domain/index.ts";
import { clean } from "./pages.ts";

export type DocWire = {
  id: string;
  name: string;
  folder?: Document["folder"];
  mime?: Document["mime"];
  sizeBytes?: number;
  docVersion?: number;
  version?: number;
  uploaderId?: string;
  uploaderName?: string | null;
  uploadedAt?: string;
  createdAt?: string;
  createdBy?: string | null;
  locked?: boolean;
  confidential?: boolean;
  tags?: string[] | null;
  link?: { entityType: string; entityId: string } | null;
};

export const toDocument = (d: DocWire, folder: Document["folder"] = "company") =>
  clean<Document & { uploaderName?: string }>({
    ...d,
    folder: d.folder ?? folder,
    mime: d.mime ?? "application/pdf",
    sizeBytes: d.sizeBytes ?? 0,
    version: d.docVersion ?? 1,
    uploadedAt: d.uploadedAt ?? d.createdAt ?? "",
    createdAt: d.createdAt ?? d.uploadedAt ?? "",
    createdBy: d.createdBy ?? d.uploaderId ?? "",
    uploaderId: d.uploaderId ?? "",
    locked: d.locked ?? false,
    confidential: d.confidential ?? false,
    link: d.link ? { type: d.link.entityType, id: d.link.entityId } : null,
  });
