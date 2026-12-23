import type { Document } from "../../domain/index.ts";
import { nowIso } from "../clock.ts";
import { getDb, insert, mutate, update } from "../db.ts";
import type { DB } from "../schema.ts";
import type { PageParams } from "../http/client.ts";
import { taxReturnHref } from "../selectors/compliance.ts";
import { pageOf } from "./paging.ts";
import {
  docDepartment,
  docTags,
  isExpiring,
  isRecent,
  missingDocuments,
  deleteBlock,
  FOLDER_LABEL,
  MAX_UPLOAD_BYTES,
  mimeFor,
  uniqueName,
  visibleDocuments,
  type DocFolder,
} from "../selectors/records.ts";
import {
  ApiError,
  actor,
  audit,
  authorize,
  newId,
  notFound,
  request,
} from "./client.ts";

/* ------------------------------------------------------------------ documents (S52) */

export type DocumentRow = Document & {
  uploaderName: string;
  linkInfo?: { label: string; href?: string };
  department?: string;
  expiring: boolean;
};

/** "VAT return · 2026-11" and where it lives, for a file's link. */
function linkOf(db: DB, link: Document["link"]): DocumentRow["linkInfo"] {
  if (!link) return undefined;
  switch (link.type) {
    case "contract": {
      const c = db.contracts.find((x) => x.id === link.id);
      return c && { label: `Contract · ${c.ref}`, href: `/contracts/${c.ref}` };
    }
    case "requisition": {
      const r = db.requisitions.find((x) => x.id === link.id);
      return r && { label: `Requisition · ${r.ref}`, href: `/requisitions/${r.ref}` };
    }
    case "tax-return": {
      const t = db.taxReturns.find((x) => x.id === link.id);
      return t && { label: `${t.type.toUpperCase()} return · ${t.period}`, href: taxReturnHref(t) };
    }
    case "event": {
      const e = db.events.find((x) => x.id === link.id);
      return e && { label: `Event · ${e.name}`, href: `/events/${e.slug}` };
    }
    case "lease": {
      const l = db.leases.find((x) => x.id === link.id);
      return l && { label: `Lease · ${l.ref}`, href: `/real-estate/leases/${l.ref}` };
    }
    case "bill": {
      const b = db.bills.find((x) => x.id === link.id);
      return b && { label: `Bill · ${b.supplierName}${b.supplierRef ? ` ${b.supplierRef}` : ""}`, href: `/finance/bills?status=all&bill=${b.ref}` };
    }
    case "invoice": {
      const i = db.invoices.find((x) => x.id === link.id);
      return i && { label: `Invoice · ${i.ref}`, href: `/finance/invoices/${i.ref}` };
    }
    default:
      return { label: link.type };
  }
}

/** Everything the documents screen counts and lists: visible files plus records missing one. */
export const getDocumentsView = () =>
  request(() => {
    const db = getDb();
    const documents: DocumentRow[] = visibleDocuments(db, authorize("documents", "view"))
      .map((d) => ({
        ...d,
        uploaderName: db.users.find((u) => u.id === d.uploaderId)?.name ?? "Someone",
        linkInfo: linkOf(db, d.link),
        department: docDepartment(db, d),
        expiring: isExpiring(db, d),
      }))
      .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
    return { documents, missing: missingDocuments(db) };
  });

export type DocumentListParams = PageParams & { folder?: string; tag?: string; q?: string };
export const listDocumentsPage = async (p: DocumentListParams) => {
  const { documents } = await getDocumentsView();
  const needle = p.q?.trim().toLowerCase();
  const hit = documents.filter(
    (d) =>
      (!p.folder || (p.folder === "recent" ? isRecent(d) : p.folder === "expiring" ? d.expiring : d.folder === p.folder)) &&
      (!p.tag || docTags(d).includes(p.tag)) &&
      (!needle || `${d.name} ${d.linkInfo?.label ?? ""} ${docTags(d).join(" ")}`.toLowerCase().includes(needle)),
  );
  return pageOf(hit, p, { name: (d) => d.name, uploadedAt: (d) => d.uploadedAt, sizeBytes: (d) => d.sizeBytes });
};

export const listDocuments = () =>
  request(() => {
    const user = authorize("documents", "view");
    return visibleDocuments(getDb(), user);
  });

function validateFile(name: string, sizeBytes: number) {
  const mime = mimeFor(name);
  if (!mime)
    throw new ApiError(
      `This file type isn't allowed (.${name.split(".").pop()}). Use PDF, JPG, PNG, XLSX or DOCX.`,
      "invalid",
    );
  if (sizeBytes > MAX_UPLOAD_BYTES)
    throw new ApiError("File is larger than 20 MB.", "invalid");
  if (sizeBytes <= 0) throw new ApiError("This file is empty.", "invalid");
  return mime;
}

export type UploadInput = {
  name: string;
  sizeBytes: number;
  folder: DocFolder;
  link?: { type: string; id: string };
  tags?: string[];
};
/** Stores a new file. A clashing name gets " (2)" so nothing is overwritten. */
export const uploadDocument = (input: UploadInput) =>
  request(() => {
    const me = authorize("documents", "create");
    const mime = validateFile(input.name, input.sizeBytes);
    const name = uniqueName(
      input.name,
      getDb()
        .documents.filter((d) => d.folder === input.folder)
        .map((d) => d.name),
    );
    const at = nowIso();
    const doc: Document = {
      id: newId("doc"),
      createdAt: at,
      createdBy: me.id,
      name,
      folder: input.folder,
      mime,
      sizeBytes: input.sizeBytes,
      version: 1,
      uploaderId: me.id,
      uploadedAt: at,
      locked: false,
      confidential: false,
      ...(input.link && { link: input.link }),
      ...(input.tags?.length && { tags: input.tags }),
    };
    insert("documents", doc);
    audit({
      action: "create",
      entity: { type: "document", id: doc.id },
      entityRef: name,
      summary: `Uploaded ${name} to ${FOLDER_LABEL[input.folder]}`,
    });
    return doc;
  });

