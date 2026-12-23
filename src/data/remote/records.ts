/** Server implementation of `data/contracts/records.ts`. See docs/integration-B0.md. */
import type * as contract from "../contracts/records.ts";
import { http, newKey, type Page } from "../http/client.ts";
import type { DocFolder, MissingDoc } from "../selectors/records.ts";
import { all } from "./pages.ts";
import { toDocument, type DocWire } from "./records-wire.ts";
import { uploadStaged } from "./upload.ts";

type Wire = DocWire & { uploaderName: string | null; department: string | null; expiring: boolean; linkInfo: { label: string; href: string } | null };
/** Row version per file, sent as If-Match when a new file replaces it. */
const versions = new Map<string, number>();
function toRow(d: Wire) {
  if (d.version) versions.set(d.id, d.version);
  return {
    ...toDocument(d),
    uploaderName: d.uploaderName ?? "Someone",
    department: d.department ?? undefined,
    expiring: d.expiring,
    linkInfo: d.linkInfo ?? (d.link ? { label: d.link.entityType } : undefined),
  };
}
const once = () => ({ idempotencyKey: newKey() });

export const getDocumentsView: typeof contract.getDocumentsView = async () => {
  const [documents, missing] = await Promise.all([
    all<Wire>("/documents"),
    http.get<{ items: (Omit<MissingDoc, "link"> & { link: { entityType: string; entityId: string } })[] }>("/documents/missing"),
  ]);
  return {
    documents: documents.map(toRow),
    missing: missing.data.items.map((m) => ({ ...m, link: { type: m.link.entityType, id: m.link.entityId } })),
  };
};

export const listDocumentsPage: typeof contract.listDocumentsPage = async ({ folder, ...p }) => {
  const smart = folder === "recent" || folder === "expiring" ? folder : undefined;
  const { data } = await http.get<Page<Wire>>("/documents", {
    params: { ...p, q: p.q || undefined, tag: p.tag || undefined, smart, folder: smart ? undefined : folder },
  });
  return { items: data.items.map(toRow), nextCursor: data.nextCursor };
};

export const listDocuments: typeof contract.listDocuments = async () => (await getDocumentsView()).documents;

export const uploadDocument: typeof contract.uploadDocument = async ({ name, folder, link, tags }) => {
  const { data } = await http.post<DocWire>(
    "/documents",
    { uploadKey: await uploadStaged(name), name, folder, tags: tags?.length ? tags : undefined, link: link && { entityType: link.type, entityId: link.id } },
    once(),
  );
  return toDocument(data);
};

export const replaceDocument: typeof contract.replaceDocument = async (id, file) => {
  const version = versions.get(id);
  const { data } = await http.post<DocWire>(
    `/documents/${encodeURIComponent(id)}/versions`,
    { uploadKey: await uploadStaged(file.name) },
    { ...once(), headers: version ? { "If-Match": String(version) } : {} },
  );
  return data.docVersion ?? 1;
};

export const moveDocuments: typeof contract.moveDocuments = async (ids, folder) =>
  (await http.post<{ before: Record<string, DocFolder> }>("/documents/move", { ids, folder })).data.before;

export const restoreFolders: typeof contract.restoreFolders = async (before) => {
  for (const folder of new Set(Object.values(before)))
    await http.post("/documents/move", { ids: Object.keys(before).filter((id) => before[id] === folder), folder });
};

export const deleteDocuments: typeof contract.deleteDocuments = async (ids) => {
  const { data } = await http.post<{ removed: string[]; names: Record<string, string>; kept: { name: string; reason: string }[] }>("/documents/delete", { ids });
  return { removed: data.removed.map((id) => toDocument({ id, name: data.names[id] ?? "File" })), kept: data.kept };
};

export const restoreDocuments: typeof contract.restoreDocuments = async (docs) => {
  await http.post("/documents/restore", { ids: docs.map((d) => d.id) });
};

export const shareLink: typeof contract.shareLink = async (id) =>
  (await http.post<{ url: string }>(`/documents/${encodeURIComponent(id)}/share-links`)).data.url;

export const snoozeNotifications: typeof contract.snoozeNotifications = async (ids, until) => {
  await http.post("/me/notifications/snooze", { ids, until });
};

export const setNotificationsDone: typeof contract.setNotificationsDone = async (ids, done) => {
  await http.post("/me/notifications/done", { ids, done });
};