/** New version of a file; the old one stays in history (audit). */
export const replaceDocument = (
  id: string,
  file: { name: string; sizeBytes: number },
) =>
  request(() => {
    const doc = getDb().documents.find((d) => d.id === id) ?? notFound("File");
    authorize("documents", "edit", { ownerId: doc.uploaderId });
    if (doc.locked)
      throw new ApiError(
        "Signed copies are locked. Upload the amendment as a new file.",
        "conflict",
      );
    validateFile(file.name, file.sizeBytes);
    const version = doc.version + 1;
    update("documents", id, {
      version,
      sizeBytes: file.sizeBytes,
      uploadedAt: nowIso(),
      uploaderId: actor().id,
    });
    audit({
      action: "update",
      entity: { type: "document", id },
      entityRef: doc.name,
      summary: `Saved version v${version}`,
      diff: { version: [doc.version, version] },
    });
    return version;
  });

/** Moves files; returns their previous folders for Undo. */
export const moveDocuments = (ids: string[], folder: DocFolder) =>
  request(() => {
    const db = getDb();
    const docs = ids.map(
      (id) => db.documents.find((d) => d.id === id) ?? notFound("File"),
    );
    for (const d of docs)
      authorize("documents", "edit", { ownerId: d.uploaderId });
    const before = Object.fromEntries(docs.map((d) => [d.id, d.folder]));
    mutate((x) => ({
      documents: x.documents.map((d) =>
        d.id in before ? { ...d, folder } : d,
      ),
    }));
    for (const d of docs)
      audit({
        action: "update",
        entity: { type: "document", id: d.id },
        entityRef: d.name,
        summary: `Moved to ${FOLDER_LABEL[folder]}`,
        diff: { folder: [d.folder, folder] },
      });
    return before;
  });
export const restoreFolders = (before: Record<string, DocFolder>) =>
  request(() =>
    mutate((x) => ({
      documents: x.documents.map((d) =>
        d.id in before ? { ...d, folder: before[d.id] } : d,
      ),
    })),
  );

/** Deletes files that retention and locks allow. Returns the removed files (for Undo) and the ones kept with why. */
export const deleteDocuments = (ids: string[]) =>
  request(() => {
    const db = getDb();
    const removed: Document[] = [];
    const kept: { name: string; reason: string }[] = [];
    for (const id of ids) {
      const d = db.documents.find((x) => x.id === id) ?? notFound("File");
      authorize("documents", "delete", { ownerId: d.uploaderId });
      const why = deleteBlock(d);
      if (why) kept.push({ name: d.name, reason: why });
      else removed.push(d);
    }
    if (!removed.length)
      throw new ApiError(
        `Can't delete: ${kept[0]?.reason ?? "nothing selected."}`,
        "conflict",
      );
    const gone = new Set(removed.map((d) => d.id));
    mutate((x) => ({ documents: x.documents.filter((d) => !gone.has(d.id)) }));
    for (const d of removed)
      audit({
        action: "delete",
        entity: { type: "document", id: d.id },
        entityRef: d.name,
        summary: `Deleted ${d.name}`,
      });
    return { removed, kept };
  });
export const restoreDocuments = (docs: Document[]) =>
  request(() =>
    mutate((x) => ({
      documents: [
        ...x.documents,
        ...docs.filter((d) => !x.documents.some((y) => y.id === d.id)),
      ],
    })),
  );

/** Logs a share link (internal, 7 days) and returns its URL. */
export const shareLink = (id: string, origin: string) =>
  request(() => {
    authorize("documents", "view");
    const d = getDb().documents.find((x) => x.id === id) ?? notFound("File");
    audit({
      action: "export",
      entity: { type: "document", id },
      entityRef: d.name,
      summary: "Created a 7-day share link",
    });
    return `${origin}/documents?file=${encodeURIComponent(id)}`;
  });

/* ------------------------------------------------------------------ notifications (S53) */

function mine(ids: string[]) {
  const me = actor();
  const set = new Set(ids);
  const rows = getDb().notifications.filter((n) => set.has(n.id));
  if (rows.some((n) => n.userId !== me.id))
    throw new ApiError(
      "You can only change your own notifications.",
      "forbidden",
    );
  return set;
}
/** Hides notifications until `until` (ISO). `undefined` brings them back. */
export const snoozeNotifications = (ids: string[], until: string | undefined) =>
  request(() => {
    const set = mine(ids);
    mutate((d) => ({
      notifications: d.notifications.map((n) =>
        set.has(n.id) ? { ...n, snoozedUntil: until } : n,
      ),
    }));
  });
/** Moves notifications to Done (and marks them read), or back with done=false. */
export const setNotificationsDone = (ids: string[], done: boolean) =>
  request(() => {
    const set = mine(ids);
    const at = nowIso();
    mutate((d) => ({
      notifications: d.notifications.map((n) =>
        set.has(n.id)
          ? {
              ...n,
              doneAt: done ? at : undefined,
              readAt: n.readAt ?? (done ? at : undefined),
            }
          : n,
      ),
    }));
  });
